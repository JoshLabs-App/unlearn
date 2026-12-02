# 01Unlearn-English · 待办 / 待 Josh 决定

每条写清三件事：现状 / 影响 / 需要 Josh 决定什么（给推荐选项）。
做完的移到「已关闭」，注明日期，不要直接删。

## 待决

### 旧客户端的邮箱登录没套「邮件确认 + 三选一」（2026-12-01）

- **现状**：v2（unlearn.joshlabs.app，Web 内核 + Worker，轻壳 App 也用它）已改成标准做法。还剩两处旧登录：① `apps/mobile`（Expo，Supabase 验证码）；② joshlabs.app 上线着的旧网页版《十年之约》`00JoshLabs/unlearn-english/a-decade-apart/auth.js`——**纯 Supabase magic link，没有验证码**，点链接那台设备登进，用的是 JoshMoney / Selah 共用的 Supabase 项目。
- **影响**：旧版用户登录体验不一致；② 在公司邮箱下会被安全扫描预先点掉链接。
- **2026-12-01 ② 已做**（JOSHUA「按你推荐的做，旧网页版跳转到新版」）：joshlabs.app `/unlearn-english/*` 和 Pages 项目 `unlearn-eng.pages.dev/*` 全部 301 到 unlearn.joshlabs.app，门户首页磁贴也改指新版；旧网页版 Supabase 云存档未迁（新版从零开始）。
- **剩 ①**：`apps/mobile` 不改，随旧 App 淘汰。

## 已关闭

