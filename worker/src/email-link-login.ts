/**
 * 邮件「确认登录」+ 确认页三选一配对数字（JoshLabs 标准，JOSHUA 2026-12-01；样板 Cabinet-X D-266）
 * 标准全文：~/Desktop/APP/skills/joshlabs-dev/references/email-link-login.md
 *
 * 1. request-code 照旧发 6 位码（兜底），同时建等待记录：原页面拿到 pendingId 和两位配对数 pick；
 * 2. 邮件里「确认登录」按钮 → /api/auth/confirm#t=<一次性码>（码在 # 后，不进服务器日志）；
 * 3. 确认页显示三个数，点对 approved，点错整条作废；只打开不点什么也不发生（防邮件扫描预开）；
 * 4. 原页面每 2 秒拿 pendingId 调 verify-code，确认后换到会话，只发一次。
 * 库里只存两个码的 SHA-256；10 分钟有效；同邮箱重发旧记录作废。表在运行时建。
 */

const TTL_MS = 10 * 60_000;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const TABLE = `CREATE TABLE IF NOT EXISTS email_link_logins (
  pending_hash TEXT PRIMARY KEY, link_hash TEXT NOT NULL UNIQUE, email TEXT NOT NULL,
  pick INTEGER NOT NULL, choices TEXT NOT NULL, device TEXT, status TEXT NOT NULL DEFAULT 'pending',
  expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL)`;

type Row = { email: string; pick: number; choices: string; device: string | null; status: string; expires_at: number; created_at: number };

async function digest(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 32 字节随机，base64url 无填充 = 43 字符 */
function randomToken(): string {
  const arr = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...arr)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomInt(max: number): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]! % max;
}

/** 三个不同的两位数（10–99），其中一个是要点的；顺序打乱 */
export function pickNumbers(): { pick: number; choices: number[] } {
  const set = new Set<number>();
  while (set.size < 3) set.add(10 + randomInt(90));
  const choices = [...set];
  return { pick: choices[randomInt(3)]!, choices };
}

/** 发起登录那台设备：系统 · 浏览器 · 城市 */
export function describeDevice(req: Request): string {
  const ua = req.headers.get('user-agent') ?? '';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac'
    : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox'
    : /Safari\//.test(ua) ? 'Safari' : '';
  const city = (req as Request & { cf?: { city?: string } }).cf?.city ?? '';
  return [os, browser, city].filter(Boolean).join(' · ').slice(0, 80);
}

export async function createEmailLink(db: D1Database, email: string, device: string, now = Date.now()) {
  const pendingId = randomToken();
  const linkToken = randomToken();
  const { pick, choices } = pickNumbers();
  await db.prepare(TABLE).run();
  await db.batch([
    db.prepare(`DELETE FROM email_link_logins WHERE expires_at < ?`).bind(now - TTL_MS),
    db.prepare(`UPDATE email_link_logins SET status = 'void' WHERE email = ? AND status = 'pending'`).bind(email),
    db.prepare(`INSERT INTO email_link_logins (pending_hash, link_hash, email, pick, choices, device, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(await digest(pendingId), await digest(linkToken), email, pick, JSON.stringify(choices), device, now + TTL_MS, now),
  ]);
  return { pendingId, linkToken, pick };
}

async function rowByLink(db: D1Database, token: string): Promise<(Row & { link_hash: string }) | null> {
  if (!TOKEN.test(token)) return null;
  const hash = await digest(token);
  const row = await db.prepare(`SELECT email, pick, choices, device, status, expires_at, created_at FROM email_link_logins WHERE link_hash = ?`)
    .bind(hash).first<Row>().catch(() => null);
  return row ? { ...row, link_hash: hash } : null;
}

/** 确认页要显示的东西；不给 pick */
export async function linkInfo(db: D1Database, token: string, now = Date.now()) {
  const row = await rowByLink(db, token);
  if (!row || row.status !== 'pending' || row.expires_at < now) return { state: row?.status === 'approved' || row?.status === 'used' ? 'done' : 'expired' } as const;
  const email = row.email.replace(/^(.).*?(@.*)$/, '$1***$2');
  return { state: 'pending', choices: JSON.parse(row.choices) as number[], device: row.device ?? '', createdAt: row.created_at, email } as const;
}

/** 点了一个数：对 → approved；错 → 作废 */
export async function confirmLink(db: D1Database, token: string, pick: number, now = Date.now()): Promise<'ok' | 'wrong' | 'expired'> {
  const row = await rowByLink(db, token);
  if (!row || row.status !== 'pending' || row.expires_at < now) return 'expired';
  const right = Number(pick) === row.pick;
  const res = await db.prepare(`UPDATE email_link_logins SET status = ? WHERE link_hash = ? AND status = 'pending'`)
    .bind(right ? 'approved' : 'void', row.link_hash).run();
  if ((res.meta?.changes ?? 0) !== 1) return 'expired';
  return right ? 'ok' : 'wrong';
}

/** 原页面来问：确认了就返回邮箱并标成用过（只发一次会话） */
export async function pollLink(db: D1Database, pendingId: string, now = Date.now()): Promise<{ email: string } | 'pending' | 'expired'> {
  if (!TOKEN.test(pendingId)) return 'expired';
  const hash = await digest(pendingId);
  const row = await db.prepare(`SELECT email, status, expires_at FROM email_link_logins WHERE pending_hash = ?`)
    .bind(hash).first<{ email: string; status: string; expires_at: number }>().catch(() => null);
  if (!row || row.expires_at < now) return 'expired';
  if (row.status === 'pending') return 'pending';
  if (row.status !== 'approved') return 'expired';
  const res = await db.prepare(`UPDATE email_link_logins SET status = 'used' WHERE pending_hash = ? AND status = 'approved'`).bind(hash).run();
  return (res.meta?.changes ?? 0) === 1 ? { email: row.email } : 'expired';
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** 登录邮件：确认按钮 + 6 位码兜底 */
export function loginEmail(appName: string, code: string, confirmUrl: string) {
  const name = escapeHtml(appName);
  return {
    subject: `【${appName}】确认登录`,
    text: `在 ${appName} 登录：打开下面的链接，点和屏幕上一样的数字。\n${confirmUrl}\n\n或者输入验证码：${code}\n10 分钟内有效。不是你本人操作请忽略。`,
    html: `<div style="font:16px/1.6 -apple-system,system-ui,sans-serif;max-width:420px;margin:0 auto;padding:24px;color:#17191C">
<p style="margin:0 0 16px">登录 ${name}：点下面的按钮，再点和屏幕上一样的数字。</p>
<p style="margin:0 0 24px"><a href="${escapeHtml(confirmUrl)}" style="display:inline-block;background:#17191C;color:#FFFFFF;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:12px">确认登录</a></p>
<p style="margin:0 0 4px;color:#5E646B;font-size:14px">或者输入验证码：</p>
<p style="margin:0 0 16px;font-size:28px;font-weight:700;letter-spacing:6px">${code}</p>
<p style="margin:0;color:#5E646B;font-size:13px">10 分钟内有效。不是你本人操作请忽略这封邮件。</p></div>`,
  };
}

/** 确认页（自包含 HTML，严格 CSP） */
export function renderConfirmPage(appName: string, appNameEn: string): Response {
  const zh = JSON.stringify(appName);
  const en = JSON.stringify(appNameEn);
  const html = `<!doctype html>
<html lang="zh">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex">
<title>${escapeHtml(appName)}</title>
<style>
:root{color-scheme:light dark;--bg:#FAF9F6;--card:#FFFFFF;--ink:#17191C;--muted:#5E646B;--line:#E4E3DD;--accent:#1F5EFF;--ok:#067647;--err:#B42318}
@media (prefers-color-scheme:dark){:root{--bg:#141619;--card:#1C1F24;--ink:#F1F3F5;--muted:#9CA3AF;--line:#2D323A;--accent:#4C82FF;--ok:#32D583;--err:#F97066}}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,sans-serif}
main{max-width:420px;margin:48px auto;padding:0 16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:24px;text-align:center}
h1{font-size:20px;margin:0 0 8px}p{margin:0 0 16px;color:var(--muted)}
.nums{display:flex;gap:12px;justify-content:center;margin:20px 0}
.nums button{width:84px;height:84px;border-radius:16px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font-size:34px;font-weight:700;cursor:pointer}
.nums button:active{border-color:var(--accent)}
.meta{font-size:14px;word-break:break-all}.ok{color:var(--ok)}.err{color:var(--err)}
</style>
</head>
<body><main><div class="card" id="box"><p id="msg"></p></div></main>
<script>
const en=!/^zh/i.test(navigator.language||'');const N=en?${en}:${zh};
const T=en?{load:'Loading…',title:'Sign in to '+N,pick:'Tap the number shown on the screen where you are signing in.',
from:'Requested from ',ok:'Signed in. Go back to the '+N+' window — it continues automatically.',
wrong:'That number did not match, so this sign-in was cancelled. Start again from '+N+'.',
gone:'This link has expired or was already used. Start again from '+N+'.',done:'Already confirmed.',fail:'Something went wrong. Please try again.'}
:{load:'正在打开…',title:'登录'+N,pick:'点一下和你登录那个屏幕上一样的数字。',from:'发起登录：',
ok:'已确认。回到'+N+'窗口，会自动登进。',wrong:'数字不对，这次登录已作废。请回到'+N+'重新发起。',
gone:'这个链接已过期或已用过。请回到'+N+'重新发起。',done:'已经确认过了。',fail:'出了点问题，请再试一次。'};
const box=document.getElementById('box');document.getElementById('msg').textContent=T.load;
const token=(new URLSearchParams(location.hash.slice(1))).get('t')||'';
history.replaceState(null,'',location.pathname);
async function post(path,body){const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return r.json().catch(()=>({}))}
function say(text,cls){box.replaceChildren();const p=document.createElement('p');p.textContent=text;if(cls)p.className=cls;box.append(p)}
async function choose(n){const j=await post('/api/auth/link-confirm',{token,pick:n}).catch(()=>({}));
if(j.result==='ok')say(T.ok,'ok');else if(j.result==='wrong')say(T.wrong,'err');else if(j.result==='expired')say(T.gone,'err');else say(T.fail,'err')}
(async()=>{const j=await post('/api/auth/link-info',{token}).catch(()=>({}));
if(j.state==='done')return say(T.done,'ok');if(j.state!=='pending')return say(T.gone,'err');
box.replaceChildren();const h=document.createElement('h1');h.textContent=T.title;const p=document.createElement('p');p.textContent=T.pick;
const nums=document.createElement('div');nums.className='nums';
for(const n of j.choices){const b=document.createElement('button');b.type='button';b.textContent=String(n);
b.onclick=()=>{nums.querySelectorAll('button').forEach(x=>x.disabled=true);choose(n)};nums.append(b)}
const meta=document.createElement('p');meta.className='meta';
meta.textContent=j.email+' · '+T.from+(j.device||'—')+' · '+new Date(j.createdAt).toLocaleTimeString();
box.append(h,p,nums,meta)})();
</script>
</body></html>`;
  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'private, no-store',
      'referrer-policy': 'no-referrer',
      'x-robots-tag': 'noindex',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}
