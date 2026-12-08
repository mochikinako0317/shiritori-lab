import test from 'node:test';
import assert from 'node:assert/strict';
import { N, Solver, bruteWin, headTail } from '../src/shiritori.js';

test('headTail rules', () => {
  assert.deepEqual(headTail('こーひー'), ['こ', 'ひ']);
  assert.deepEqual(headTail('でんしゃ'), ['で', 'や']);
  assert.deepEqual(headTail('きって'), ['き', 'て']);
  assert.equal(headTail('みかん'), null);
});

function rng(seed) { return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32; }

test('copycat reduction preserves outcome (random multigraphs vs brute force)', () => {
  const r = rng(12345);
  let checked = 0, firstWins = 0;
  for (let g = 0; g < 400; g++) {
    const k = 3 + Math.floor(r() * 3); // 3..5 vertices
    const C = new Int32Array(N * N);
    let total = 0;
    for (let u = 0; u < k; u++) for (let v = 0; v < k; v++) {
      const c = r() < 0.45 ? 1 + Math.floor(r() * 3) : 0;
      if (total + c > 11) continue;
      C[u * N + v] = c; total += c;
    }
    for (let x = 0; x < k; x++) {
      const b = bruteWin(C, x);
      assert.equal(new Solver(C).win(x), b, `graph ${g} start ${x} (reduced)`);
      assert.equal(new Solver(C, { reduce: false }).win(x), b, `graph ${g} start ${x} (raw)`);
      checked++; firstWins += b;
    }
  }
  console.log(`checked ${checked} positions, ${firstWins} first-player wins`);
});

import { prune, reduce } from '../src/shiritori.js';
test('trap pruning preserves outcome (random multigraphs vs brute force)', () => {
  const r = rng(777);
  let checked = 0, changed = 0;
  for (let g = 0; g < 600; g++) {
    const k = 3 + Math.floor(r() * 4);
    const C = new Int32Array(N * N);
    let total = 0;
    for (let u = 0; u < k; u++) for (let v = 0; v < k; v++) {
      const c = r() < 0.35 ? 1 + Math.floor(r() * 2) : 0;
      if (total + c > 11) continue;
      C[u * N + v] = c; total += c;
    }
    const P = prune(reduce(C)).C;
    if (P.some((c, i) => c !== reduce(C)[i])) changed++;
    for (let x = 0; x < k; x++) {
      assert.equal(new Solver(P, { reduce: false }).win(x), bruteWin(C, x), `graph ${g} start ${x}`);
      checked++;
    }
  }
  console.log(`prune: checked ${checked} positions, pruning changed ${changed} graphs`);
});
