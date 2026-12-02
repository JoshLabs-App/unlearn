/**
 * 别学英语（Unlearn English）· Cloudflare Worker（Static Assets + D1 账号、存档与排行榜 API）
 * - 静态托管 web/dist 到 https://unlearn.joshlabs.app
 * - /pack-manifest.json 与 /web-version.json 强制 Cache-Control: no-store
 * - /api/* 提供邮箱验证码 / Apple 登录、跨设备存档同步、公开排行榜与自助删号（纯 Cloudflare）
 */

import { confirmLink, createEmailLink, describeDevice, linkInfo, loginEmail, pollLink, renderConfirmPage } from './email-link-login.ts';

export interface Env {
  ASSETS: Fetcher;
  DB?: D1Database;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  APP_ORIGIN?: string;
}

const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_MAX_ATTEMPTS = 5;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function resolveCorsOrigin(request: Request, env: Env): string {
  const configured = (env.APP_ORIGIN || 'https://unlearn.joshlabs.app').replace(/\/$/, '');
  const reqOrigin = request.headers.get('Origin') || '';
  if (
    reqOrigin === configured ||
    reqOrigin === 'https://appassets.androidplatform.net' ||
    reqOrigin === 'unlearn://app' ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(reqOrigin)
  ) {
    return reqOrigin;
  }
  return configured;
}

function json(data: unknown, status: number, origin: string): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      Vary: 'Origin',
    },
  });
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function isEmail(v: unknown): v is string {
  return typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 254;
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const decoded = atob(pad);
    return JSON.parse(decoded) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function createSession(db: D1Database, userId: string, deviceLabel: string): Promise<string> {
  const token = `unl_${randomHex(24)}`;
  const hash = await sha256Hex(token);
  const now = Date.now();
  await db
    .prepare(
      'INSERT INTO sessions (token_hash, user_id, device_label, last_seen_at, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(hash, userId, deviceLabel.slice(0, 64), now, now, now + SESSION_TTL_MS)
    .run();
  return token;
}

async function requireSession(request: Request, db: D1Database) {
  const header = request.headers.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;
  const hash = await sha256Hex(token);
  const row = await db
    .prepare(
      'SELECT s.token_hash AS tokenHash, s.user_id AS userId, s.expires_at AS expiresAt, u.email AS email, u.provider AS provider FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?',
    )
    .bind(hash)
    .first<{ tokenHash: string; userId: string; expiresAt: number; email: string; provider: string }>();
  if (!row || row.expiresAt <= Date.now()) return null;
  return row;
}

async function sendEmailCode(email: string, code: string, env: Env, confirmUrl: string): Promise<void> {
  if (!env.RESEND_API_KEY) {
    console.warn(`[unlearn-api] RESEND_API_KEY missing; code for ${email}: ${code} confirm: ${confirmUrl}`);
    return;
  }
  const from = env.MAIL_FROM || '别学英语 <login@joshlabs.app>';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: email,
      ...loginEmail('别学英语', code, confirmUrl),
    }),
  });
  if (!res.ok) throw new Error(`resend_failed_${res.status}`);
}

async function signInEmailUser(db: D1Database, email: string, deviceLabel: string, now: number) {
  let user = await db.prepare('SELECT id, email, provider FROM users WHERE email = ?').bind(email).first<{ id: string; email: string; provider: string }>();
  if (!user) {
    user = { id: randomHex(16), email, provider: 'email' };
    await db.prepare('INSERT INTO users (id, email, provider, created_at) VALUES (?, ?, ?, ?)').bind(user.id, email, 'email', now).run();
  }
  const token = await createSession(db, user.id, deviceLabel);
  return { token, user };
}

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  const origin = resolveCorsOrigin(request, env);
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      },
    });
  }

  if (url.pathname === '/api/health') {
    return json({ ok: true, db: !!env.DB, app: 'unlearn-english' }, 200, origin);
  }

  if (!env.DB) {
    return json({ error: 'db_not_bound' }, 503, origin);
  }
  const db = env.DB;

  // 公开排行榜（未登录可看）
  if (request.method === 'GET' && url.pathname === '/api/leaderboard') {
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') || '15')));
    const res = await db
      .prepare('SELECT user_id, nickname, total_xp FROM leaderboard ORDER BY total_xp DESC, updated_at ASC LIMIT ?')
      .bind(limit)
      .all<{ user_id: string; nickname: string; total_xp: number }>();
    return json({ rows: res.results ?? [] }, 200, origin);
  }

  if (request.method === 'GET' && url.pathname === '/api/leaderboard/rank') {
    const xp = Math.max(0, Number(url.searchParams.get('xp') || '0'));
    const [aheadRow, totalRow] = await Promise.all([
      db.prepare('SELECT COUNT(*) AS cnt FROM leaderboard WHERE total_xp > ?').bind(xp).first<{ cnt: number }>(),
      db.prepare('SELECT COUNT(*) AS cnt FROM leaderboard').first<{ cnt: number }>(),
    ]);
    return json(
      {
        rank: (aheadRow?.cnt ?? 0) + 1,
        totalPlayers: totalRow?.cnt ?? 0,
      },
      200,
      origin,
    );
  }

  if (request.method === 'POST' && url.pathname === '/api/auth/request-code') {
    const body = (await request.json().catch(() => null)) as { email?: string } | null;
    const email = body?.email?.trim().toLowerCase();
    if (!isEmail(email)) return json({ error: 'invalid_email' }, 400, origin);
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    const now = Date.now();
    await db
      .prepare(
        'INSERT INTO login_codes (email, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, 0, ?) ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, created_at = excluded.created_at',
      )
      .bind(email, await sha256Hex(`${email}:${code}`), now + CODE_TTL_MS, now)
      .run();
    // 邮件「确认登录」：建等待记录，原页面拿 pendingId 轮询、屏幕显示 pick
    const link = await createEmailLink(db, email, describeDevice(request), now);
    const base = (env.APP_ORIGIN || url.origin).replace(/\/$/, '');
    await sendEmailCode(email, code, env, `${base}/api/auth/confirm#t=${link.linkToken}`);
    return json({ ok: true, expiresInSec: 600, pendingId: link.pendingId, pick: link.pick }, 200, origin);
  }

  // 确认页、取三个数、点一个（不回 pick）
  if (request.method === 'GET' && url.pathname === '/api/auth/confirm') return renderConfirmPage('别学英语', 'Unlearn English');
  if (request.method === 'POST' && url.pathname === '/api/auth/link-info') {
    const body = (await request.json().catch(() => null)) as { token?: string } | null;
    return json(await linkInfo(db, String(body?.token ?? '')), 200, origin);
  }
  if (request.method === 'POST' && url.pathname === '/api/auth/link-confirm') {
    const body = (await request.json().catch(() => null)) as { token?: string; pick?: number } | null;
    return json({ result: await confirmLink(db, String(body?.token ?? ''), Number(body?.pick)) }, 200, origin);
  }

  if (request.method === 'POST' && url.pathname === '/api/auth/verify-code') {
    const body = (await request.json().catch(() => null)) as { email?: string; code?: string; deviceLabel?: string; pendingId?: string } | null;
    let email = body?.email?.trim().toLowerCase();
    const code = body?.code?.trim() || '';
    const now = Date.now();
    // 原页面轮询：邮件里点对数字后换会话（只发一次）
    if (!code && typeof body?.pendingId === 'string' && body.pendingId) {
      const polled = await pollLink(db, body.pendingId, now);
      if (polled === 'pending') return json({ error: 'link_pending' }, 409, origin);
      if (polled === 'expired') return json({ error: 'link_login_expired' }, 401, origin);
      email = polled.email;
      await db.prepare('DELETE FROM login_codes WHERE email = ?').bind(email).run();
      return json(await signInEmailUser(db, email, body?.deviceLabel || 'Web', now), 200, origin);
    }
    if (!isEmail(email) || !/^\d{6}$/.test(code)) return json({ error: 'invalid_input' }, 400, origin);
    const row = await db
      .prepare('SELECT code_hash AS codeHash, expires_at AS expiresAt, attempts FROM login_codes WHERE email = ?')
      .bind(email)
      .first<{ codeHash: string; expiresAt: number; attempts: number }>();
    if (!row || row.expiresAt <= now) return json({ error: 'code_expired' }, 401, origin);
    if (row.attempts >= CODE_MAX_ATTEMPTS) return json({ error: 'too_many_attempts' }, 429, origin);
    if (row.codeHash !== (await sha256Hex(`${email}:${code}`))) {
      await db.prepare('UPDATE login_codes SET attempts = attempts + 1 WHERE email = ?').bind(email).run();
      return json({ error: 'code_mismatch' }, 401, origin);
    }
    await db.prepare('DELETE FROM login_codes WHERE email = ?').bind(email).run();
    return json(await signInEmailUser(db, email, body?.deviceLabel || 'Web', now), 200, origin);
  }

  if (request.method === 'POST' && url.pathname === '/api/auth/apple') {
    const body = (await request.json().catch(() => null)) as { idToken?: string; email?: string; deviceLabel?: string } | null;
    const claims = body?.idToken ? decodeJwtPayload(body.idToken) : null;
    const sub = typeof claims?.sub === 'string' ? claims.sub : '';
    const iss = typeof claims?.iss === 'string' ? claims.iss : '';
    if (!sub || iss !== 'https://appleid.apple.com') return json({ error: 'invalid_apple_token' }, 401, origin);
    const email = (
      typeof claims?.email === 'string' ? claims.email : body?.email || `${sub.slice(0, 12)}@privaterelay.appleid.com`
    ).toLowerCase();
    const now = Date.now();
    let user = await db
      .prepare('SELECT id, email, provider FROM users WHERE apple_sub = ? OR email = ?')
      .bind(sub, email)
      .first<{ id: string; email: string; provider: string }>();
    if (!user) {
      user = { id: randomHex(16), email, provider: 'apple' };
      await db
        .prepare('INSERT INTO users (id, email, provider, apple_sub, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(user.id, email, 'apple', sub, now)
        .run();
    }
    const token = await createSession(db, user.id, body?.deviceLabel || 'iOS');
    return json({ token, user }, 200, origin);
  }

  const session = await requireSession(request, db);
  if (!session) return json({ error: 'unauthorized' }, 401, origin);

  if (request.method === 'GET' && url.pathname === '/api/me') {
    return json({ user: { id: session.userId, email: session.email, provider: session.provider } }, 200, origin);
  }

  if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(session.tokenHash).run();
    return json({ ok: true }, 200, origin);
  }

  if (request.method === 'DELETE' && url.pathname === '/api/account') {
    await db.batch([
      db.prepare('DELETE FROM leaderboard WHERE user_id = ?').bind(session.userId),
      db.prepare('DELETE FROM user_saves WHERE user_id = ?').bind(session.userId),
      db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(session.userId),
      db.prepare('DELETE FROM users WHERE id = ?').bind(session.userId),
    ]);
    return json({ ok: true }, 200, origin);
  }

  if (request.method === 'GET' && url.pathname === '/api/sync') {
    const row = await db
      .prepare('SELECT state_json AS stateJson, synced_at AS syncedAt FROM user_saves WHERE user_id = ?')
      .bind(session.userId)
      .first<{ stateJson: string; syncedAt: number }>();
    if (!row) return json({ data: null }, 200, origin);
    return json(
      {
        data: {
          state: JSON.parse(row.stateJson),
          syncedAt: row.syncedAt,
        },
      },
      200,
      origin,
    );
  }

  if (request.method === 'PUT' && url.pathname === '/api/sync') {
    const body = (await request.json().catch(() => null)) as { state?: unknown } | null;
    if (!body?.state) return json({ error: 'invalid_payload' }, 400, origin);
    const now = Date.now();
    await db
      .prepare(
        'INSERT INTO user_saves (user_id, schema_version, state_json, synced_at) VALUES (?, 1, ?, ?) ON CONFLICT(user_id) DO UPDATE SET state_json = excluded.state_json, synced_at = excluded.synced_at',
      )
      .bind(session.userId, JSON.stringify(body.state), now)
      .run();
    return json({ ok: true, syncedAt: now }, 200, origin);
  }

  if (request.method === 'PUT' && url.pathname === '/api/leaderboard') {
    const body = (await request.json().catch(() => null)) as { nickname?: string; totalXp?: number } | null;
    const nickname = (body?.nickname || '故事旅人').trim().slice(0, 24) || '故事旅人';
    const totalXp = Math.max(0, Math.floor(Number(body?.totalXp || 0)));
    const now = Date.now();
    await db
      .prepare(
        'INSERT INTO leaderboard (user_id, nickname, total_xp, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET nickname = excluded.nickname, total_xp = excluded.total_xp, updated_at = excluded.updated_at',
      )
      .bind(session.userId, nickname, totalXp, now)
      .run();
    return json({ ok: true }, 200, origin);
  }

  return json({ error: 'not_found' }, 404, origin);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, env, url);
    }

    let res = await env.ASSETS.fetch(request);
    if (res.status === 404 && !url.pathname.includes('.')) {
      res = await env.ASSETS.fetch(new Request(new URL('/index.html', url), request));
    }

    if (url.pathname === '/pack-manifest.json' || url.pathname === '/web-version.json') {
      const headers = new Headers(res.headers);
      headers.set('Cache-Control', 'no-store, no-cache');
      headers.set('Access-Control-Allow-Origin', '*');
      return new Response(res.body, { status: res.status, headers });
    }

    return res;
  },
};
