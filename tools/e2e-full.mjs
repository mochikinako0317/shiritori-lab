// Game A: follow hints to the end (user must win). Game B: open with りんご (a losing move).
import { chromium } from 'playwright';
import path from 'node:path';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const ready = () => page.waitForFunction(() => !document.getElementById('in').disabled || document.querySelector('.end'), null, { timeout: 60000 });
const say = async (w) => { await page.fill('#in', w); await page.click('#go'); await ready(); };
await page.goto('file://' + path.resolve('web/dist/index.html')); await ready();
let moves = 0, maxWait = 0;
while (!(await page.$('.end')) && moves < 1500) {
  if (await page.isDisabled('#hint')) { console.log('hint disabled at move', moves, 'judge=', await page.textContent('#judge'), 'need', await page.textContent('#kana'), 'chain', (await page.$$eval('.w .s', (a) => a.map((x) => x.textContent))).slice(-6).join('→')); break; }
  await page.click('#hint'); await page.click('#hint');
  const m = (await page.textContent('#msg')).match(/たとえば「([^（」]+)/);
  if (!m) { console.log('no hint! judge=', await page.textContent('#judge')); break; }
  const t = Date.now(); await say(m[1]); maxWait = Math.max(maxWait, Date.now() - t); moves++; if (moves % 50 === 0) console.log('  ...', moves, 'moves, max wait', maxWait);
}
console.log('A: user moves', moves, 'result:', await page.textContent('.end .big'), '|', await page.textContent('.end p'), '| max wait ms', maxWait);
await page.waitForTimeout(400);
await page.screenshot({ path: 'reports/screenshot-win.png' });
await page.click('.end button'); await ready();
await say('りんご');
await page.waitForTimeout(400);
console.log('B: judge after りんご:', await page.textContent('#judge'), '| tag:', await page.textContent('.tag').catch(() => 'none'));
await page.screenshot({ path: 'reports/screenshot-mistake.png' });
// keep playing plausible words until the AI finishes us off
let n2 = 0;
while (!(await page.$('.end')) && n2 < 400) {
  const w = await page.evaluate(() => {
    const need = document.getElementById('kana').textContent;
    const said = new Set([...document.querySelectorAll('.w .r')].map((e) => e.textContent));
    const ok = WORDS.filter((w) => w.r[0] === need && !w.r.endsWith('ん') && !said.has(w.r) && w.w !== w.r);
    return ok.length ? ok[Math.floor(Math.random() * ok.length)].w : null;
  });
  if (!w) break;
  await say(w); n2++;
}
console.log('B end:', await page.textContent('.end .big').catch(() => 'not ended'), '|', await page.textContent('.end p').catch(() => ''), '| moves', n2);
await page.screenshot({ path: 'reports/screenshot-lose.png' });
console.log('errors:', errors);
await browser.close();
