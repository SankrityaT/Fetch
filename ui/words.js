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

/**
 * Where word i really starts. The recogniser's time is early inside running speech, by a tenth
 * of a second or so and never the same twice, so from a little before it to a good way after
 * it, the edge is where the sound dips, near where it is expected. Measured on five voices the
 * recogniser's own time is 71 ms out on average and this is 24. With no measure of the sound,
 * the usual lateness is all there is to go on.
 */
const LATE = 0.08, REACH = 0.24
function edge(ws, i, line = null) {
  const w = ws[i], prev = ws[i - 1]; if (!w) return null
  // after a pause its start is measured already (Overlays.snapToSpeech)
  if (!prev || prev.gap > 0.12) return Math.max(prev ? prev.b : 0, w.a - LEAD)
  const next = ws[i + 1], top = Math.min(w.a + REACH, next ? next.a + 0.06 : w.b), want = Math.min(w.a + LATE, top)
  if (!line || !line.db || !line.db.length) return r3(want)
  const st = line.step, lo = Math.max(0, Math.ceil((w.a - 0.03) / st)), hi = Math.min(line.db.length - 1, Math.floor(top / st)); if (hi <= lo) return r3(want)
  const db = k => (line.db[k] == null ? -90 : Math.max(-70, line.db[k])), loud = Math.max(...Array.from({ length: hi - lo + 1 }, (_, k) => db(lo + k)))
  let best = want, low = Infinity
  for (let k = lo; k <= hi; k++) { const x = k * st, dip = loud - (db(k - 1) + 2 * db(k) + db(k + 1)) / 4
    const v = ((x - want) / 0.09) ** 2 * 16 - Math.min(40, dip) * 0.7; if (v < low) { low = v; best = x } }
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
  let a = edge(ws, i, line), b = next ? edge(ws, j + 1, line) : last.b
  if (prev && next && before > last.gap && before > 0.3) { a = Math.min(a, prev.b + 0.06); b = Math.max(a + 0.04, last.gap > 0.12 ? next.a - Math.max(LEAD, last.gap) : b) }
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
const out = (w, cuts) => { const t = w.a + Math.min(LATE + 0.05, (w.b - w.a) * 0.75); return (cuts || []).some(([a, b]) => t >= a && t < b) }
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

module.exports = { list, span, add, back, out, run, slips, edge, FILLER }
