// Scaling experiment: exact solve of shiritori on the N most frequent common nouns.
import fs from 'node:fs';
import { N, Solver, buildGraph, reduce, idx, kanaOf } from '../src/shiritori.js';
import { ordered } from '../src/words.js';

const all = ordered(JSON.parse(fs.readFileSync('data/words.json', 'utf8')));
const sizes = (process.argv[2] || '50,100,200,400,800,1600').split(',').map(Number);
const limit = Number(process.argv[3] || 60) * 1000;
const sum = (C) => C.reduce((a, b) => a + b, 0);
const rows = [];
for (const n of sizes) {
  const words = all.slice(0, n);
  const { C } = buildGraph(words, ['しりとり']);
  const R = reduce(C);
  const row = { n, playable: sum(C), reduced: sum(R) };
  const s = new Solver(C, { deadline: Date.now() + limit });
  const t0 = Date.now();
  try {
    const x = idx('り');
    const res = s.analyse(x);
    row.ri = res.some((m) => m.wins) ? 'WIN' : 'LOSE';
    row.riWinning = res.filter((m) => m.wins).map((m) => kanaOf(m.v)).join('');
    row.riMoves = res.length;
    // free opening: first player picks any word
    let freeWins = 0, freeMoves = 0;
    for (let u = 0; u < N; u++) for (const m of s.analyse(u)) { freeMoves++; if (m.wins) freeWins++; }
    row.free = freeWins > 0 ? 'WIN' : 'LOSE';
    row.freeWinRatio = `${freeWins}/${freeMoves}`;
  } catch (e) { if (e.message !== 'timeout') throw e; row.ri = row.ri || 'timeout'; row.free = 'timeout'; }
  row.sec = (Date.now() - t0) / 1000; row.nodes = s.nodes; row.tt = s.tt.size;
  rows.push(row); console.log(JSON.stringify(row));
}
fs.mkdirSync('reports', { recursive: true });
fs.writeFileSync(`reports/scaling-${Date.now()}.json`, JSON.stringify(rows, null, 1));
