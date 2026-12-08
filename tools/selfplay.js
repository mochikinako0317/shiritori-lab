// Consistency check: the side the solver declares winning must never lose.
import fs from 'node:fs';
import { Game } from '../src/game.js';
import { ordered } from '../src/words.js';
const n = Number(process.argv[2] || 21681), games = Number(process.argv[3] || 20), oppKind = process.argv[4] || 'random';
const words = ordered(JSON.parse(fs.readFileSync('data/words.json', 'utf8'))).slice(0, n).filter((w) => w.r !== 'しりとり');
let seed = 42; const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
let violations = 0, aiWins = 0, maxMs = 0, totalMoves = 0, unknown = 0;
for (let gi = 0; gi < games; gi++) {
  const g = new Game(words, { start: 'り' });
  let turn = 0, claimed = null; // AI moves first (it is the side replying to しりとり)
  for (;;) {
    const mover = turn % 2 === 0 ? 'ai' : 'opp';
    let choice;
    const t0 = Date.now();
    if (mover === 'ai' || oppKind === 'ai') choice = g.aiChoose(5000, rand);
    else {
      const ms = g.rawMoves(g.cur);
      if (ms.length) { const v = ms[Math.floor(rand() * ms.length)]; const ws = g.unusedOn(g.cur, v); choice = { word: ws[Math.floor(rand() * ws.length)] }; }
    }
    const dt = Date.now() - t0; if (mover === 'ai') maxMs = Math.max(maxMs, dt);
    if (!choice) { // mover cannot move: loses
      if (mover === 'ai') { if (claimed === 'win') violations++; } else aiWins++;
      break;
    }
    if (mover === 'ai') { if (choice.verdict === 'unknown') unknown++; if (claimed === 'win' && choice.verdict !== 'win') violations++; claimed = choice.verdict === 'unknown' ? claimed : choice.verdict; }
    const r = g.say(choice.word.r); if (!r.ok) throw new Error('illegal ' + choice.word.r + ' ' + r.reason);
    turn++; totalMoves++;
  }
  console.log(`game ${gi}: ${g.history.length} words, last: ${g.history.slice(-4).map((w) => w.w).join('→')}`);
}
console.log({ games, oppKind, aiWins, violations, unknown, maxAiMoveMs: maxMs, avgLen: totalMoves / games });
