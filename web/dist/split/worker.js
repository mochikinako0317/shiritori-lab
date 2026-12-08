// しりとり完全解析 — core (ES module, runs in Node and the browser)
//
// Game: players alternately say an unused word whose first kana equals the last kana of the
// previous word. A player who cannot move loses (words ending in ん are excluded: saying one
// loses immediately, which is never better than having no move).
//
// Model: kana = vertices, words = directed edges head→tail. Words with the same (head, tail)
// are interchangeable, so a position is (current kana, edge-count matrix).
//
// Reduction (copycat argument): a pair of opposite edges u→v / v→u, or a pair of loops u→u,
// never changes the outcome — the winner of the reduced game answers any use of one edge of a
// pair with its partner. So we cancel min(c[u][v], c[v][u]) and keep loops mod 2.
// Moves only decrement counts, hence a reduced position stays reduced forever: the cancellation
// is done once, at the root, and the whole search runs on an oriented multigraph.

const N = 0x3097 - 0x3041; // hiragana block, index = codepoint - 0x3041
const SMALL = { 'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お', 'っ': 'つ', 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'ゎ': 'わ', 'ゕ': 'か', 'ゖ': 'け' };
const big = (c) => SMALL[c] || c;
const kanaOf = (i) => String.fromCharCode(0x3041 + i);
const idx = (c) => c.charCodeAt(0) - 0x3041;

/** Returns [head, tail] kana (hiragana, large form) or null if the word is unplayable. */
function headTail(reading) {
  const r = reading.replace(/ー+$/u, '');
  if (!r || r[0] === 'ー') return null;
  const head = big(r[0]);
  const tail = big(r[r.length - 1]);
  if (tail === 'ん' || head === 'ん') return null;
  return [head, tail];
}

/** Build the raw count matrix from word list [{r: reading, ...}]. */
function buildGraph(words, exclude = []) {
  const ex = new Set(exclude);
  const C = new Int32Array(N * N);
  const byEdge = new Map(); // u*N+v -> [word,...]
  for (const w of words) {
    if (ex.has(w.r)) continue;
    const ht = headTail(w.r);
    if (!ht) continue;
    const e = idx(ht[0]) * N + idx(ht[1]);
    C[e]++;
    if (!byEdge.has(e)) byEdge.set(e, []);
    byEdge.get(e).push(w);
  }
  return { C, byEdge };
}

/** Copycat cancellation. Returns a new reduced matrix. */
function reduce(C0) {
  const C = Int32Array.from(C0);
  for (let u = 0; u < N; u++) {
    C[u * N + u] &= 1;
    for (let v = u + 1; v < N; v++) {
      const m = Math.min(C[u * N + v], C[v * N + u]);
      C[u * N + v] -= m;
      C[v * N + u] -= m;
    }
  }
  return C;
}

// --- hashing -------------------------------------------------------------------------------
function mix32(x) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

/**
 * Exact solver on a (reduced or raw) count matrix.
 * opts.reduce=false disables the cancellation (used to validate the theorem).
 */
class Solver {
  constructor(C0, opts = {}) {
    this.useReduce = opts.reduce !== false;
    this.C = this.useReduce ? reduce(C0) : Int32Array.from(C0);
    if (this.useReduce && opts.prune !== false) this.C = prune(this.C).C;
    const C = this.C;
    this.deg = new Int32Array(N);
    this.adj = [];
    this.zob = new Map(); // edge -> Uint32Array pairs per count
    for (let u = 0; u < N; u++) {
      const a = [];
      for (let v = 0; v < N; v++) {
        const c = C[u * N + v];
        if (c > 0) {
          a.push(v);
          this.deg[u] += c;
          const e = u * N + v;
          const z = new Uint32Array(2 * (c + 1));
          // count 0 hashes to 0, so keys are canonical across Solver instances and a
          // transposition table can be shared (opts.tt) between different roots.
          for (let k = 1; k <= c; k++) {
            z[2 * k] = mix32(e * 4099 + k * 7 + 0x9e3779b9);
            z[2 * k + 1] = mix32(e * 6151 + k * 13 + 0x85ebca6b);
          }
          this.zob.set(e, z);
        }
      }
      this.adj.push(Int32Array.from(a));
    }
    this.h1 = 0; this.h2 = 0;
    for (const [e, z] of this.zob) { const c = C[e]; this.h1 ^= z[2 * c]; this.h2 ^= z[2 * c + 1]; }
    this.tt = opts.tt || new Map();
    this.nodes = 0;
    this.maxTT = opts.maxTT || 12_000_000;
    this.deadline = opts.deadline || Infinity; // ms timestamp; throws 'timeout'
  }

  play(u, v) {
    const e = u * N + v, z = this.zob.get(e), c = this.C[e];
    this.h1 ^= z[2 * c] ^ z[2 * c - 2];
    this.h2 ^= z[2 * c + 1] ^ z[2 * c - 1];
    this.C[e] = c - 1; this.deg[u]--;
  }
  unplay(u, v) {
    const e = u * N + v, z = this.zob.get(e), c = this.C[e];
    this.h1 ^= z[2 * c] ^ z[2 * c + 2];
    this.h2 ^= z[2 * c + 1] ^ z[2 * c + 3];
    this.C[e] = c + 1; this.deg[u]++;
  }
  key(x) { return (this.h1 ^ mix32(x + 1)) * 2097152 + ((this.h2 ^ mix32(x + 977)) & 0x1fffff); }

  /** Moves available at x (targets with count>0). */
  moves(x) {
    const out = [], a = this.adj[x], C = this.C;
    for (let i = 0; i < a.length; i++) if (C[x * N + a[i]] > 0) out.push(a[i]);
    return out;
  }

  /** true iff the player to move at x wins. */
  win(x) {
    if (this.deg[x] === 0) return false;
    const k = this.key(x);
    const t = this.tt.get(k);
    if (t !== undefined) return t;
    if ((++this.nodes & 0xfff) === 0 && Date.now() > this.deadline) throw new Error('timeout');
    const C = this.C, deg = this.deg;
    const ms = this.moves(x);
    // 1) immediate win: move into a vertex with no outgoing edge
    for (const v of ms) {
      if (deg[v] - (v === x ? 1 : 0) === 0) { this.store(k, true); return true; }
    }
    // 2) order: give the opponent as few replies as possible; skip moves that hand the
    //    opponent an immediate win (they reach a dead vertex next)
    const cand = [];
    for (const v of ms) {
      this.play(x, v);
      let losing = false;
      const av = this.adj[v];
      for (let i = 0; i < av.length; i++) {
        const w = av[i];
        if (C[v * N + w] > 0 && deg[w] - (w === v ? 1 : 0) === 0) { losing = true; break; }
      }
      this.unplay(x, v);
      if (!losing) cand.push([deg[v] - (v === x ? 1 : 0), v]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    for (const [, v] of cand) {
      this.play(x, v);
      const opp = this.win(v);
      this.unplay(x, v);
      if (!opp) { this.store(k, true); return true; }
    }
    this.store(k, false);
    return false;
  }
  store(k, val) {
    if (this.tt.size >= this.maxTT) this.tt.clear();
    this.tt.set(k, val);
  }

  /** Evaluate every move at x: [{v, wins}] where wins = mover wins after playing it. */
  analyse(x) {
    const res = [];
    for (const v of this.moves(x)) {
      this.play(x, v);
      const wins = !this.win(v);
      this.unplay(x, v);
      res.push({ v, wins });
    }
    return res;
  }
}

/** Plain memoised search over raw counts, no tricks. Only for tiny graphs (validation). */
function bruteWin(C0, x) {
  const C = Int32Array.from(C0);
  const memo = new Map();
  const rec = (x) => {
    const key = x + '|' + C.join(',');
    if (memo.has(key)) return memo.get(key);
    let r = false;
    for (let v = 0; v < N && !r; v++) {
      const e = x * N + v;
      if (C[e] > 0) { C[e]--; if (!rec(v)) r = true; C[e]++; }
    }
    memo.set(key, r);
    return r;
  };
  return rec(x);
}

/**
 * Static "trap" pruning (sound; validated against brute force in tests).
 * A vertex with no outgoing word is a sink: moving into it wins at once. A vertex with an
 * edge into a sink is "hot": moving into it loses at once, forever (the winning edge can only
 * be consumed by the winning move itself). So every edge into a hot vertex is dead and can be
 * deleted; vertices left with only dead exits become new sinks. Iterate to a fixpoint.
 * Returns { C, sinks, hot } (sinks/hot = per-level arrays of vertex indices).
 */
function prune(C0) {
  const C = Int32Array.from(C0);
  const levels = [];
  const isHot = new Uint8Array(N);
  for (;;) {
    const deg = new Int32Array(N), indeg = new Int32Array(N);
    for (let u = 0; u < N; u++) for (let v = 0; v < N; v++) { deg[u] += C[u * N + v]; indeg[v] += C[u * N + v]; }
    const sink = (v) => deg[v] === 0 && indeg[v] > 0;
    const newHot = [];
    for (let u = 0; u < N; u++) {
      if (isHot[u]) continue;
      for (let v = 0; v < N; v++) if (C[u * N + v] > 0 && sink(v)) { newHot.push(u); break; }
    }
    if (!newHot.length) break;
    const sinks = [];
    for (let v = 0; v < N; v++) if (sink(v)) sinks.push(v);
    for (const h of newHot) { isHot[h] = 1; for (let u = 0; u < N; u++) C[u * N + h] = 0; }
    levels.push({ sinks, hot: newHot });
  }
  return { C, levels };
}

// Real-word game state + perfect-play AI on top of the abstract solver.


class Game {
  constructor(words, opts = {}) {
    this.words = words;
    const g = buildGraph(words);
    this.raw = g.C;               // remaining playable words per (head, tail)
    this.byEdge = g.byEdge;       // edge -> words (sorted by frequency, most common first)
    for (const ws of this.byEdge.values()) ws.sort((a, b) => a.s - b.s);
    this.used = new Set();
    this.dict = new Map(words.map((w) => [w.r, w]));
    this.cur = opts.start ? idx(opts.start) : -1; // -1: free opening
    this.history = [];
    this.tt = new Map(); // shared across all solves of this game
    this.maxTT = opts.maxTT || 3_000_000;
  }
  /** Validate and play a reading. Returns {ok, reason}. */
  say(reading) {
    const w = this.dict.get(reading);
    if (!w) return { ok: false, reason: 'unknown' };
    if (this.used.has(reading)) return { ok: false, reason: 'used' };
    const ht = headTail(reading);
    if (!ht) return { ok: false, reason: 'n' };
    if (this.cur >= 0 && idx(ht[0]) !== this.cur) return { ok: false, reason: 'head' };
    this.used.add(reading);
    this.raw[idx(ht[0]) * N + idx(ht[1])]--;
    this.cur = idx(ht[1]);
    this.history.push(w);
    return { ok: true, word: w };
  }
  unusedOn(u, v) { return (this.byEdge.get(u * N + v) || []).filter((w) => !this.used.has(w.r)); }
  rawMoves(x) { const r = []; for (let v = 0; v < N; v++) if (this.raw[x * N + v] > 0) r.push(v); return r; }
  /** Does the player to move at x (with current remaining words) win? null on timeout. */
  value(x, deadline) {
    try { return new Solver(this.raw, { deadline, tt: this.tt, maxTT: this.maxTT }).win(x); } catch (e) { if (e.message === 'timeout') return null; throw e; }
  }
  /** Evaluate each raw move from the current vertex: [{v, wins|null}]. */
  evaluate(ms = 3000) {
    const deadline = Date.now() + ms;
    const starts = this.cur >= 0 ? [this.cur] : [...Array(N).keys()];
    const out = [];
    for (const x of starts) for (const v of this.rawMoves(x)) {
      this.raw[x * N + v]--;
      const opp = this.value(v, deadline);
      this.raw[x * N + v]++;
      out.push({ u: x, v, wins: opp === null ? null : !opp, oppReplies: this.rawMoves(v).length });
    }
    return out;
  }
  /** Choose the AI's word. verdict: 'win' (forced win found) | 'lose' | 'unknown'. */
  aiChoose(ms = 3000, rand = Math.random) {
    const ev = this.evaluate(ms);
    if (!ev.length) return null;
    const pickWord = (m) => {
      const ws = this.unusedOn(m.u, m.v);
      return ws[Math.floor(rand() * Math.min(ws.length, 3))];
    };
    const wins = ev.filter((m) => m.wins === true);
    if (wins.length) {
      // shortest kill first: prefer leaving the opponent the fewest replies
      wins.sort((a, b) => a.oppReplies - b.oppReplies);
      return { word: pickWord(wins[0]), verdict: 'win' };
    }
    const unk = ev.filter((m) => m.wins === null);
    if (unk.length) { // could not read it out: pressure — leave the opponent the fewest replies
      unk.sort((a, b) => a.oppReplies - b.oppReplies);
      return { word: pickWord(unk[0]), verdict: 'unknown' };
    }
    // Lost with perfect play: pick the move that leaves the opponent the fewest winning
    // replies relative to all replies (the hardest position for a human to find the way).
    const deadline = Date.now() + ms;
    let best = null;
    const cands = [...ev].sort((a, b) => a.oppReplies - b.oppReplies);
    for (const m of cands) {
      if (Date.now() > deadline) break;
      this.raw[m.u * N + m.v]--;
      let good = 0, total = 0;
      for (const w of this.rawMoves(m.v)) {
        this.raw[m.v * N + w]--;
        const r = this.value(w, deadline);
        this.raw[m.v * N + w]++;
        total++; if (r === false) good++;
      }
      this.raw[m.u * N + m.v]++;
      const score = total ? good / total : 0;
      if (!best || score < best.score || (score === best.score && total < best.total)) best = { m, score, total };
    }
    const pool = [best ? best.m : cands[0]];
    return { word: pickWord(pool[0]), verdict: 'lose' };
  }
}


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
