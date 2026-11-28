# 别学英语（Unlearn English）· 五端轻壳与静态内核双向契约

> 对齐 OpenBizBooks 与 01榴莲英语 v2.0 架构：10% 原生轻壳（iOS SwiftUI + Android Kotlin）+ 90% 唯一 Vite 纯静态离线内核 + 纯 Cloudflare Worker & D1（零 Supabase）。

## 1. 静态包与无感热更契约
- 构建入口：`cd web && npm run build`
- 清单：`dist/pack-manifest.json`（`schemaVersion: 1`, `hostProtocol: 1`, `bundleId`, `builtAt`, `origin: "https://unlearn.joshlabs.app"`, `files[{ path, size, sha256 }]`）
- 版本：`dist/web-version.json`（`schema: 1`, `version`, `build`, `builtAt`）
- 响应头：Worker 对 `/pack-manifest.json` 和 `/web-version.json` 强制 `Cache-Control: no-store, no-cache`。
- 原生离线拦截：
  - iOS：`WKURLSchemeHandler` 拦截 `unlearn://app/`，优先读 `PackStore` 激活目录，回落内置 `Bundle.main/Web`。
  - Android：`WebViewAssetLoader` 拦截 `https://appassets.androidplatform.net/`，优先读 `PackStore` 激活目录，回落内置 `assets/web`。
- 静默切换：绝不弹「发现新版本/点击刷新」弹窗；仅在退后台或失焦闲置 ≥15s 且无活跃输入/音频/弹窗时静默切新包。

## 2. Web ↔ 原生桥接方法（`web/src/bridge/native.ts`）
`web/scripts/check-contracts.mjs` 强校验以下 4 个方法在 Web / Swift / Kotlin 三端 100% 同步：
- `auth.signInWithApple`：iOS 原生 Sign in with Apple，返回 `{ idToken, email? }`；Android 返回 `apple_sign_in_ios_only`。
- `system.openExternal`：唤起系统浏览器打开外链。
- `system.haptic`：原生线性马达触觉反馈（`light` / `medium` / `selection` / `success` / `error`）。
- `system.checkUpdate`：设置页手动检查更新，返回 `{ bundleId, nativeVersion }`。

## 3. 云端后端契约（纯 Cloudflare Worker + D1）
- 线上地址：`https://unlearn.joshlabs.app`
- 数据库：`unlearn-sync`（`users`, `login_codes`, `sessions`, `user_saves`, `leaderboard`）
- 认证方式：6 位邮箱验证码（主入口，Resend 发信）+ iOS Apple 登录；零 Supabase 依赖。
