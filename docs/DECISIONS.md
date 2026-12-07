# 游戏化学英语 · 决定记录

讨论中一达成共识就当场写在这里，不要攒到收尾。每条三行：决定了什么 / 为什么 / 日期。
推翻的标「已作废 + 日期 + 新决定在哪」，不要删。

## 决定

### 品牌更名为「游戏化学英语」并焕新掌上游戏机多端图标（2026-12-06）

- **决定了什么**：对外中文品牌名统一更名为「游戏化学英语」（纯中文，不强加英文副标），并全面启用 AI 定制的「掌上英语游戏机」作为全端（Web / PWA / iOS / Android）应用图标与 `favicon.ico`；保留既有线上域名（`unlearn.joshlabs.app`）、Worker（`unlearn-english-web`）、D1 数据库（`unlearn-sync`）、原生包名（`com.unlearn.decadeapart`）、URL Scheme（`unlearn`）及本地目录名不变。同日编译安装至真机（iOS `2.0.0 build 9`、Android `2.0.2 versionCode 4`），并在 App Store Connect 撤回旧审后将 `2.0.0 (build 9)` 以「游戏化学英语」及刷新后的合规元数据重新送审（`WAITING_FOR_REVIEW`）。
- **为什么**：突出剧情闯关与「玩中学」的游戏化定位，同时防止改动包名或域名影响老用户云端存档与应用商店覆盖更新。

### 全面对齐 OpenBizBooks / 榴莲英语 v2.0 架构：10% 原生轻壳 + 90% Vite 静态内核 + 纯 Cloudflare D1（2026-11-28）

- **决定了什么**：将 `01别学英语` 从旧版 Expo + Supabase 架构升级为 `web/`（90% 唯一 Vite 纯静态离线内核，56 个设计令牌硬卡）+ `worker/`（Cloudflare Worker Static Assets + D1 `unlearn-sync`，部署至 `https://unlearn.joshlabs.app`）+ `shells/ios` & `shells/android`（10% 原生轻壳 + `PackStore` 逐文件 SHA-256 增量静默热更）。认证以 6 位邮箱验证码为主入口（iOS 轻壳附带 Apple 登录），彻底停用 Supabase。
- **为什么**：消除三端重复维护 UI 与重型框架构建成本；日常 99% 改动只需部署一次静态内核即可五端无感同步生效；统一到纯 Cloudflare $0 体系。
- **契约与门禁**：`docs/THIN-SHELL-CONTRACT.md` 锁死双向桥接；`cd web && npm run check` 强制校验 TypeScript、设计令牌硬卡与跨端零 Supabase 残留。

### 邮箱登录改成「邮件确认链接 + 确认页三选一配对数字」（2026-12-01）

- **决定了什么**：按 JoshLabs 标准（`~/Desktop/APP/skills/joshlabs-dev/references/email-link-login.md`，样板 Cabinet-X D-266）改 v2 Web 内核 + Worker 的邮箱登录：`/api/auth/request-code` 照旧发 6 位码，同时建等待记录、回 `pendingId` + 两位配对数 `pick`；邮件里加「确认登录」按钮 → `/api/auth/confirm#t=…` 确认页三选一，点对后原窗口（`verify-code` 带 `pendingId` 每 2 秒轮询）自动登进，点错整条作废；6 位码兜底保留。实现 `worker/src/email-link-login.ts`，测试 `worker/src/email-link-login.test.ts`（`node --test`）。旧 Expo 版 `apps/mobile` 与 joshlabs.app 上的旧网页版《十年之约》（Supabase）不改，见 OPEN-ITEMS。
- **为什么**：JOSHUA 2026-12-01 定全系统一；数字只在确认页不在邮件里（防邮件扫描预开），三选一点错作废（防钓鱼）；新字段全可选，原生轻壳 / 旧客户端用验证码照常能登。

### 旧网页版《十年之约》停用，整体 301 到新版（2026-12-01）

- **决定了什么**：joshlabs.app `/unlearn-english/*`（00JoshLabs 2dc266a `_redirects`）和 Pages 项目 `unlearn-eng` 整站 301 到 `https://unlearn.joshlabs.app/`；门户首页磁贴改指新版。旧版 Supabase 存档不迁（**已作废 2026-12-01**：存档已迁进 D1，见「全面停用 Supabase」）。
- **为什么**：旧版是纯 Supabase magic link（点链接的设备登进、无验证码），不符合邮箱确认登录标准；在共用 Supabase 上另建一套不划算。JOSHUA「按你推荐的做」。


### 三个英语 App 各自的定位写成了跨项目文档，不合并成一个 App（2026-09-18）

- **决定了什么**：150英语 / 榴莲英语 / Unlearn English 保持三个独立产品，共用基建（R2、TTS 流水线、Expo 构建链、Supabase），**不共用品牌、首页、卖点文案和内容 schema**。三者的一句话区分与「新想法该进哪个」的判断规则写进 `~/Desktop/APP/英语产品线定位.md`，根 `CLAUDE.md` 和三个项目的文档顶部都加了指针。
- **为什么**：三者的主轴是**速成 / 系统 / 游戏**，不是难度阶梯。**150 = 速成**（150 个最常用短语覆盖 83%，学完立即用上，故意不求全）；**榴莲 = 系统**（有分级、有语法、全面覆盖的正式课程，新概念的新版）；**Unlearn = 游戏化**（靠剧情拽着走，给坚持不下来的人）。榴莲的「慢而全」和 150 的「快而省」是互相抵消的承诺，合进同一个首页会两边都变钝。
- **最要守住的一条**：150 的价值在**故意不全**，给它加语法体系就是做成一个更差的榴莲；榴莲的价值在**全**，给它加速成承诺就是做成一个更慢的 150。
- **同时决定**：公共基建层的抽取**暂不做**——三个产品目前的瓶颈是用户不是代码重复，重构不产生新用户；等某一个跑出留存数据再说。
- **冲突时**：定位以 `英语产品线定位.md` 为准，实现细节以各项目文档为准。

### 全面停用 Supabase，旧用户迁进 D1（2026-12-01）

- **决定了什么**：账号、会话、云存档全部只走自建 Worker + D1（`unlearn-sync`）+ 项目自己的令牌；旧 Supabase 用户按邮箱迁进 D1（`worker/scripts/migrate-from-supabase.mjs`），Supabase 原表撤写权限只读留档、不删。
- **为什么**：JOSHUA「榴莲英语、别学英语，改用同一样的方式登，也不用 Supabase，让我们全系列工具保持一致的技术接口与能力」。

### 2.0.0 轻壳版提交 App Store（2026-12-01）

- **决定了什么**：iOS 轻壳 2.0.0（build 7）由本机 xcodebuild + 手动签名（`app/scripts/ios/ensure-signing.mjs` 出 App Store 描述文件）打包，altool 上传，ASC API 建 2.0.0 版本、填更新说明、补年龄分级新字段 `socialMedia=false`、挂构建并送审，状态 `WAITING_FOR_REVIEW`，过审后自动发布。新建 `shells/ios/project.yml`（xcodegen）+ 图标 + Apple 登录 entitlements；1.0 支持 iPad，更新必须继续支持（Apple 90101），所以是 iPhone + iPad，iPad 截图沿用 1.0。
- **为什么**：JOSHUA「把两个新版提交 App Store 和 Google Play」。安卓不在 Google Play 上（两个 App 都从没上过 Play，本机也没有 Play 上架凭据），见 OPEN-ITEMS。

### 全系列只留邮箱登录，去掉 Apple / Google（2026-12-01）

- **决定了什么**：Web、Worker、iOS/Android 轻壳全部删掉第三方登录（按钮、原生 AuthenticationServices / 系统认证会话、Apple 登录 entitlement、`/api/auth/apple`）。老用户按邮箱登录落到原账号（D1 `users` 按 email 唯一，测试覆盖）；`apple_sub` 等旧字段保留不删。在审的 iOS 2.0.0 撤回，换成去掉 Apple 登录的 build 8 重新送审。
- **为什么**：JOSHUA「只留邮箱登录，其它APP也是」「全部只留邮箱」。

## 旧代码目录归档（2026-12-01）
- **决定了什么**：JOSHUA「把旧代码目录归档」。旧代码完整打标签 `archive/legacy-2026-12-01`（已推 GitHub），主分支删掉旧目录；还在用的东西挪到新位置。删了 `apps/mobile`（Expo）、根目录旧网页（index.html、a-decade-apart/ 等）、`supabase/`、旧 Pages CI（`push: main` 触发，违反额度规则）；课程内容挪到根目录 `content/`，封面挪到 `content/covers/`。本机残留：旧安卓 keystore 收进 `00/projects/01别学英语/apps/mobile/credentials/`；a-decade-apart 的 TTS 音频（360M）挪到 `~/素材备份待移/01别学英语/a-decade-apart/`；Expo 构建产物和 .venv 挪到 `APP/TEMP/unlearn-TEMP/legacy-untracked/`。
- **为什么**：v2 Web 内核 + 轻壳已上线、已送审，旧 Expo 和 Supabase 代码不再维护，留在主分支只会误导。要看旧代码：`git checkout archive/legacy-2026-12-01`。
- **日期**：2026-12-01

### 2.0.0 触发苹果 4.3(a) Spam 后的元数据纠偏与防撞审铁律（2026-12-03）

- **决定了什么**：不重构轻壳架构；彻底重写 `2.0.0` 的 `whatsNew`（删除与榴莲英语复制粘贴的“全新轻量版 / 后台静默更新 / 邮箱登录”套话）、应用描述、关键词与 `App Review Notes`，副分类新增 `GAMES`（`GAMES_WORD` + `GAMES_ROLE_PLAYING`）以拉开与榴莲英语（`EDUCATION + REFERENCE`）的边界，Support URL 切到 `https://unlearn.joshlabs.app/support` 并同步更新 `web/public/support.html`、`privacy.html`、`web/index.html`；在 Resolution Center 逐条对照说明别学英语与榴莲英语的本质差异后重提。同时将跨项目防 4.3(a) 撞审规范沉淀为全局规则 `~/.gemini/config/rules/app-store-anti-spam-4-3-gate.md`。
- **为什么**：两款英语 App 同日提交 `2.0.0` 且 `whatsNew` 几乎一字不差，叠加轻壳同构与旧版 Review Notes 导致苹果机审+人工误判为 4.3(a) 马甲包。今后全系列 App 提审严禁复用更新日志模板、严禁提及“轻量版/静默更新”，且同大类错峰提审并在 Review Notes 主动写清定位差异。
- **日期**：2026-12-03
