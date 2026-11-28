#!/usr/bin/env node
/**
 * 将唯一内容资产同步到 web/public/data/ 与 web/public/assets/，
 * 确保 Web 与原生轻壳共用同一份静态数据（离线秒开、零重复维护）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(ROOT, '..');
const SRC_CONTENT = path.join(REPO, 'apps', 'mobile', 'content');
const DST_DATA = path.join(ROOT, 'public', 'data');
const DST_ASSETS = path.join(ROOT, 'public', 'assets');

fs.mkdirSync(path.join(DST_DATA, 'books'), { recursive: true });
fs.mkdirSync(DST_ASSETS, { recursive: true });

const dataFiles = [
  ['game-content.json', 'game-content.json'],
  ['word-dict.json', 'word-dict.json'],
  ['remote-audio-manifest.json', 'remote-audio-manifest.json'],
  ['word-audio-manifest.json', 'word-audio-manifest.json'],
  ['books/index.json', 'books/index.json'],
  ['books/baker-street.json', 'books/baker-street.json'],
];

for (const [srcRel, dstRel] of dataFiles) {
  const src = path.join(SRC_CONTENT, srcRel);
  const dst = path.join(DST_DATA, dstRel);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing content asset: ${src}`);
  }
  fs.copyFileSync(src, dst);
}

// 同步图标与封面
const assetCopies = [
  [path.join(REPO, 'icons', 'icon-180.png'), path.join(DST_ASSETS, 'icon-180.png')],
  [path.join(REPO, 'icons', 'icon-192.png'), path.join(DST_ASSETS, 'icon-192.png')],
  [path.join(REPO, 'icons', 'icon-512.png'), path.join(DST_ASSETS, 'icon-512.png')],
  [path.join(REPO, 'icons', 'icon-maskable-512.png'), path.join(DST_ASSETS, 'icon-maskable-512.png')],
  [path.join(REPO, 'apps', 'mobile', 'assets', 'images', 'a-decade-apart-cover.jpg'), path.join(DST_ASSETS, 'cover-a-decade-apart.jpg')],
  [path.join(REPO, 'apps', 'mobile', 'assets', 'images', 'baker-street-cover.jpg'), path.join(DST_ASSETS, 'cover-baker-street.jpg')],
];

for (const [src, dst] of assetCopies) {
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dst);
  }
}

console.log(`✅ Synced ${dataFiles.length} content JSON files & icons into web/public/`);
