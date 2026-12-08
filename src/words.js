// Deterministic frequency ordering: JMdict score band, ties broken by a hash of the reading
// (so "top N" is not biased toward あ-words).
export function hashStr(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; }
export function ordered(words) {
  return [...words].sort((a, b) => a.s - b.s || hashStr(a.r) - hashStr(b.r));
}
