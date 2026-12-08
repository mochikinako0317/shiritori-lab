// Full-dictionary analysis: per-kana start/end counts, trap levels, and the exact outcome when a
// player must start with each kana (no words used yet except しりとり).
import fs from 'node:fs';
import { N, Solver, buildGraph, reduce, prune, kanaOf } from '../src/shiritori.js';
import { ordered } from '../src/words.js';
const all = ordered(JSON.parse(fs.readFileSync('data/words.json', 'utf8')));
const { C } = buildGraph(all, ['しりとり']);
const R = reduce(C), P = prune(R);
const tt = new Map();
const rows = [];
for (let x = 0; x < N; x++) {
  let start = 0, end = 0, rs = 0, re = 0;
  for (let v = 0; v < N; v++) { start += C[x * N + v]; end += C[v * N + x]; rs += R[x * N + v]; re += R[v * N + x]; }
  if (!start && !end) continue;
  const s = new Solver(C, { tt, deadline: Date.now() + 30000 });
  let mover = null; const t0 = Date.now();
  try { mover = s.win(x) ? 'WIN' : 'LOSE'; } catch { mover = 'timeout'; }
  rows.push({ kana: kanaOf(x), start, end, netReducedOut: rs, netReducedIn: re, mover, ms: Date.now() - t0 });
}
console.log('levels', P.levels.map((l) => ({ sinks: l.sinks.map(kanaOf).join(''), hot: l.hot.map(kanaOf).join('') })));
rows.sort((a, b) => (a.netReducedOut - a.netReducedIn) - (b.netReducedOut - b.netReducedIn));
console.log('kana | 始まる語 | 終わる語 | 相殺後 出/入 | 手番側');
for (const r of rows) console.log(`${r.kana} | ${r.start} | ${r.end} | ${r.netReducedOut}/${r.netReducedIn} | ${r.mover} (${r.ms}ms)`);
const wins = rows.filter((r) => r.mover === 'WIN').map((r) => r.kana).join('');
const loses = rows.filter((r) => r.mover === 'LOSE').map((r) => r.kana).join('');
console.log('mover wins at:', wins); console.log('mover loses at:', loses);
fs.writeFileSync('reports/kana-table.json', JSON.stringify(rows, null, 1));
