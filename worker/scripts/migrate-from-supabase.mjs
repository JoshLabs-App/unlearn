#!/usr/bin/env node
/**
 * 把旧版（Supabase）用户和云存档按邮箱迁进 D1（JOSHUA 2026-12-01「不用 Supabase」）。
 * - Supabase 只读（default_transaction_read_only），不删不改原数据；
 * - 只迁本 App 的用户：在本 App 数据表里有行的人（共享项目里其它 App 的用户不碰）；
 * - D1 已有同邮箱用户就复用，补 apple_sub / google_sub（只在为空时）；
 * - D1 已有存档的不覆盖（INSERT OR IGNORE），只补没有的。重跑安全。
 *
 * 用法（在 worker/ 下）：node scripts/migrate-from-supabase.mjs durian|unlearn [--local] [--dry-run]
 * 凭据：~/Desktop/APP/00/supabase/tgobadhdylarhssudplc.env 的 DATABASE_URL。
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const APPS = {
  durian: {
    db: 'durian-sync',
    hasGoogle: true,
    rows: `select u.id, lower(u.email) email, u.created_at,
      (select provider_id from auth.identities i where i.user_id=u.id and i.provider='apple' limit 1) apple_sub,
      (select provider_id from auth.identities i where i.user_id=u.id and i.provider='google' limit 1) google_sub,
      d.schema_version, d.progress, d.wordbook, d.synced_at, null::jsonb state, null::text nickname, null::int total_xp, null::timestamptz lb_at
      from durian_user_data d join auth.users u on u.id=d.user_id where u.email is not null`,
  },
  unlearn: {
    db: 'unlearn-sync',
    hasGoogle: false,
    rows: `select u.id, lower(u.email) email, u.created_at,
      (select provider_id from auth.identities i where i.user_id=u.id and i.provider='apple' limit 1) apple_sub,
      null::text google_sub, s.schema_version, null::jsonb progress, null::jsonb wordbook, s.updated_at synced_at, s.state,
      l.nickname, l.total_xp, l.updated_at lb_at
      from auth.users u left join english_game_saves s on s.user_id=u.id left join english_game_leaderboard l on l.user_id=u.id
      where u.email is not null and (s.user_id is not null or l.user_id is not null)`,
  },
};

const [appKey, ...flags] = process.argv.slice(2);
const app = APPS[appKey];
if (!app) throw new Error('usage: migrate-from-supabase.mjs durian|unlearn [--local] [--dry-run]');
const local = flags.includes('--local');
const dry = flags.includes('--dry-run');

const env = fs.readFileSync(path.join(os.homedir(), 'Desktop/APP/00/supabase/tgobadhdylarhssudplc.env'), 'utf8');
const dbUrl = env.match(/^DATABASE_URL=(.*)$/m)[1].trim().replace(/^["']|["']$/g, '');

const out = execFileSync('psql', [dbUrl, '-X', '-A', '-t', '-q', '-c', 'set default_transaction_read_only=on;',
  '-c', `select row_to_json(t) from (${app.rows}) t;`], { encoding: 'utf8' });
const rows = out.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));

const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const ms = (t) => (t ? Date.parse(t) : Date.now());
const sql = [];
for (const r of rows) {
  const newId = crypto.randomBytes(16).toString('hex');
  const provider = r.apple_sub ? 'apple' : r.google_sub ? 'google' : 'email';
  sql.push(`INSERT OR IGNORE INTO users (id, email, provider, created_at) VALUES (${q(newId)}, ${q(r.email)}, ${q(provider)}, ${ms(r.created_at)});`);
  const uid = `(SELECT id FROM users WHERE email = ${q(r.email)})`;
  if (r.apple_sub) sql.push(`UPDATE users SET apple_sub = ${q(r.apple_sub)} WHERE email = ${q(r.email)} AND apple_sub IS NULL AND NOT EXISTS (SELECT 1 FROM users WHERE apple_sub = ${q(r.apple_sub)});`);
  if (app.hasGoogle && r.google_sub) sql.push(`UPDATE users SET google_sub = ${q(r.google_sub)} WHERE email = ${q(r.email)} AND google_sub IS NULL AND NOT EXISTS (SELECT 1 FROM users WHERE google_sub = ${q(r.google_sub)});`);
  if (appKey === 'durian') {
    sql.push(`INSERT OR IGNORE INTO user_data (user_id, schema_version, progress_json, wordbook_json, synced_at) VALUES (${uid}, ${r.schema_version ?? 1}, ${q(JSON.stringify(r.progress ?? {}))}, ${q(JSON.stringify(r.wordbook ?? {}))}, ${ms(r.synced_at)});`);
  } else {
    if (r.state) sql.push(`INSERT OR IGNORE INTO user_saves (user_id, schema_version, state_json, synced_at) VALUES (${uid}, ${r.schema_version ?? 1}, ${q(JSON.stringify(r.state))}, ${ms(r.synced_at)});`);
    if (r.nickname != null) sql.push(`INSERT OR IGNORE INTO leaderboard (user_id, nickname, total_xp, updated_at) VALUES (${uid}, ${q(r.nickname)}, ${r.total_xp ?? 0}, ${ms(r.lb_at)});`);
  }
}

console.log(`[migrate] ${appKey}: ${rows.length} Supabase users with app data → ${sql.length} statements (${local ? 'local' : 'remote'} D1 ${app.db})`);
if (dry || rows.length === 0) process.exit(0);
const file = path.join(os.tmpdir(), `migrate-${appKey}-${process.pid}.sql`);
fs.writeFileSync(file, sql.join('\n') + '\n', { mode: 0o600 });
try {
  execFileSync('npx', ['wrangler', 'd1', 'execute', app.db, local ? '--local' : '--remote', '--file', file, '-y'], { stdio: ['ignore', 'ignore', 'inherit'] });
} finally {
  fs.rmSync(file, { force: true });
}
const count = (t) => execFileSync('npx', ['wrangler', 'd1', 'execute', app.db, local ? '--local' : '--remote', '--json', '--command', `select count(*) n from ${t}`], { encoding: 'utf8' }).match(/"n":\s*(\d+)/)[1];
for (const t of appKey === 'durian' ? ['users', 'user_data'] : ['users', 'user_saves', 'leaderboard']) console.log(`[migrate] D1 ${t}: ${count(t)}`);
