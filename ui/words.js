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

// ── heard back (processor.hearJoins) ─────────────────────────────────────────
/** What to listen to for a cut of words i to j: a few words each side of it, up to any other cut. */
function join(ws, i, j, line = null, cuts = [], side = 5) {
  let a = i, b = j; while (a > 0 && i - a < side && !out(ws[a - 1], cuts)) a--; while (b < ws.length - 1 && b - j < side && !out(ws[b + 1], cuts)) b++
  const cut = span(ws, i, j, line)
  return { cut, from: r3(Math.max(0, (edge(ws, a, line) || 0) - 0.03)), to: r3(b + 1 < ws.length ? edge(ws, b + 1, line) : ws[b].b + 0.2), words: ws.filter((_, k) => k >= a && k <= b && (k < i || k > j)).map(w => w.w), ends: [i - a > 2 ? 1 : 0, b - j > 2 ? 1 : 0], at: i - a }
}
const STEPS = [-0.09, -0.06, -0.03, 0, 0.03, 0.06]
/** The same cut with either side moved a little, the likeliest first. */
const tries = ([a, b]) => STEPS.flatMap(x => STEPS.map(y => ({ cut: [r3(Math.max(0, a + x)), r3(b + y)], off: Math.abs(x) + Math.abs(y) }))).filter(t => t.cut[1] - t.cut[0] > 0.03).sort((p, q) => p.off - q.off)
const spoken = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, ' ').split(/\s+/).filter(Boolean)
/** How many words differ from what was meant, wherever in what was said it is: the ends of a
 *  snippet are cut mid word, and that says nothing about the join in the middle of it. */
function apart(said, want) { let row = said.map(() => 0); row.unshift(0); want.forEach((w, i) => { const next = [i + 1]; for (let j = 1; j <= said.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (w === said[j - 1] ? 0 : 1)); row = next }); return Math.min(...row) }
/** Of the ways a join was made, the one that says what it should: the middle of those that all do. */
function heard(list, words, cut, ends = [0, 0], at = words.length >> 1) {
  if (!list.length) return { cut, heard: false }
  const want = spoken(words.slice(ends[0], words.length - ends[1]).join(' ')), all = list.map(t => ({ ...t, miss: apart(spoken(t.said), want) })), least = Math.min(...all.map(t => t.miss)), good = all.filter(t => t.miss === least)
  // one that only just works is next to ones that do not, so the best is the one with the most company
  const near = t => good.filter(o => Math.abs(o.cut[0] - t.cut[0]) < 0.035 && Math.abs(o.cut[1] - t.cut[1]) < 0.035).length
  const best = good.map(t => ({ t, v: near(t) - t.off * 12 })).sort((p, q) => q.v - p.v)[0].t
  // told apart from a word further off that the recogniser simply misread
  return { cut: best.cut, heard: true, clean: apart(spoken(best.said), spoken(words.slice(Math.max(0, at - 2), at + 2).join(' '))) === 0, said: best.said }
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
/** Whether a word is out: whether most of it is, going by when it is really said. */
const out = (w, cuts) => { const a = w.a + LATE, b = Math.max(a + 0.05, w.gap > 0.12 ? w.b : w.b + LATE); let gone = 0; for (const [x, y] of cuts || []) gone += Math.max(0, Math.min(b, y) - Math.max(a, x)); return gone > (b - a) / 2 }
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

module.exports = { list, span, add, back, out, run, slips, edge, join, tries, heard, FILLER }
