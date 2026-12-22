// Editing a recording by its words. A take keeps when each word was said and where anybody was
// speaking at all (.words.json), so taking words out is working out which seconds they are:
// where to leave, where to come back in, and how much of the silence around them to keep.
// No page and no files in here, so the editor and its tests use the same rules.

const LEAD = 0.05          // a word starts a breath before the recogniser says it does
const FILLER = /^(u+m+|u+h+|e+r+m*|a+h+|h+m+|m+h*m+|uh-?huh)$/i
const bare = w => String(w || '').toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
const r3 = n => Math.round(n * 1000) / 1000

/** The words in order, each with where it ends: at the next word, or where the speaking stops. */
function list(doc) {
  const words = ((doc && doc.words) || []).filter(x => x && isFinite(+x.t) && String(x.w || '').trim()).map(x => ({ w: String(x.w).trim(), a: +x.t })).sort((x, y) => x.a - y.a)
  const speech = ((doc && doc.speech) || []).filter(r => Array.isArray(r) && r[1] > r[0]), dur = +(doc && doc.dur) || Infinity
  return words.map((x, i) => {
    const next = i + 1 < words.length ? words[i + 1].a : dur, run = speech.find(([a, b]) => x.a + 0.08 >= a && x.a < b)
    // with no measure of the speaking, a last word is given as long as its letters take
    const b = Math.min(next, run ? Math.max(run[1], x.a + 0.08) : x.a + 0.25 + x.w.length * 0.06)
    return { w: x.w, a: r3(x.a), b: r3(Math.max(x.a + 0.02, b)), gap: r3(Math.max(0, next - b)) } })
}

/** The quietest instant close to `t`, so a join falls between two sounds and not inside one. */
function quietest(t, line, from, to) {
  if (!line || !line.db || !line.db.length) return t
  const at = i => (line.db[i] == null ? -90 : line.db[i]), lo = Math.max(0, Math.ceil(from / line.step)), hi = Math.min(line.db.length - 1, Math.floor(to / line.step))
  let best = t, low = Infinity
  for (let i = lo; i <= hi; i++) { const v = (at(i - 1) + 2 * at(i) + at(i + 1)) / 4 + Math.abs(i * line.step - t) * 60; if (v < low) { low = v; best = i * line.step } }
  return r3(best)
}

/**
 * The seconds that go when words i to j go. The pause in front of them is left and the one
 * after goes with them, unless that would leave the longer of the two: a sentence that lost
 * its middle should not also gain a silence there.
 */
function span(ws, i, j, line = null) {
  if (i > j) [i, j] = [j, i]
  const first = ws[i], last = ws[j], prev = ws[i - 1], next = ws[j + 1], before = prev ? prev.gap : first.a
  let a = quietest(first.a - LEAD, line, Math.max(prev ? prev.a + 0.06 : 0, first.a - 0.09), first.a + 0.01)
  if (prev && before > 0.12) a = Math.max(prev.b, first.a - LEAD)
  let b = next ? (last.gap > 0.12 ? next.a - LEAD : quietest(next.a - LEAD / 2, line, Math.max(last.a + 0.06, next.a - 0.09), next.a + 0.01)) : last.b
  if (prev && next && before > last.gap && before > 0.3) { a = Math.min(a, prev.b + 0.06); b = Math.max(a + 0.04, next.a - Math.max(LEAD, last.gap)) }
  return [r3(Math.max(0, a)), r3(Math.max(a + 0.02, b))]
}

/** Cuts with one more taken out, in order and never overlapping. */
function add(cuts, [a, b]) {
  const out = []
  for (const c of [...(cuts || []), [a, b]].filter(c => c[1] > c[0]).sort((x, y) => x[0] - y[0])) { const last = out[out.length - 1]
    // a sliver left between two cuts is a click and not a moment
    if (last && c[0] - last[1] < 0.06) last[1] = Math.max(last[1], c[1]); else out.push([...c]) }
  return out
}
/** Cuts with these seconds put back. */
function back(cuts, [a, b]) {
  const out = []; for (const [x, y] of cuts || []) { if (y <= a || x >= b) { out.push([x, y]); continue } if (a - x > 0.06) out.push([x, a]); if (y - b > 0.06) out.push([b, y]) }
  return out
}
/** Whether a word is out: judged a little way into it, since a join sits right at its edge. */
const out = (w, cuts) => { const t = w.a + Math.min(0.06, (w.b - w.a) / 2); return (cuts || []).some(([a, b]) => t >= a && t < b) }
/** The words on either side of one that went out with it. */
function run(ws, i, cuts) { let a = i, b = i; while (a > 0 && out(ws[a - 1], cuts)) a--; while (b < ws.length - 1 && out(ws[b + 1], cuts)) b++; return [a, b] }

/** The ums, and a word said twice while looking for the next one, as [first, last]. */
function slips(ws, cuts = []) {
  const got = []
  ws.forEach((x, i) => { if (out(x, cuts)) return; const w = bare(x.w), next = ws[i + 1]
    if (FILLER.test(w)) return got.push([i, i])
    // "the the", "I I": the first goes. "had had" and "very very" are meant
    if (next && w && w === bare(next.w) && next.a - x.a < 0.9 && !/[.!?,]$/.test(x.w) && /^(the|a|an|i|to|of|and|in|it|is|we|you|so|this|my|for|on|with|if|but)$/.test(w)) got.push([i, i]) })
  return got
}

module.exports = { list, span, add, back, out, run, slips, quietest, FILLER }
