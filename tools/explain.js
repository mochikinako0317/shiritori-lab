// Print the winning strategy tree from a start kana in real words.
import fs from 'node:fs';
import { Game, kanaOf, idx } from '../src/game.js';
import { ordered } from '../src/words.js';
const n = Number(process.argv[2] || 21681), start = process.argv[3] || 'り', depth = Number(process.argv[4] || 3);
const words = ordered(JSON.parse(fs.readFileSync('data/words.json', 'utf8'))).slice(0, n).filter((w) => w.r !== 'しりとり');
const g = new Game(words, { start });
const t0 = Date.now();
function tree2(d, indent) {
  const ev = g.evaluate(20000);
  const win = ev.find((m) => m.wins);
  if (!win) { console.log(indent + '(この局面は負け)'); return; }
  const w = g.unusedOn(win.u, win.v)[0];
  console.log(`${indent}★ ${w.w}（${w.r}）  → 相手は「${kanaOf(win.v)}」から`);
  if (d <= 1) return;
  const save = { cur: g.cur, raw: Int32Array.from(g.raw), used: new Set(g.used), h: g.history.length };
  g.say(w.r);
  const rs = g.rawMoves(win.v);
  if (!rs.length) console.log(`${indent}   相手は返せない → 勝ち`);
  for (const v of rs) {
    const s2 = { cur: g.cur, raw: Int32Array.from(g.raw), used: new Set(g.used), h: g.history.length };
    const r = g.unusedOn(win.v, v)[0];
    console.log(`${indent}   相手: ${r.w}（${r.r}）`);
    g.say(r.r);
    tree2(d - 1, indent + '      ');
    Object.assign(g, { cur: s2.cur, raw: s2.raw, used: s2.used }); g.history.length = s2.h;
  }
  Object.assign(g, { cur: save.cur, raw: save.raw, used: save.used }); g.history.length = save.h;
}
console.log(`辞書 ${words.length} 語, 「しりとり」の次（${start}）から`);
tree2(depth, '');
console.log(`(${(Date.now() - t0) / 1000}s)`);
