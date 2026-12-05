#!/usr/bin/env node
// 每晚速度体检（JOSHUA 2026-12-04）：由 ~/bin/speed-nightly.mjs 调用；只读线上正式站。
// stdout 最后一行：{"items":[{"name","ms","limit"}]}。公用测法见 ~/bin/speed-lib.mjs。
import { homedir } from 'node:os';
const { run } = await import(`${homedir()}/bin/speed-lib.mjs`);
await run(async t => {
  await t.page('首页可交互', 'https://unlearn.joshlabs.app/', { limit: 2000 });
  await t.page('首页可交互（手机）', 'https://unlearn.joshlabs.app/', { limit: 2500, mobile: true });
  await t.api('首页 HTML 接口', 'https://unlearn.joshlabs.app/', { limit: 500 });
});
