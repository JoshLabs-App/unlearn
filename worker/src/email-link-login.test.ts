/**
 * 邮件「确认登录」三选一配对数字：node --test src/*.test.ts（Node 24 原生跑 TS）
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import worker from './index.ts';
import { createEmailLink, pickNumbers } from './email-link-login.ts';

function makeD1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(fs.readFileSync(path.resolve(import.meta.dirname, '../schema.sql'), 'utf8'));
  const stmt = (sql: string, bound: unknown[] = []): any => ({
    bind: (...v: unknown[]) => stmt(sql, v),
    first: async () => (sqlite.prepare(sql).get(...(bound as never[])) as any) ?? null,
    run: async () => { const r = sqlite.prepare(sql).run(...(bound as never[])); return { meta: { changes: Number(r.changes) } }; },
    all: async () => ({ results: sqlite.prepare(sql).all(...(bound as never[])) }),
  });
  return {
    prepare: (q: string) => stmt(q),
    batch: async (list: any[]) => { sqlite.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); sqlite.exec('COMMIT'); return out; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } },
  } as any;
}

const BASE = 'https://example.joshlabs.app';
const call = (env: any, p: string, body?: unknown) =>
  worker.fetch(new Request(`${BASE}${p}`, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), env);
const quiet = () => { const w = console.warn; console.warn = () => {}; return () => { console.warn = w; }; };

test('三个数互不相同、含 pick、都是两位数', () => {
  for (let i = 0; i < 100; i++) {
    const { pick, choices } = pickNumbers();
    assert.equal(new Set(choices).size, 3);
    assert.ok(choices.includes(pick));
    for (const n of choices) assert.ok(n >= 10 && n <= 99);
  }
});

test('request-code 返回 pendingId 和 pick；验证码兜底照常能登', async () => {
  const env = { DB: makeD1() };
  let sent = '';
  const restore = quiet();
  const origWarn = console.warn;
  console.warn = (m: string) => { sent = String(m); };
  const r = await call(env, '/api/auth/request-code', { email: 'A@Example.com' });
  console.warn = origWarn; restore();
  assert.equal(r.status, 200);
  const j: any = await r.json();
  assert.match(j.pendingId, /^[A-Za-z0-9_-]{43}$/);
  assert.ok(j.pick >= 10 && j.pick <= 99);
  const code = sent.match(/code for \S+: (\d{6})/)![1];
  const v = await call(env, '/api/auth/verify-code', { email: 'a@example.com', code });
  assert.equal(v.status, 200);
  assert.ok(((await v.json()) as any).token);
});

test('只打开不确认；点对后轮询登进且只一次', async () => {
  const env = { DB: makeD1() };
  const l = await createEmailLink(env.DB, 'owner@example.com', 'Mac · Chrome');
  const page = await call(env, '/api/auth/confirm');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
  assert.ok((await page.text()).includes('/api/auth/link-confirm'));
  const info: any = await (await call(env, '/api/auth/link-info', { token: l.linkToken })).json();
  assert.equal(info.state, 'pending');
  assert.ok(info.choices.includes(l.pick));
  assert.equal(info.email, 'o***@example.com');
  assert.ok(!('pick' in info));
  assert.equal((await call(env, '/api/auth/verify-code', { pendingId: l.pendingId })).status, 409);
  const ok: any = await (await call(env, '/api/auth/link-confirm', { token: l.linkToken, pick: l.pick })).json();
  assert.equal(ok.result, 'ok');
  const s = await call(env, '/api/auth/verify-code', { pendingId: l.pendingId, deviceLabel: 'Web' });
  assert.equal(s.status, 200);
  const sj: any = await s.json();
  assert.equal(sj.user.email, 'owner@example.com');
  const me = await worker.fetch(new Request(`${BASE}/api/me`, { headers: { Authorization: `Bearer ${sj.token}` } }), env as any);
  assert.equal(me.status, 200);
  assert.equal((await call(env, '/api/auth/verify-code', { pendingId: l.pendingId })).status, 401);
  assert.equal(((await (await call(env, '/api/auth/link-info', { token: l.linkToken })).json()) as any).state, 'done');
});

test('点错整条作废', async () => {
  const env = { DB: makeD1() };
  const l = await createEmailLink(env.DB, 'x@example.com', '');
  const info: any = await (await call(env, '/api/auth/link-info', { token: l.linkToken })).json();
  const wrong = info.choices.find((n: number) => n !== l.pick);
  assert.equal(((await (await call(env, '/api/auth/link-confirm', { token: l.linkToken, pick: wrong })).json()) as any).result, 'wrong');
  assert.equal(((await (await call(env, '/api/auth/link-confirm', { token: l.linkToken, pick: l.pick })).json()) as any).result, 'expired');
  assert.equal((await call(env, '/api/auth/verify-code', { pendingId: l.pendingId })).status, 401);
});

test('同邮箱重发，旧链接失效', async () => {
  const env = { DB: makeD1() };
  const a = await createEmailLink(env.DB, 'y@example.com', '');
  await createEmailLink(env.DB, 'y@example.com', '');
  assert.equal(((await (await call(env, '/api/auth/link-info', { token: a.linkToken })).json()) as any).state, 'expired');
  assert.equal(((await (await call(env, '/api/auth/link-confirm', { token: a.linkToken, pick: a.pick })).json()) as any).result, 'expired');
});

test('乱码不报错', async () => {
  const env = { DB: makeD1() };
  assert.equal(((await (await call(env, '/api/auth/link-info', { token: 'junk' })).json()) as any).state, 'expired');
  assert.equal(((await (await call(env, '/api/auth/link-confirm', { token: 'x'.repeat(43), pick: 11 })).json()) as any).result, 'expired');
  assert.equal((await call(env, '/api/auth/verify-code', { pendingId: 'x'.repeat(43) })).status, 401);
  assert.equal((await call(env, '/api/auth/verify-code', { pendingId: 'junk' })).status, 401);
});

test('只留邮箱：Apple / Google 老用户用同一邮箱登录仍是原账号；第三方接口已下线', async () => {
  const env = { DB: makeD1() };
  await env.DB.prepare("INSERT INTO users (id, email, provider, apple_sub, created_at) VALUES ('olduser', 'old@example.com', 'apple', 'sub1', 1)").run();
  const l = await createEmailLink(env.DB, 'old@example.com', '');
  await call(env, '/api/auth/link-confirm', { token: l.linkToken, pick: l.pick });
  const s: any = await (await call(env, '/api/auth/verify-code', { pendingId: l.pendingId })).json();
  assert.equal(s.user.id, 'olduser');
  for (const p of ['/api/auth/apple', '/api/auth/google']) {
    const r = await call(env, p, { idToken: 'x.y.z' });
    assert.ok([401, 404].includes(r.status), `${p} → ${r.status}`);
    assert.ok(!(await r.text()).includes('"token"'));
  }
});

test('Resend 返回 401 时捕获异常并返回带 CORS 头的 502 email_send_failed', async () => {
  const env = { DB: makeD1(), RESEND_API_KEY: 're_test_invalid' };
  const origFetch = globalThis.fetch;
  const origError = console.error;
  globalThis.fetch = (async () => new Response('{"message":"API key is invalid"}', { status: 401 })) as typeof fetch;
  console.error = () => {};
  try {
    const r = await call(env, '/api/auth/request-code', { email: 'user@example.com' });
    assert.equal(r.status, 502);
    assert.ok(r.headers.get('access-control-allow-origin'));
    const j: any = await r.json();
    assert.deepEqual(j, { error: 'email_send_failed' });
  } finally {
    globalThis.fetch = origFetch;
    console.error = origError;
  }
});
