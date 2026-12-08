// Web Worker: holds the authoritative game and does all solving off the UI thread.
// (src/shiritori.js and src/game.js are concatenated above this file by tools/build_web.js)
let game = null, WORDS = null;
const verdictFor = (ev) => (ev.some((m) => m.wins === true) ? 'win' : ev.some((m) => m.wins === null) ? 'unknown' : 'lose');
function userView() {
  const ev = game.evaluate(2500);
  const hint = ev.filter((m) => m.wins === true).map((m) => ({ tail: kanaOf(m.v), word: game.unusedOn(m.u, m.v)[0] }));
  return { verdict: ev.length ? verdictFor(ev) : 'lose', canMove: ev.length > 0, hint, cur: kanaOf(game.cur) };
}
onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') {
    WORDS = WORDS || m.words;
    game = new Game(WORDS, { start: 'り' });
    postMessage({ type: 'state', user: userView() });
  } else if (m.type === 'say') {
    const r = game.say(m.reading);
    if (!r.ok) { postMessage({ type: 'reject', reason: r.reason, cur: kanaOf(game.cur) }); return; }
    postMessage({ type: 'accepted', word: r.word });
    const ai = game.aiChoose(3000);
    if (!ai) { postMessage({ type: 'end', winner: 'user' }); return; }
    game.say(ai.word.r);
    const user = userView();
    postMessage({ type: 'ai', word: ai.word, aiVerdict: ai.verdict, user });
    if (!user.canMove) postMessage({ type: 'end', winner: 'ai' });
  }
};
