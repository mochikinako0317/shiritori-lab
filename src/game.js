// Real-word game state + perfect-play AI on top of the abstract solver.
import { N, Solver, buildGraph, headTail, idx, kanaOf } from './shiritori.js';

export class Game {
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
export { kanaOf, idx };
