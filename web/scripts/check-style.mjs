#!/usr/bin/env node
/**
 * 风格硬代码静态门禁（遵循 hardcoded-style-gate.md）：
 * 1. 扫描 src/（排除 styles/tokens.css）中是否存在野生 #hex / rgb() / hsl() 色值或未授权 backdrop-filter；
 * 2. 扫描 src/styles/app.css 与 ts/tsx 中引用的 var(--xxx) 是否全都在 tokens.css 中定义（零幽灵变量）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const TOKENS_FILE = path.join(SRC, 'styles', 'tokens.css');

const tokensCss = fs.readFileSync(TOKENS_FILE, 'utf8');
const definedVars = new Set([...tokensCss.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map((m) => m[1]));

const errors = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(abs);
      continue;
    }
    if (!/\.(css|ts|tsx)$/.test(entry.name)) continue;
    if (abs === TOKENS_FILE) continue;
    const rel = path.relative(ROOT, abs);
    const content = fs.readFileSync(abs, 'utf8');
    const lines = content.split('\n');
    lines.forEach((line, idx) => {
      const ln = idx + 1;
      if (/#[0-9a-fA-F]{3,8}\b/.test(line) || /\b(?:rgb|rgba|hsl|hsla)\s*\(/.test(line)) {
        errors.push(`${rel}:${ln} 禁止野生色值 -> ${line.trim()}`);
      }
      if (/backdrop-filter\s*:/.test(line)) {
        errors.push(`${rel}:${ln} 禁止未授权 backdrop-filter -> ${line.trim()}`);
      }
      for (const m of line.matchAll(/var\((--[a-z0-9-]+)/gi)) {
        if (!definedVars.has(m[1])) {
          errors.push(`${rel}:${ln} 引用了未在 tokens.css 定义的幽灵变量 ${m[1]}`);
        }
      }
    });
  }
}

walk(SRC);

if (errors.length) {
  console.error('❌ 风格硬代码门禁未通过：\n' + errors.join('\n'));
  process.exit(1);
}
console.log(`✅ 风格门禁通过（${definedVars.size} 个设计令牌，0 野生色值，0 幽灵变量）`);
