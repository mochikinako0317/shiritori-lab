// Perfect user (winning side, replies to しりとり) vs the AI: game length and AI think time.
import fs from 'node:fs';
import { Game } from '../src/game.js';
import { ordered } from '../src/words.js';
const games = Number(process.argv[2] || 3);
const words = ordered(JSON.parse(fs.readFileSync('data/words.json', 'utf8'))).filter((w) => w.r !== 'しりとり');
let seed = 7; const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
for (let gi = 0; gi < games; gi++) {
  const g = new Game(words, { start: 'り' });
  let maxAi = 0, maxUser = 0, winOpts = [];
  for (;;) {
    let t = Date.now();
    const ev = g.evaluate(2500);
    maxUser = Math.max(maxUser, Date.now() - t);
    const win = ev.filter((m) => m.wins === true);
    if (!ev.length) { console.log('user stuck (BUG if happens)'); break; }
    if (!win.length) { console.log('user lost the win?! (BUG)', ev.some((m) => m.wins === null) ? 'timeout' : ''); break; }
    winOpts.push(`${win.length}/${ev.length}`);
    const m = win[Math.floor(rand() * win.length)];
    g.say(g.unusedOn(m.u, m.v)[0].r);
    t = Date.now();
    const ai = g.aiChoose(3000, rand);
    maxAi = Math.max(maxAi, Date.now() - t);
    if (!ai) break;
    g.say(ai.word.r);
  }
  console.log(`game ${gi}: ${g.history.length} words, maxAi ${maxAi}ms, maxUserEval ${maxUser}ms, user winning-options per turn: ${winOpts.slice(0, 12).join(' ')} …`);
  console.log('   ' + g.history.map((w) => w.w).join('→').slice(0, 400));
}
