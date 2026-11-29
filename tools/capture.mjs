// Local capture helper (not part of the entry): renders the four R3 ?shot= scenes with the
// Chromium that already lives in the Playwright cache and writes screenshots/*.jpg. Flip is the
// cover, then the storm front, a dug Relic shaft, and the winning stats screen.
// Run: node tools/capture.mjs   (with `node serve.ts --port 8099` already listening)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire('/usr/lib/node_modules/openclaw/');
const { chromium } = require('playwright-core');

const base = process.env.SHOT_BASE ?? 'http://127.0.0.1:8099';
const shots = [
  ['flip', '01-flip.jpg'],
  ['storm', '02-storm.jpg'],
  ['relic', '03-relic.jpg'],
  ['won', '04-won.jpg'],
];

mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch({
  executablePath: '/root/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell',
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', '--no-sandbox'],
});
const errors = [];
for (const [shot, file] of shots) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`${shot}: ${msg.text()}`); });
  page.on('pageerror', (err) => errors.push(`${shot}: ${err.message}`));
  await page.goto(`${base}/?shot=${shot}&seed=8128`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 20000 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `screenshots/${file}`, type: 'jpeg', quality: 84 });
  console.log(`wrote screenshots/${file}`);
  await page.close();
}
await browser.close();
if (errors.length > 0) {
  console.error('console errors:');
  for (const e of errors) console.error('  ' + e);
  process.exit(1);
}
console.log('0 console errors');
