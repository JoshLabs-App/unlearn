# 01Unlearn-English · 待办 / 待 Josh 决定

每条写清三件事：现状 / 影响 / 需要 Josh 决定什么（给推荐选项）。
做完的移到「已关闭」，注明日期，不要直接删。

## 待决

### O-1 学习页电脑版首屏 1113KB，超客户页 500KB 标准（存量超标，2026-12-08 立）

- **现状**：2026-12-08 接入发布前速度 / 版面门禁时实测，学习页 `/` 手机 126KB、电脑 1113KB；电脑宽度一打开就拉 `data/game-content.json` 450KB + `data/remote-audio-manifest.json` 351KB。已在 `scripts/perf-budgets.json` 标「存量超标: O-1」，只卡水位线（不许再变重）。时间都在标准内。
- **影响**：电脑首屏多下 0.6MB，宽带下影响小。
- **需要 Josh 决定**：无产品取舍，代理接着做——两份 JSON 按需加载 / 按课拆分，修完删 `存量超标` 字段并 `node scripts/perf-gate.mjs --tighten`。

### 旧客户端的邮箱登录没套「邮件确认 + 三选一」（2026-12-01）

- **现状**：v2（unlearn.joshlabs.app，Web 内核 + Worker，轻壳 App 也用它）已改成标准做法。还剩两处旧登录：① `apps/mobile`（Expo，Supabase 验证码）；② joshlabs.app 上线着的旧网页版《十年之约》`00JoshLabs/unlearn-english/a-decade-apart/auth.js`——**纯 Supabase magic link，没有验证码**，点链接那台设备登进，用的是 JoshMoney / Selah 共用的 Supabase 项目。
- **影响**：旧版用户登录体验不一致；② 在公司邮箱下会被安全扫描预先点掉链接。
- **2026-12-01 ② 已做**（JOSHUA「按你推荐的做，旧网页版跳转到新版」）：joshlabs.app `/unlearn-english/*` 和 Pages 项目 `unlearn-eng.pages.dev/*` 全部 301 到 unlearn.joshlabs.app，门户首页磁贴也改指新版；旧网页版 Supabase 云存档未迁（新版从零开始）。
- **剩 ①**：`apps/mobile` 不改，随旧 App 淘汰。

### 全面停用 Supabase：迁移范围与进度（2026-12-01，JOSHUA「全系列工具保持一致的技术接口与能力」）

- **范围（盘点结果）**：共享 Supabase 项目 `tgobadhdylarhssudplc` 里属于本 App 的只有 `english_game_saves`（7 人）、`english_game_leaderboard`（4 行）；Storage 里没有本 App 的桶（`request-photos` 属别的项目）。v2 Web 内核 + Worker 早已是 D1 + 自有令牌（`unlearn-sync`），登录走邮箱确认链接标准。
- **已做（2026-12-01）**：① `worker/scripts/migrate-from-supabase.mjs` 把有本 App 数据的旧用户按邮箱迁进 D1（含 Apple/Google 的 sub，D1 已有的不覆盖，可重跑）——先本地 D1 演练两遍结果一致，再迁线上；② Supabase 上这几张表撤掉 anon/authenticated 的 insert/update，表注释标 ARCHIVE，原数据一条没删（恢复：`grant insert, update on <表> to authenticated`）。
- **剩下**：旧 Expo 版 `apps/mobile`还装在用户手机上的旧原生版仍连 Supabase：登录照常、读旧存档照常，但新进度写不进去（只留在本机）。用户登录 v2 后，云端存档从 D1 拉回。
- **要 JOSHUA 本人做**：把 v2 轻壳提交 App Store / Google Play，替换旧原生版（提审要你本人操作）。旧代码目录已于 2026-12-01 归档（标签 `archive/legacy-2026-12-01`，见 DECISIONS）。

## 已关闭
### 只有 Apple 匿名中转邮箱的老用户 ✓ 2026-12-01

- **现状**：去掉 Apple 登录后，这些用户只能用邮箱登录，但账号上只有 Apple 中转地址：`4k224bgnb9@…`、`nk7bgsr2tz@…`、`jbc8gndjtv@…`（3 人，均 @privaterelay.appleid.com）。理论上中转地址能收信（Apple 会转发到他真实邮箱），但前提是发信域名 `joshlabs.app` 已在 Apple 开发者后台「Sign in with Apple for Email Communication」登记，否则邮件会被 Apple 拦下。
- **影响**：如果收不到登录邮件，他们就进不了原账号（数据还在 D1）。
- **要 JOSHUA 决定**：推荐 ① 你在 Apple 开发者后台把 `login@joshlabs.app` / `joshlabs.app` 登记为中转发信源（要你本人登录操作），登记后他们照常用中转邮箱登录；② 有人来问时再手动把账号邮箱改成他的真实邮箱。没你点头不动这些账号。

- **已关闭（2026-12-01）**：JOSHUA 选「登记中转发信源」。已在 Apple 开发者后台「Sign in with Apple for Email Communication」登记域名 `joshlabs.app` 和地址 `login@joshlabs.app`，SPF 两项均显示通过；这些用户用中转邮箱就能收到登录邮件，账号不动。


