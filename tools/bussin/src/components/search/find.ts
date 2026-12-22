// Finds things among thousands while you type. Needs no other package, and runs on a server too.
import type { Filter, Thing } from "./types"

export type Mark = [from: number, to: number]
export type Hit = { thing: Thing; score: number; /** What matched in its name and in its note. */ name: Mark[]; note: Mark[]; /** The line of its text that matched, if its name and note don't say why it is here. */ line?: { says: string; marks: Mark[] }; /** It is here although a word was spelled another way. */ loose?: boolean }
export type Bunch = { kind: string; hits: Hit[]; total: number }
export type Found = { bunches: Bunch[]; total: number; /** How many there would be, for every filter. */ counts: Record<string, number>; needles: Needle[] }
/** A word that was typed, or the words it was probably meant to be. */
export type Needle = { typed: string; meant?: string[] }

const SAME: Record<string, string> = { ß: "ss", ø: "o", æ: "ae", œ: "oe", ł: "l", đ: "d", ð: "d", þ: "th", ı: "i", "’": "'", "‘": "'", "×": "x" }
/** Small letters without their accents, and for each of them where it stood. */
export function fold(s: string): { low: string; at: number[] | null } {
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7f]*$/.test(s)) return { low: s.toLowerCase(), at: null }
  let low = ""
  const at: number[] = []
  let i = 0
  for (const c of s) { const plain = (SAME[c.toLowerCase()] ?? c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()) || ""; for (let k = 0; k < plain.length; k++) at.push(i); low += plain; i += c.length }
  at.push(s.length)
  return { low, at }
}
const WORD = /[\p{L}\p{N}]+/gu
const letter = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c)
/** The words of what was typed. What is only punctuation says nothing. */
export const wordsOf = (q: string) => fold(q).low.match(/[\p{L}\p{N}]+(?:[.\-'][\p{L}\p{N}]+)*/gu) ?? []

/** Letters to add, drop, change or swap to get from one word to the other. Gives up past `most`. */
export function slips(a: string, b: string, most: number) {
  if (Math.abs(a.length - b.length) > most) return most + 1
  let two: number[] = [], one = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const now = [i]
    let least = i
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(one[j] + 1, now[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, two[j - 2] + 1)
      now.push(v); if (v < least) least = v
    }
    if (least > most) return most + 1
    two = one; one = now
  }
  return one[b.length]
}
/** How many letters may be wrong. In a short word any slip makes another word. */
const may = (n: number) => (n < 4 ? 0 : n < 7 ? 1 : 2)
/** Which letters a word has, as bits, so most words are passed over without a look at them. */
const bits = (w: string) => { let b = 0; for (let i = 0; i < w.length; i++) b |= 1 << (w.charCodeAt(i) % 31); return b }
const ones = (n: number) => { let c = 0; for (; n; c++) n &= n - 1; return c }

type Seen = { name: string; words: string; note: string; text: string }
const WEIGHTS: [keyof Seen, number][] = [["name", 10], ["words", 6], ["note", 3], ["text", 2]]

/** How well a word fits into a text: whole word, start of one, or somewhere inside. */
function fit(text: string, q: string) {
  let best = 0
  for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + 1)) {
    if (!i || !letter(text[i - 1])) { if (!letter(text[i + q.length])) return i ? 0.95 : 1; best = Math.max(best, i ? 0.8 : 0.86) }
    else if (q.length > 1) best = Math.max(best, 0.4)
    if (best >= 0.8 && i > 60) break
  }
  return best
}

export type Index = ReturnType<typeof createIndex>
/** Reads all of it once, at the first question or bit by bit before it. After that every letter you type is answered from memory. */
export function createIndex(things: Thing[], filters: Filter[] = []) {
  const seen: Seen[] = [], members = filters.map(() => new Uint8Array(things.length)), facets = [...new Set(filters.map((f) => f.facet))]
  const read = () => {
    const i = seen.length, t = things[i]
    seen.push({ name: fold(t.name).low, words: t.words ? fold(t.words).low : "", note: t.note ? fold(t.note).low : "", text: t.text ? fold(t.text).low : "" })
    for (let f = 0; f < filters.length; f++) if (filters[f].is(t)) members[f][i] = 1
  }
  const readAll = () => { while (seen.length < things.length) read() }
  let lexicon: { word: string; bits: number; in: number[] }[] | null = null, learnt = 0
  const words = new Map<string, number[]>()
  const learn = () => { const i = learnt++, s = seen[i]; for (const w of new Set(`${s.name} ${s.words} ${s.note}`.match(WORD) ?? [])) { if (w.length < 3) continue; const l = words.get(w); if (l) l.push(i); else words.set(w, [i]) } }
  /** Every word there is, made the first time one is spelled in a way nothing has. */
  const all = () => {
    if (lexicon) return lexicon
    readAll()
    while (learnt < things.length) learn()
    return (lexicon = [...words].map(([word, at]) => ({ word, bits: bits(word), in: at })))
  }
  /** The words it was probably meant to be, nearest first. */
  const meant = (q: string, most = may(q.length)) => {
    if (!most) return []
    const b = bits(q), out: { word: string; far: number; in: number[] }[] = []
    for (const l of all()) {
      if (l.word.length < q.length - most || ones(b & ~l.bits) > most) continue
      // Against the start of the word too, so a slip is forgiven before the word is finished.
      const far = Math.min(slips(q, l.word, most), l.word.length > q.length ? slips(q, l.word.slice(0, q.length), most) + 0.3 : 99, l.word.length > q.length + 1 ? slips(q, l.word.slice(0, q.length + 1), most) + 0.3 : 99)
      if (far <= most + 0.3) out.push({ word: l.word, far, in: l.in })
    }
    const least = Math.min(...out.map((o) => o.far))
    return out.filter((o) => o.far < least + 1).sort((x, y) => x.far - y.far).slice(0, 40)
  }

  const passes = (picked: number[]) => {
    // Within a facet they add up, between facets they cut.
    const groups = facets.map((f) => picked.filter((p) => filters[p].facet === f).map((p) => members[p]))
    return (i: number) => { let miss = -1; for (let g = 0; g < groups.length; g++) { const ms = groups[g]; if (ms.length && !ms.some((m) => m[i])) { if (miss >= 0) return -2; miss = g } } return miss }
  }

  function find(query: string, { filters: on = [], most = () => 5, need = true }: { filters?: string[]; /** How many of a kind you want back. */ most?: (kind: string) => number; /** All words have to fit. */ need?: boolean } = {}): Found {
    readAll()
    const words = [...new Set(wordsOf(query))], whole = fold(query.trim()).low, picked = on.map((id) => filters.findIndex((f) => f.id === id)).filter((i) => i >= 0), miss = passes(picked)
    let scores: Float32Array | null = null, tally: Uint8Array | null = null, loose: Uint8Array | null = null
    const needles: Needle[] = []
    if (words.length) {
      scores = new Float32Array(things.length); tally = new Uint8Array(things.length); loose = new Uint8Array(things.length)
      for (const q of words) {
        let any = false
        for (let i = 0; i < things.length; i++) {
          const s = seen[i]
          let best = 0
          for (const [k, w] of WEIGHTS) { if (best >= w) break; if (!s[k]) continue; const f = fit(s[k], q) * w; if (f > best) best = f }
          if (best) { scores[i] += best; tally[i]++; any = true }
        }
        if (any) { needles.push({ typed: q }); continue }
        const near = meant(q)
        needles.push({ typed: q, meant: near.map((n) => n.word) })
        const had = new Set<number>()
        for (const n of near) for (const i of n.in) if (!had.has(i)) { had.add(i); scores[i] += (seen[i].name.includes(n.word) ? 5 : 2.4) - n.far; tally[i]++; loose[i] = 1 }
      }
    }
    const counts: Record<string, number> = {}, tallied = new Uint32Array(filters.length), by = new Map<string, { at: number[]; got: number[]; total: number }>()
    let total = 0
    const least = need ? words.length : Math.max(1, tally ? tally.reduce((a, b) => Math.max(a, b), 0) : 0)
    for (let i = 0; i < things.length; i++) {
      if (tally && tally[i] < least) continue
      const m = miss(i)
      // A filter counts what it would leave you with, together with the ones of other facets.
      if (m !== -2) for (let f = 0; f < filters.length; f++) if (members[f][i] && (m === -1 || facets[m] === filters[f].facet)) tallied[f]++
      if (m !== -1) continue
      total++
      const t = things[i], score = scores ? scores[i] / words.length + (words.length > 1 && seen[i].name.includes(whole) ? 4 : 0) + (seen[i].name === whole ? 5 : 0) + (t.weight ?? 0) * 1.6 - Math.min(1, t.name.length / 60) : (t.weight ?? 0)
      let g = by.get(t.kind)
      if (!g) by.set(t.kind, (g = { at: [], got: [], total: 0 }))
      g.total++
      // Only as many as are wanted are kept in order, so a single letter that fits everything costs no more.
      const want = most(t.kind)
      if (g.at.length < want || score > g.got[g.got.length - 1]) {
        let k = g.got.length
        while (k > 0 && g.got[k - 1] < score) k--
        g.got.splice(k, 0, score); g.at.splice(k, 0, i)
        if (g.at.length > want) { g.at.pop(); g.got.pop() }
      }
    }
    filters.forEach((f, i) => { counts[f.id] = tallied[i] })
    const bunches = [...by].map(([kind, g]) => ({ kind, total: g.total, hits: g.at.map((i, k) => hitOf(things[i], g.got[k], needles, !!loose?.[i])) }))
    if (words.length) bunches.sort((a, b) => b.hits[0].score - a.hits[0].score)
    return { bunches, total, counts, needles }
  }

  return {
    things, filters, find,
    /** Reads on for so many milliseconds. True once there is nothing left to read. */
    warm(ms: number) {
      const until = performance.now() + ms
      while (performance.now() < until) { if (seen.length < things.length) read(); else if (learnt < things.length) learn(); else { all(); return true } }
      return false
    },
    get: (() => { let by: Map<string, Thing> | null = null; return (id: string) => (by ??= new Map(things.map((t) => [t.id, t]))).get(id) })(),
    /** When nothing fits: what comes nearest. First with most of the words, then with more letters wrong. */
    near(query: string, filters: string[] = [], n = 3): Hit[] {
      const words = wordsOf(query)
      if (!words.length) return []
      const some = words.length > 1 ? find(query, { filters, need: false, most: () => n }).bunches.flatMap((b) => b.hits) : []
      if (some.length) return some.sort((a, b) => b.score - a.score).slice(0, n)
      const q = words.reduce((a, b) => (b.length > a.length ? b : a)), pairs = (w: string) => new Set(Array.from({ length: w.length - 1 }, (_, i) => w.slice(i, i + 2))), mine = pairs(q), out: { word: string; like: number; in: number[] }[] = []
      if (q.length < 3) return []
      for (const l of all()) { const theirs = pairs(l.word); let both = 0; for (const p of mine) if (theirs.has(p)) both++; const like = (2 * both) / (mine.size + theirs.size) + (l.word[0] === q[0] ? 0.1 : 0); if (like > 0.42) out.push({ word: l.word, like, in: l.in }) }
      const hits: Hit[] = [], ok = passes(filters.map((id) => this.filters.findIndex((f) => f.id === id)).filter((i) => i >= 0))
      for (const o of out.sort((a, b) => b.like - a.like)) for (const i of o.in) { if (hits.length >= n) return hits; if (ok(i) === -1 && !hits.some((h) => h.thing === things[i] || h.thing.name === things[i].name)) hits.push(hitOf(things[i], 0, [{ typed: q, meant: [o.word] }], true)) }
      return hits
    },
  }
}

/** Where the words stand in a text, joined where they touch. */
export function marksOf(text: string, needles: Needle[]): Mark[] {
  if (!text || !needles.length) return []
  const { low, at } = fold(text), out: Mark[] = [], put = (a: number, b: number) => out.push(at ? [at[a], at[b - 1] === undefined ? text.length : (at[b] > at[b - 1] ? at[b] : at[b - 1] + 1)] : [a, b])
  for (const n of needles) {
    for (const w of n.meant ?? [n.typed]) {
      const inner: number[] = []
      let front = false
      for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) if (!i || !letter(low[i - 1])) { front = true; put(i, i + w.length) } else inner.push(i)
      // Inside other words only when no word starts with it, or every second word would be lit.
      if (!front && w.length > 1) for (const i of inner) put(i, i + w.length)
    }
  }
  out.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  return out.reduce<Mark[]>((all, m) => { const l = all.at(-1); if (l && m[0] <= l[1]) l[1] = Math.max(l[1], m[1]); else all.push([...m]); return all }, [])
}

const LONG = 84
export function hitOf(thing: Thing, score: number, needles: Needle[], loose = false): Hit {
  const name = marksOf(thing.name, needles), rest = needles.filter((n) => !marksOf(thing.name, [n]).length), note = thing.note ? marksOf(thing.note, rest) : [], hit: Hit = { thing, score, name, note, loose }
  if (!needles.length || !thing.text) return hit
  // What its name and note already show needs no proof.
  const shown = `${fold(thing.name).low}\n${fold(thing.note ?? "").low}`, left = needles.filter((n) => !(n.meant ?? [n.typed]).some((w) => shown.includes(w)))
  if (!left.length) return hit
  const marks = marksOf(thing.text, left)
  if (!marks.length) return hit
  hit.line = cut(thing.text, marks)
  return hit
}
/** The line around the first match, short enough to stand in one row, with the match near its start. */
function cut(text: string, marks: Mark[]) {
  const [a, b] = marks[0], start = Math.max(text.lastIndexOf("\n", a - 1) + 1, ...[". ", "? ", "! "].map((s) => { const i = text.lastIndexOf(s, a - 1); return i < 0 ? 0 : i + 2 })), ends = text.indexOf("\n", b), end = ends < 0 ? text.length : ends
  let from = start
  if (a - start > 34) { from = text.lastIndexOf(" ", a - 22) + 1; if (from <= start) from = a }
  let to = Math.min(end, from + Math.max(LONG, b - from))
  if (to < end) { const word = text.lastIndexOf(" ", to); if (word >= b) to = word }
  const before = from > start ? "…" : "", says = `${before}${text.slice(from, to).trimEnd()}${to < end ? "…" : ""}`, by = before.length - from
  return { says, marks: marks.filter((m) => m[0] >= from && m[1] <= to).map((m): Mark => [m[0] + by, m[1] + by]) }
}

/** The same, but not even begun until it is asked, or warmed while nothing else is going on. */
export function lazyIndex(things: Thing[], filters?: Filter[]): Pick<Index, "find" | "near" | "get" | "warm"> {
  let made: Index | undefined
  const it = () => (made ??= createIndex(things, filters))
  return { find: (...a) => it().find(...a), near: (...a) => it().near(...a), get: (id) => it().get(id), warm: (ms) => it().warm(ms) }
}
