# 01Unlearn-English · 待办 / 待 Josh 决定

每条写清三件事：现状 / 影响 / 需要 Josh 决定什么（给推荐选项）。
做完的移到「已关闭」，注明日期，不要直接删。

## 待决

### 旧客户端的邮箱登录没套「邮件确认 + 三选一」（2026-12-01）

- **现状**：v2（unlearn.joshlabs.app，Web 内核 + Worker，轻壳 App 也用它）已改成标准做法。还剩两处旧登录：① `apps/mobile`（Expo，Supabase 验证码）；② joshlabs.app 上线着的旧网页版《十年之约》`00JoshLabs/unlearn-english/a-decade-apart/auth.js`——**纯 Supabase magic link，没有验证码**，点链接那台设备登进，用的是 JoshMoney / Selah 共用的 Supabase 项目。
- **影响**：旧版用户登录体验不一致；② 在公司邮箱下会被安全扫描预先点掉链接。
- **要 JOSHUA 决定**：推荐 ① 不改、随旧 App 淘汰；② **把旧网页版的登录入口改成跳转 unlearn.joshlabs.app**（或整页 301 到 v2），不在共用 Supabase 上另建 Edge Function。选后者要确认旧网页版的 Supabase 存档是否需要迁到 D1。

## 已关闭

