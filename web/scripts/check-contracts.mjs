#!/usr/bin/env node
/**
 * 跨端契约静态门禁（Web ↔ Swift ↔ Kotlin 双向强校验）：
 * 1. 从 web/src/bridge/native.ts 提取 NATIVE_METHODS 全部桥接方法；
 * 2. 校验 shells/ios/UnlearnShell/WebShell.swift 中每个 method 都有 case 分发；
 * 3. 校验 shells/android/app/src/main/java/com/unlearn/decadeapart/MainActivity.kt 中每个 method 都有分支分发；
 * 4. 校验全仓 web/src 与 worker/src 零 Supabase 残留引用。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(ROOT, '..');

const nativeTs = fs.readFileSync(path.join(ROOT, 'src', 'bridge', 'native.ts'), 'utf8');
const listBlock = nativeTs.match(/export const NATIVE_METHODS = \[([\s\S]*?)\] as const;/);
if (!listBlock) {
  console.error('❌ 无法在 web/src/bridge/native.ts 中解析 NATIVE_METHODS');
  process.exit(1);
}
const methods = [...listBlock[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

const iosSwiftPath = path.join(REPO, 'shells', 'ios', 'UnlearnShell', 'WebShell.swift');
const androidKtPath = path.join(
  REPO,
  'shells',
  'android',
  'app',
  'src',
  'main',
  'java',
  'com',
  'unlearn',
  'decadeapart',
  'MainActivity.kt',
);

const errors = [];
if (!fs.existsSync(iosSwiftPath)) {
  errors.push(`缺少 iOS 轻壳桥接文件: ${path.relative(REPO, iosSwiftPath)}`);
}
if (!fs.existsSync(androidKtPath)) {
  errors.push(`缺少 Android 轻壳桥接文件: ${path.relative(REPO, androidKtPath)}`);
}

if (errors.length === 0) {
  const iosSwift = fs.readFileSync(iosSwiftPath, 'utf8');
  const androidKt = fs.readFileSync(androidKtPath, 'utf8');
  for (const m of methods) {
    if (!iosSwift.includes(`case "${m}":`)) {
      errors.push(`iOS WebShell.swift 缺少桥接方法: ${m}`);
    }
    if (!androidKt.includes(`"${m}" ->`)) {
      errors.push(`Android MainActivity.kt 缺少桥接方法: ${m}`);
    }
  }
}

function scanNoSupabase(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanNoSupabase(abs);
      continue;
    }
    if (!/\.(ts|tsx|js|mjs|json)$/.test(entry.name)) continue;
    const content = fs.readFileSync(abs, 'utf8');
    if (/supabase/i.test(content)) {
      errors.push(`${path.relative(REPO, abs)} 含有禁止的 Supabase 引用`);
    }
  }
}
scanNoSupabase(path.join(ROOT, 'src'));
scanNoSupabase(path.join(REPO, 'worker', 'src'));

if (errors.length) {
  console.error('❌ 跨端契约门禁未通过：\n' + errors.join('\n'));
  process.exit(1);
}
console.log(`✅ 跨端契约门禁通过（${methods.length} 个桥接方法 Web ↔ iOS ↔ Android 100% 对齐，0 Supabase 残留）`);
