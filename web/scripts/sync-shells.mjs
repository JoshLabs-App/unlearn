#!/usr/bin/env node
/**
 * 将 web/dist 静态内核包同步到 iOS 轻壳（shells/ios/UnlearnShell/Web）
 * 与 Android 轻壳（shells/android/app/src/main/assets/web），供 0ms 本地离线秒开。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(ROOT, '..');
const DIST = path.join(ROOT, 'dist');

if (!fs.existsSync(path.join(DIST, 'pack-manifest.json'))) {
  throw new Error('请先运行 npm run build 生成 web/dist 与 pack-manifest.json');
}

const targets = [
  path.join(REPO, 'shells', 'ios', 'UnlearnShell', 'Web'),
  path.join(REPO, 'shells', 'android', 'app', 'src', 'main', 'assets', 'web'),
];

for (const dst of targets) {
  fs.rmSync(dst, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.cpSync(DIST, dst, { recursive: true });
  console.log(`✅ Synced static bundle -> ${path.relative(REPO, dst)}`);
}
