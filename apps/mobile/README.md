# apps/mobile 开发笔记

## 构建策略：优先本地，别默认往云上跑

**这台 Mac 具备完整的本地构建能力，默认就该用它。** 之所以写在最前面，是因为
反复出现"随手 `eas build` 了事"的情况——那不是判断的结果，是没判断。

本地已有的东西（`security find-identity -v -p codesigning` 可自查）：

- `Apple Development: josh.zeng.ca@gmail.com` —— 装真机用
- `Apple Distribution: ruiyan zeng (AJ2998VZH6)` —— **出 App Store 包用，这个也有**
- Xcode 的 DerivedData 缓存 —— 增量编译，改 JS 时几十秒就能出包

EAS 云构建每次要把整个项目打包上传（本项目 279 MB，**光上传就 8 分钟**），
再排队等云端机器，还消耗构建额度。本地增量构建通常一两分钟。

### 什么时候用本地（绝大多数情况）

装到真机调试、验证改动、给自己或测试机装包：

```bash
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
npx expo run:ios --device "<设备名>" --configuration Release
```

设备锁屏会导致最后的 launch 失败（`Cannot launch app ... device is locked`），
但**安装那一步其实已经成功了**，不必重新构建，直接补一条：

```bash
xcrun devicectl device install app --device "<设备名>"   ~/Library/Developer/Xcode/DerivedData/app-*/Build/Products/Release-iphoneos/app.app
```

注意 `expo run:ios --device` 认的是**设备名**不是序列号；Android 那边相反，
`adb -s <序列号>` 才精确，多设备时尤其要指定，否则容易装错机器。

### 什么时候才轮到 EAS

- 需要 App Store distribution profile 而本地没配（本地只有 development profile，
  Xcode 勾上自动管理签名可以生成 App Store 的，配好之后这条也不成立了）
- 在没有 Mac 的机器上，或者 CI 里
- 要用 `eas submit` 直传 App Store Connect 的凭据（EAS 服务器上存着 API key，
  省掉本地配 App Store Connect API key 的步骤）

**结论：先问"本地能不能做"，不能做再上云，而不是反过来。**

### App Store 提审流程（本地构建，不走 EAS）

> ⚠️ **不要用 `eas build` 或 `eas submit --latest`**——前者 8 分钟上传，后者拿的是云构建产物，两者都不是正确做法。
> 固定用下面两条脚本，和 Cabinet-X / AskBible 一样的套路。

**第一步：本地出 App Store IPA**

```bash
cd /Users/joshua/Desktop/APP/01Unlearn-English
bash scripts/build-ios-ipa-local.sh
```

产物在 `dist/mobile/unlearn-ios-latest.ipa`。

**第二步：上传到 App Store Connect**

```bash
bash scripts/submit-ios-ipa-appstore.sh
```

用 `xcrun altool` 直传（API Key 自动从 AskBible 或 APP 根目录找），不依赖 EAS。

**第三步：在 ASC 网页提交审核**

TestFlight 处理完后进版本页 → 选构建版本 → 点右上角「提交以供审核」。
被拒后重提：**不要去 Resolution Center**，回版本页点「更新审核」，那个按钮才亮。
ASC 保存字段后必须硬刷新验证，字段会静默丢失（见 memory 里的 ASC 坑记录）。

## 真机调试(WiFi 无线连接)

1. 手机需要提前用 Xcode 配对过一次(`xcrun devicectl list devices` 能看到 `available (paired)` 状态)。
2. 确认设备状态:

   ```bash
   xcrun devicectl list devices
   ```

3. 构建并安装到真机:

   ```bash
   cd apps/mobile
   npx expo run:ios --device "<设备名>"
   ```

### 常见坑:`pod install` 报 `Unicode Normalization not appropriate for ASCII-8BIT`

原因是终端 `LANG` 没设成 UTF-8,CocoaPods 处理路径编码时报错。执行前先设置:

```bash
export LANG=en_US.UTF-8
export LC_ALL=en_US.UTF-8
```

或者永久写入 `~/.zshrc` / `~/.profile`,避免每次都要重新 export。

## 纯 JS 热更新(不重新装包)

已经装过开发版 App(Dev Client)后,不用每次都重新构建原生包。只要:

1. 启动 Metro:`npx expo start --dev-client`
2. 手机和电脑连同一个 WiFi(非隔离的访客网络)
3. 手机上打开 Dev Client,手动输入 `exp://<电脑局域网IP>:8081` 连接

即可拉取最新 JS 代码。
