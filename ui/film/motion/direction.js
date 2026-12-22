// Why no two products get the same film.
//
// Before a scene is written a launch film has a direction: what this product is like, what
// in it says so, and what follows from that for the story, the cutting, the camera, the
// type, the colour, the places, the turns and the sound. It is the product's, so another
// product's film starts somewhere else. It is kept with the film, so the same look can be
// carried to the next one, or left behind on purpose.
//
// And because anybody can say "different" and then do the usual thing, the finished scenes
// are measured. Every film has a likeness on eleven counts, and it is held against the
// person's other films and against Fetch's own habits.
//
// Pure: no Electron, no filesystem, no DOM.

const SAID = ['name', 'idea', 'structure', 'pace', 'camera', 'turns', 'type', 'colour', 'place', 'sound', 'sign', 'never']
const EASES = ['arrive', 'settle', 'move', 'glide', 'whip', 'linear', 'spring', 'bounce', 'snap']
const BAND = { harmony: ['synth', 'piano', 'strings', 'organ', 'guitar', 'choir', 'chip', 'none'], lead: ['bell', 'marimba', 'pluck', 'whistle', 'chip', 'piano', 'none'], bass: ['synth', 'sub', 'upright', 'chip', 'drone', 'none'],
  kit: ['house', 'garage', 'half', 'brush', 'march', 'clock', 'hands', 'electro', 'chip', 'breaks', 'pulse', 'none'], effects: ['cinema', 'soft', 'paper', 'machine', 'chip', 'none'], ending: ['ring', 'stop', 'fade', 'button'], arrival: ['drop', 'swell', 'plain'],
  mode: ['major', 'minor', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'harmonic'], voicing: ['triad', 'seventh', 'open', 'cluster', 'fifths'], key: ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'] }

const str = (v, n) => (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, n)
const num = (v, lo, hi, d) => { const n = +v; return v != null && Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d }

function cleanScore(q, say = () => {}) {
  if (!q || typeof q !== 'object') return null
  const o = {}
  for (const k in BAND) if (q[k] != null) { if (BAND[k].includes(q[k])) o[k] = q[k]; else say(`score.${k} is one of ${BAND[k].join(', ')}`) }
  if (Array.isArray(q.chords)) o.chords = q.chords.map(n => Math.round(num(n, 1, 7, 1))).slice(0, 8)
  if (Array.isArray(q.tune)) o.tune = q.tune.slice(0, 64).map(n => (n == null ? null : Math.round(num(n, -5, 14, 0))))
  if (q.hold != null) o.hold = Math.round(num(q.hold, 1, 4, 1))
  for (const [k, hi] of [['swing', 0.34], ['space', 1], ['bright', 1]]) if (q[k] != null) o[k] = num(q[k], 0, hi, 0.5)
  return Object.keys(o).length ? o : null
}

/** A direction as sent, with what it still lacks. Fields not sent keep what they had. */
function clean(d, had, say = () => {}) {
  if (!d || typeof d !== 'object') return had || null
  const o = { ...(had || {}) }
  for (const k of SAID) if (d[k] != null) o[k] = str(d[k], k === 'name' ? 60 : 420)
  if (Array.isArray(d.from)) o.from = d.from.map(x => str(x, 240)).filter(Boolean).slice(0, 8)
  if (d.score !== undefined) o.score = cleanScore(d.score, say)
  if (d.craft && typeof d.craft === 'object') {
    const c = { ...(o.craft || {}) }
    if (d.craft.frames != null) c.frames = [12, 15, 24, 30, 60].reduce((a, b) => (Math.abs(b - d.craft.frames) < Math.abs(a - d.craft.frames) ? b : a))
    if (d.craft.shutter != null) c.shutter = num(d.craft.shutter, 0, 1, 0.55)
    if (d.craft.lands != null) { if (EASES.includes(d.craft.lands)) c.lands = d.craft.lands; else say(`craft.lands is one of ${EASES.join(', ')}`) }
    if (d.craft.pointer != null) { if (['arrow', 'dot', 'square', 'none'].includes(d.craft.pointer)) c.pointer = d.craft.pointer; else say('craft.pointer is arrow, dot, square or none') }
    if (d.craft.caption && typeof d.craft.caption === 'object') { const k = d.craft.caption, v = { ...(c.caption || {}) }
      for (const [n, l] of [['at', ['low', 'high', 'left', 'right']], ['look', ['plain', 'plate', 'box']]]) if (k[n] != null) { if (l.includes(k[n])) v[n] = k[n]; else say(`craft.caption.${n} is one of ${l.join(', ')}`) }
      if (k.size != null) v.size = num(k.size, 30, 72, 42); c.caption = v }
    o.craft = c
  }
  return o
}
/** What a direction has to say before anything is drawn from it. */
function lacks(d) {
  if (!d) return ['all of it']
  const out = SAID.filter(k => !d[k])
  if (!d.from || d.from.length < 3) out.push('from: at least three things in the product or the brief that it comes from')
  if (!d.score || !d.score.kit || !d.score.harmony) out.push('score: at least key, mode, chords, kit, bass, harmony, lead, effects, ending')
  return out
}

// ── what a film is like, read off its scenes ───────────────────────────────
const TYPES = /font-family\s*:\s*([^;}]+)|font\s*:\s*[^;}]*?\/?[\d.a-z%]+\s+((?:["'][^"']+["']|[A-Z][\w ]+)[^;}]*)/g
const lum = c => { const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})\b/i.exec(String(c || '').trim()); if (!m) return null; const h = m[1].length === 3 ? [...m[1]].map(x => x + x).join('') : m[1]; const v = [0, 2, 4].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2); return (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]) ** 0.4545 }
const tally = list => { const o = {}; for (const x of list) if (x != null) o[x] = (o[x] || 0) + 1; const n = Object.values(o).reduce((a, b) => a + b, 0) || 1; for (const k in o) o[k] /= n; return o }
const shares = (a, b) => { let s = 0; for (const k in a) if (k in b) s += Math.min(a[k], b[k]); return s }
const calls = (js, name) => [...String(js || '').matchAll(new RegExp(`\\bs?\\.${name}\\s*\\(`, 'g'))].length

function likeness(film) {
  const list = (film.scenes || []).filter(s => s.motion).map(s => s.motion), beat = 60 / (film.bpm || 118)
  const css = list.map(m => m.css).join('\n'), js = list.map(m => m.js).join('\n'), secs = list.map(m => m.beats * beat), total = secs.reduce((a, b) => a + b, 0) || 1
  const sort = m => { const part = /<piece|data-piece/.test(m.html), pic = /background-image|<img/.test(m.html + m.css), said = Object.values(m.words || {}).join(' ').split(/\s+/).filter(Boolean).length
    return part ? (said ? 'both' : 'part') : said ? (said > 14 ? 'many' : 'line') : pic ? 'picture' : 'bare' }
  const size = Math.max(0, ...[...css.matchAll(/(?:font-size\s*:\s*|font\s*:[^;}]*?\s)(\d{2,4})px/g)].map(x => +x[1]))
  const faces = [...css.matchAll(TYPES)].map(x => (x[1] || x[2] || '').split(',')[0].replace(/["'!]|important/g, '').trim().toLowerCase()).filter(x => x && !/^(inherit|var\(|\d)/.test(x))
  const mean = total / (list.length || 1), sd = Math.sqrt(secs.reduce((a, b) => a + (b - mean) ** 2, 0) / (list.length || 1))
  const lights = list.map(m => { const g = m.ground, c = g && typeof g === 'object' ? g.colours[Math.min(g.colours.length - 1, 1)] : (String(g || '').match(/#[0-9a-f]{3,6}/i) || [])[0]; const l = lum(c); return l == null ? 'mid' : l < 0.34 ? 'dark' : l > 0.7 ? 'light' : 'mid' })
  const last = list[list.length - 1], first = list[0], score = (film.direction && film.direction.score) || { kit: { bright: 'house', warm: 'garage', deep: 'house', epic: 'half' }[film.mood] || 'house', harmony: 'synth', lead: 'bell', bass: 'synth', effects: 'cinema', ending: 'ring' }, craft = (film.direction && film.direction.craft) || {}
  const caps = /text-transform\s*:\s*uppercase/.test(css), tint = /\bem\s*\{[^}]*(color|font-style)/.test(css) && list.filter(m => Object.values(m.words || {}).some(w => /\*[^*]+\*/.test(w))).length / (list.length || 1) > 0.3
  const cam = [...js.matchAll(/camera\s*\(/g)].length
  return {
    opening: first ? `${sort(first)}${/cursor\(/.test(first.js) ? '+hand' : ''}` : '', ending: last ? sort(last) : '',
    story: list.map(sort), type: { faces: tally(faces.length ? faces : ['its own']), size: size > 260 ? 'huge' : size > 150 ? 'large' : size > 80 ? 'middling' : 'small', caps, tint },
    place: tally(list.map(m => (m.ground && typeof m.ground === 'object' ? (m.ground.kind === 'own' ? `own ${String(m.ground.shade).length}` : m.ground.kind) : /gradient/.test(String(m.ground)) ? 'gradient' : 'flat'))), light: lights,
    turns: tally(list.slice(1).map(m => m.enter.kind)), rhythm: { n: list.length, mean, vary: sd / (mean || 1) },
    camera: { each: cam / (list.length || 1), tilt: calls(js, 'camera') ? [...js.matchAll(/tilt[XY]\s*:/g)].length / Math.max(1, cam) : 0 },
    words: tally([...js.matchAll(/style\s*:\s*['"](\w+)['"]/g)].map(x => x[1])), feel: { frames: craft.frames || 60, shutter: craft.shutter ?? 0.55, lands: craft.lands || 'arrive' },
    sound: { ...score, bpm: film.bpm },
  }
}

// How alike two are, count by count, from 0 to 1
const near = (a, b, far) => Math.max(0, 1 - Math.abs(a - b) / far)
const COUNTS = {
  opening: [1.2, (a, b) => (a.opening === b.opening ? 1 : a.opening.split('+')[0] === b.opening.split('+')[0] ? 0.7 : 0), 'opening'],
  ending: [0.6, (a, b) => (a.ending === b.ending ? 1 : 0), 'ending'],
  story: [1.2, (a, b) => { const n = Math.max(a.story.length, b.story.length), m = 12; let s = 0; for (let i = 0; i < m; i++) if (a.story[Math.floor(i * a.story.length / m)] === b.story[Math.floor(i * b.story.length / m)]) s++; return n ? s / m : 0 }, 'order of story'],
  type: [1.2, (a, b) => shares(a.type.faces, b.type.faces) * 0.45 + (a.type.size === b.type.size ? 0.25 : 0) + (a.type.caps === b.type.caps ? 0.1 : 0) + (a.type.tint === b.type.tint ? 0.2 : 0), 'type'],
  place: [1.4, (a, b) => shares(a.place, b.place), 'backgrounds'],
  light: [0.6, (a, b) => { let s = 0; for (let i = 0; i < 12; i++) if (a.light[Math.floor(i * a.light.length / 12)] === b.light[Math.floor(i * b.light.length / 12)]) s++; return s / 12 }, 'light and dark'],
  turns: [1.2, (a, b) => shares(a.turns, b.turns), 'transitions'],
  rhythm: [1, (a, b) => near(a.rhythm.mean, b.rhythm.mean, 2) * 0.6 + near(a.rhythm.vary, b.rhythm.vary, 0.5) * 0.4, 'cutting'],
  camera: [0.9, (a, b) => near(a.camera.each, b.camera.each, 1.6) * 0.5 + near(a.camera.tilt, b.camera.tilt, 0.6) * 0.5, 'camera'],
  words: [0.9, (a, b) => shares(a.words, b.words) * 0.6 + (a.feel.frames === b.feel.frames ? 0.2 : 0) + (a.feel.lands === b.feel.lands ? 0.2 : 0), 'way things arrive'],
  sound: [1.2, (a, b) => ['kit', 'harmony', 'lead', 'bass', 'effects', 'ending'].reduce((n, k) => n + (a.sound[k] === b.sound[k] ? 1 : 0), 0) / 6 * 0.8 + near(a.sound.bpm, b.sound.bpm, 24) * 0.2, 'sound'],
}
function alike(a, b) {
  let s = 0, w = 0; const by = {}
  for (const k in COUNTS) { const [wt, fn] = COUNTS[k], v = fn(a, b); by[k] = +v.toFixed(2); s += v * wt; w += wt }
  return { score: +(s / w).toFixed(2), by, same: Object.keys(by).filter(k => by[k] >= 0.7).map(k => COUNTS[k][2]) }
}

// The film Fetch would make for anybody if nobody stopped it, as measured from the ones it
// made before it knew better. A film that lands here has not been directed.
const HABIT = { opening: 'line', ending: 'both', story: ['line', 'line', 'line', 'both', 'both', 'line', 'both', 'both', 'line', 'both'], type: { faces: { 'its own': 1 }, size: 'huge', caps: false, tint: true },
  place: { waves: 0.2, silk: 0.2, aura: 0.2, mesh: 0.2, studio: 0.2 }, light: ['mid', 'dark', 'dark', 'mid', 'light', 'dark', 'mid', 'dark', 'light', 'dark'], turns: { become: 0.3, dive: 0.2, blur: 0.15, push: 0.15, iris: 0.1, cut: 0.1 }, rhythm: { n: 10, mean: 3.3, vary: 0.42 },
  camera: { each: 1.6, tilt: 0.4 }, words: { blur: 0.3, rise: 0.3, slam: 0.2, lift: 0.2 }, feel: { frames: 60, shutter: 0.55, lands: 'arrive' }, sound: { kit: 'house', harmony: 'synth', lead: 'bell', bass: 'synth', effects: 'cinema', ending: 'ring', bpm: 118 } }

const TOO = 0.58, KEPT = 0.5
const list = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`)
// The same film in another shape, or two meant to share a look, are allowed to be alike.
// A film, its copies and its other shapes are one film
const root = f => f.copyOf || f.shapeOf || f.id
const kin = (a, b) => { const x = a.brief || {}, y = b.brief || {}; return x.like === b.id || y.like === a.id || (!!x.like && x.like === y.like) || root(a) === root(b) }
/**
 * What there is to say about it. `others` are the person's films: one it was asked to
 * look like has to, and every other one, and the habit, it must not.
 */
function judge(film, others = []) {
  const me = likeness(film), out = []
  if (me.story.length < 4) return { notes: [], near: [] }
  const near = []
  for (const o of others) {
    if (o.id === film.id || !(o.scenes || []).filter(s => s.motion).length) continue
    const r = alike(me, likeness(o)); near.push({ film: o.id, name: o.name, ...r })
    if (film.brief && film.brief.like === o.id) {
      const drift = ['type', 'place', 'turns', 'words', 'sound'].filter(k => r.by[k] < KEPT).map(k => COUNTS[k][2])
      if (drift.length > 1) out.push({ level: 'error', scene: null, say: `It was asked to keep the look of "${o.name}" and has lost its ${list(drift)}.`, fix: 'Bring those back to that film\'s direction. Its story should still be its own.' })
    } else if (r.score >= TOO && !kin(film, o)) out.push({ level: 'error', scene: null, say: `It looks like "${o.name}": the same ${list(r.same)}.`, fix: 'Go back to the direction and make those this film\'s own.' })
  }
  if (!(film.brief && film.brief.like)) { const h = alike(me, HABIT); near.push({ film: null, name: 'the usual film', ...h }); if (h.score >= TOO) out.push({ level: 'error', scene: null, say: `It is the film anybody would get: the usual ${list(h.same)}.`, fix: 'Go back to what is particular to this product, and let that decide those.' }) }
  return { notes: out, near: near.sort((a, b) => b.score - a.score) }
}

/** A film's direction in a few lines, for the next one to keep or to keep away from. */
const brief = f => (f.direction ? { film: f.id, name: f.name, product: f.product && f.product.name, ...Object.fromEntries(['name', 'idea', 'structure', 'pace', 'camera', 'turns', 'type', 'place', 'sound', 'sign'].map(k => [k === 'name' ? 'direction' : k, f.direction[k]])) } : { film: f.id, name: f.name, product: f.product && f.product.name, like: Object.keys(likeness(f).place).join(', ') })

module.exports = { SAID, BAND, EASES, HABIT, TOO, clean, cleanScore, lacks, likeness, alike, judge, brief }
