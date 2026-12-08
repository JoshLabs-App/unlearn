# 游戏化学英语 · 交接文档

_最后更新：2026-12-06_

## 当前状态

已完成对标 OpenBizBooks / 01榴莲英语 v2.0 的全栈架构升级，并于 2026-12-06 完成品牌升级为「游戏化学英语」及掌上游戏机多端图标焕新：
- **90% 唯一 Vite 静态内核（`web/`）**：React 19 + TypeScript + Vite 6 + `react-router-dom`，完整移植 `游戏化学英语`（原 `01别学英语`）游戏引擎（95 章《十年之约》+《贝克街侦探》、诚实词汇统计、三选一动态干扰项、主动+被动复习队列、闪回与拼词确认、连胜/连胜冻结、爱心、成就、多书架、R2 原声朗读与词典）。
- **10% 原生轻壳（`shells/ios/UnlearnShell` + `shells/android`）**：
  - iOS：SwiftUI + `WKWebView` + `WKURLSchemeHandler` (`unlearn://app/`) + `PackStore.swift`（0ms 离线秒开 + SHA-256 增量热更 + `installedOnBuiltinId` 防倒挂）+ Sign in with Apple + 原生触觉反馈。
  - Android：Kotlin + `WebView` + `WebViewAssetLoader` (`https://appassets.androidplatform.net/`) + `PackStore.kt` + 安全区 CSS 变量注入 + 原生触觉反馈。
- **纯 Cloudflare 后端（`worker/`）**：
  - 线上地址：`https://unlearn.joshlabs.app`
  - Cloudflare Worker + Static Assets + D1 数据库 `unlearn-sync`（`2b70d1dd-c1f9-4064-86d5-a0deb7db551e`）
  - 账号认证：6 位邮箱验证码为主入口（Resend 发信）+ iOS Apple 登录 + 跨端存档同步 + 公开排行榜 + 自助删号，零 Supabase 残留。
- **硬代码门禁**：
  - `cd web && npm run check`：`tsc --noEmit` + `check:style`（唯一设计令牌 `tokens.css`，0 野生色值、0 幽灵变量）+ `check:contracts`（Web ↔ Swift ↔ Kotlin 4 个桥接方法 100% 对齐 + 0 Supabase 残留）。
  - `cd web && npm run build && npm run sync:shells`：构建静态包、生成 `pack-manifest.json` & `web-version.json` 并同步到 iOS / Android 轻壳。

## 关键决定

见 `docs/DECISIONS.md` 与 `docs/THIN-SHELL-CONTRACT.md`。

## 常用验证与发布命令

```bash
cd web && npm run check && npm run build && npm run sync:shells
cd worker && NODE_OPTIONS="--import=file://$HOME/bin/cf-wrangler-net.mjs --no-network-family-autoselection" npm run deploy
```

`npm run deploy` = 发布前速度 / 版面门禁（`scripts/perf-gate.mjs`，公用 `~/bin/perf-gate-lib.mjs`，上限 `scripts/perf-budgets.json`，水位线只降不升、调高要 JOSHUA 原话）+ `wrangler deploy`；不要再直接 `npx wrangler deploy` 绕过门禁（2026-12-08）。

## 下一步

1. 跟进 App Store `2.0.0 (build 9)` 审核结果（2026-12-06 已改名为「游戏化学英语」并挂掌机新图标重新送审，`WAITING_FOR_REVIEW`）；真机已直装 iOS `build 9` 与 Android `2.0.2 (4)`。
2. 如需给旧版 `apps/mobile` 仍在线上的老用户做数据迁出，可在后续按需执行。

- 每晚速度体检（2026-12-04）：`scripts/speed-check.mjs`（公用 `~/bin/speed-lib.mjs`）由 `~/bin/speed-nightly.mjs` 每晚 02:30 调用，结果在 `docs/perf/nightly/`。
