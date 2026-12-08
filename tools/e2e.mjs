// Headless smoke test of web/dist/index.html: play several moves, check rejections, screenshot.
import { chromium } from 'playwright';
import path from 'node:path';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto('file://' + path.resolve('web/dist/index.html'));
const t0 = Date.now();
await page.waitForFunction(() => !document.getElementById('in').disabled, null, { timeout: 60000 });
console.log('initial analysis ms', Date.now() - t0, 'judge:', await page.textContent('#judge'));
const say = async (w) => {
  await page.fill('#in', w); await page.click('#go');
  await page.waitForFunction(() => !document.getElementById('in').disabled || document.querySelector('.end'), null, { timeout: 60000 });
  return page.textContent('#msg');
};
console.log('bad head ->', await say('すいか'));
console.log('unknown ->', await say('りりりりり'));
console.log('kanji 領収書 ->', await say('領収書'));
console.log('judge:', await page.textContent('#judge'), ' need:', await page.textContent('#kana'));
await page.click('#hint'); console.log('hint1:', await page.textContent('#msg'));
await page.click('#hint'); console.log('hint2:', await page.textContent('#msg'));
// play the hinted word (keeps the win), then a deliberately poor word
const hinted = (await page.textContent('#msg')).match(/たとえば「([^（」]+)/)[1];
console.log('play hint', hinted, '->', await say(hinted), '| judge:', await page.textContent('#judge'));
await page.screenshot({ path: 'reports/screenshot-mobile.png' });
console.log('chain:', (await page.$$eval('.w .s', (a) => a.map((x) => x.textContent))).join(' → '));
console.log('errors:', errors);
await browser.close();
