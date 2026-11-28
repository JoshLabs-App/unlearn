#!/usr/bin/env node
/**
 * 生成五端同源热更清单 dist/pack-manifest.json（schemaVersion=1, hostProtocol=1,
 * bundleId, builtAt, origin, files[{ path, size, sha256 }]）与 dist/web-version.json。
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

if (!fs.existsSync(DIST)) {
  throw new Error(`Missing dist directory: ${DIST}`);
}

const files = [];

function walk(dir) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (item.name === '.DS_Store') continue;
    const abs = path.join(dir, item.name);
    const rel = path.relative(DIST, abs).split(path.sep).join('/');
    if (item.isDirectory()) {
      walk(abs);
      continue;
    }
    if (rel === 'pack-manifest.json' || rel === 'web-version.json') continue;
    const buf = fs.readFileSync(abs);
    files.push({
      path: rel,
      size: buf.length,
      sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    });
  }
}

walk(DIST);
files.sort((a, b) => a.path.localeCompare(b.path));

const bundleHash = crypto
  .createHash('sha256')
  .update(files.map((f) => `${f.path}:${f.sha256}`).join('\n'))
  .digest('hex')
  .slice(0, 16);

const builtAt = Date.now();
const bundleId = `unlearn-web-${bundleHash}`;

const versionPayload = {
  schema: 1,
  version: PKG.version || '2.0.0',
  build: bundleId,
  builtAt: new Date(builtAt).toISOString(),
};
fs.writeFileSync(path.join(DIST, 'web-version.json'), JSON.stringify(versionPayload, null, 2) + '\n', 'utf8');

const manifest = {
  schemaVersion: 1,
  hostProtocol: 1,
  bundleId,
  builtAt,
  origin: 'https://unlearn.joshlabs.app',
  files,
};
fs.writeFileSync(path.join(DIST, 'pack-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

const totalKB = Math.round(files.reduce((s, f) => s + f.size, 0) / 1024);
console.log(`✅ Generated pack-manifest.json (${bundleId}, ${files.length} files, ${totalKB} KB)`);
