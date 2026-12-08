#!/usr/bin/env node
/**
 * 发布前速度 / 版面门禁（JOSHUA 2026-12-08，全系规范 APP/skills/joshlabs-dev/references/perf-gate.md）：
 * 构建完、上传前，本机按「手机 4G」「电脑宽带」两档限速打开这次的产物，超速或横向溢出就 exit 1，不让发。
 * 实现在全系公用库 ~/bin/perf-gate-lib.mjs，这里只登记本项目的产物目录；上限在 scripts/perf-budgets.json（水位线只降不升）。
 * 用法：node scripts/perf-gate.mjs [--dist=名|all] [--tighten] [--runs=3] [--<名>-dir=别处产物]
 * 紧急修线上故障可 PERF_GATE_SKIP="原因" 跳过一次（只打印，不放宽），事后补 O- 条目。
 */
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LIB = join(homedir(), 'bin/perf-gate-lib.mjs');
if (!existsSync(LIB)) {
  if (process.env.CI || process.env.WORKERS_CI) {
    console.warn('[速度门禁] 云端构建没有公用库和 Chrome，跳过实测（本机发布照常卡）');
    process.exit(0);
  }
  throw new Error(`缺少 ${LIB}（全系公用的速度门禁库）`);
}
const lib = await import(pathToFileURL(LIB).href);
await lib.runPerfGate({
  root: resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  dists: { web: 'web/dist' },
});
