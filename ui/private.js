// Finding what should not be on screen, over a whole recording: email addresses, phone
// numbers, cards, keys and passwords by their shape (ui/guidelines.js holds the shapes, so a
// "never show" rule and this look for the same things), and any words the person adds, since a
// name has no shape of its own. This half is pure: what was read off each frame in, marks out.

const { KINDS } = require('./guidelines')
const norm = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}@]+/gu, '')
const clamp = n => Math.max(0, Math.min(1, n)), r4 = n => Math.round(n * 1e4) / 1e4, r2 = n => Math.round(n * 100) / 100

/** What is private in one line of text: [{ kind, what, secret, at, len }]. */
function inText(text, words = []) {
  const s = String(text || ''), got = []
  for (const k of KINDS) { let from = 0
    for (let n = 0; n < 6; n++) { const m = k.find(s.slice(from)); if (!m || !m.len) break
      got.push({ kind: k.kind, what: k.what, secret: !!k.secret, at: from + m.at, len: m.len }); from += m.at + m.len } }
  for (const w of words) { const t = String(w || '').trim(); if (t.length < 2) continue
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*')}(?![\\p{L}\\p{N}])`, 'giu')
    for (const m of s.matchAll(re)) got.push({ kind: 'word', what: 'a word you named', secret: false, at: m.index, len: m[0].length }) }
  return got
}

/** Where in a line's box those letters are. Letters differ in width, so it is given room. */
function boxOf(line, text, at, len) {
  const n = Math.max(1, text.length), whole = len / n > 0.6, char = line.w / n, room = Math.max(char * 1.5, line.w * 0.05)
  const x0 = whole ? line.x : line.x + char * at - room, x1 = whole ? line.x + line.w : line.x + char * (at + len) + room, py = line.h * 0.18, px = line.h * 0.2
  const x = clamp(Math.max(line.x, x0) - px), y = clamp(line.y - py)
  return { x, y, w: Math.min(1, Math.min(line.x + line.w, x1) + px) - x, h: Math.min(1, line.y + line.h + py) - y }
}

const join = (a, b) => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y } }
const near = (a, b) => Math.abs(a.y - b.y) < Math.max(a.h, b.h) * 0.6 && Math.abs(a.x - b.x) < Math.max(0.02, Math.min(a.w, b.w) * 0.5)

/**
 * `frames` are [{ at, from, to, texts: [{ text, box }] }], in order: the picture was read at
 * `at` and speaks for everything from `from` to `to`. The same thing in the same place is one
 * mark for as long as it stays. One that moved between two readings is under a box covering
 * both places while it does, so nothing shows on the way.
 */
function marks(frames, { words = [] } = {}) {
  const live = [], done = []
  for (const f of frames || []) {
    const seen = []
    for (const t of f.texts || []) for (const p of inText(t.text, words)) seen.push({ ...p, value: norm(t.text.slice(p.at, p.at + p.len)), box: boxOf(t.box, String(t.text), p.at, p.len) })
    const next = []
    const stay = (s, m) => { m.taken = s.taken = true; m.end = f.to; m.box = join(m.box, s.box); m.value = s.value; next.push(m) }
    const free = (list, ok) => list.find(m => !m.taken && ok(m)), begin = s => { const m = { value: s.value, kind: s.kind, what: s.what, secret: s.secret, start: f.from, end: f.to, box: s.box }; s.taken = true; next.push(m); return m }
    for (const s of seen) { const m = free(live, o => o.value === s.value && near(o.box, s.box)); if (m) stay(s, m) }
    // the same words in another place: it moved, and the way between is covered too
    for (const s of seen) { if (s.taken) continue; const o = free(live, o => o.value === s.value); if (!o) continue
      o.taken = true; done.push(o); const m = begin(s), way = join(o.box, s.box); if (way.w * way.h < 0.35) done.push({ ...m, box: way, start: Math.max(o.last, f.from), end: Math.min(f.at, f.from + 1.3), way: true }) }
    // read a letter differently this time, in the same place
    for (const s of seen) { if (s.taken) continue; const m = free(live, o => o.kind === s.kind && near(o.box, s.box)); if (m) stay(s, m); else begin(s) }
    for (const m of live) if (!m.taken) done.push(m)
    live.length = 0; for (const m of next) { m.taken = false; m.last = f.at; live.push(m) }
  }
  done.push(...live)
  return done.map(m => ({ kind: 'redact', start: r2(m.start), end: r2(m.end), x: r4(m.box.x), y: r4(m.box.y), w: r4(m.box.w), h: r4(m.box.h), what: m.what, way: !!m.way })).filter(m => m.end - m.start > 0.02).sort((a, b) => a.start - b.start)
}

/** The ones not already under a redaction the edit has. */
const fresh = (found, have) => found.filter(m => !(have || []).some(h => h.kind === 'redact' && h.start <= m.start + 0.05 && h.end >= m.end - 0.05 && h.x <= m.x + 0.005 && h.y <= m.y + 0.005 && h.x + h.w >= m.x + m.w - 0.005 && h.y + h.h >= m.y + m.h - 0.005))

/** "2 email addresses and a key" for the person. */
function said(found) {
  const n = new Map(); for (const m of found) if (!m.way) n.set(m.what, (n.get(m.what) || 0) + 1)
  const many = { 'an email address': 'email addresses', 'a phone number': 'phone numbers', 'a card number': 'card numbers', 'a key, token or password': 'keys or passwords', 'a word you named': 'words you named' }
  const list = [...n].map(([k, c]) => (c === 1 ? k : `${c} ${many[k]}`)); return list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`
}

module.exports = { inText, boxOf, marks, fresh, said }
