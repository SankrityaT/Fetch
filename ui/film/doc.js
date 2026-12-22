// A film: the script, and what running it has produced so far.
//
// The script is the source and footage is the build output. Each scene carries the line
// to say, what must be on screen for the scene to be worth having, and the steps that get
// there, so a scene can be made again on its own and a film can be shot again when the
// product changes. Nothing here is a timeline: order and length follow from the scenes.
//
// Pure: no Electron, no filesystem, no DOM. store.js does the IO.

const crypto = require('crypto')
const Direction = require('./motion/direction')

const V = 1
const MAX_SCENES = 24
const KINDS = ['screen', 'card', 'motion']
// A launch film is composed: type, light and the product's own parts, moving. A demo is
// composed the same way out of the product at work, one chapter for each feature the person
// chose, with a line that explains it. A walkthrough is the product being used, filmed on
// the set scene by scene.
const FILMS = ['launch', 'demo', 'walk']
const composed = f => !!f && f.kind !== 'walk'
const MAX_FEATURES = 12
const MOODS = ['bright', 'warm', 'deep', 'epic']
const GROUNDS = ['silk', 'mesh', 'beam', 'studio', 'dots', 'aura', 'waves', 'paper', 'ruled', 'planes', 'stripes', 'halftone', 'contour', 'sky', 'mosaic', 'own']
const TURNS = ['cut', 'blur', 'carry', 'push', 'wipe', 'iris', 'become', 'dive', 'pull', 'flare', 'stack', 'flip', 'blinds', 'flash', 'dissolve', 'tiles', 'through', 'own']
const BY = ['fetch', 'you']
const SHOTS = ['wide', 'push', 'close', 'proof']
const JOINS = ['cut', 'dissolve']
const ASPECTS = ['16:9', '1:1', '9:16']
const VOICES = ['none', 'mac', 'eleven', 'you']
const LOOKS = ['studio', 'paper', 'clean', 'film', 'product', 'bare']

// What a step can do, and which of its fields has to be there. `open` with no address
// goes to the product's own.
const STEPS = {
  open: { needs: [], keep: ['url'] },
  click: { needs: ['on'], keep: ['on'] },
  hover: { needs: ['on'], keep: ['on'] },
  type: { needs: ['text'], keep: ['into', 'text'] },
  press: { needs: ['key'], keep: ['key'] },
  scroll: { needs: [], keep: ['to', 'by'] },
  see: { needs: ['text'], keep: ['text'] },
  wait: { needs: [], keep: ['seconds'] },
}

const str = (v, max) => (typeof v === 'string' ? v : v == null ? '' : String(v)).replace(/\s+/g, ' ').trim().slice(0, max)
const num = (v, lo, hi, d) => { const n = +v; return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d }
const pick = (v, list, d) => (list.includes(v) ? v : d)
const r2 = n => Math.round(n * 100) / 100

/** A step as sent, or a sentence saying what is wrong with it. */
function cleanStep(s) {
  if (!s || typeof s !== 'object') return { error: 'a step is an object like {"do":"click","on":"Sign up"}' }
  const act = str(s.do, 20).toLowerCase()
  const spec = STEPS[act]
  if (!spec) return { error: `"${act || '(nothing)'}" is not a step. Use one of: ${Object.keys(STEPS).join(', ')}` }
  const out = { do: act }
  for (const k of spec.keep) {
    if (s[k] == null || s[k] === '') continue
    // typed text keeps its own spacing: it is what the product is handed
    out[k] = k === 'by' ? num(s[k], -20000, 20000, 0)
      : k === 'seconds' ? r2(num(s[k], 0, 20, 1))
        : k === 'text' && act === 'type' ? String(s[k]).slice(0, 600) : str(s[k], 300)
  }
  for (const k of spec.needs) if (out[k] == null || out[k] === '') return { error: `${act} needs "${k}"` }
  if (act === 'wait' && out.seconds == null) out.seconds = 1
  if (act === 'scroll' && out.to == null && out.by == null) out.by = 600
  // the person said yes to a step Fetch would otherwise stop at (set.js risky)
  if (s.allowed === true) out.allowed = true
  return { step: out }
}

/** A step in words, for the page and for a report. */
function sayStep(s) {
  switch (s.do) {
    case 'open': return s.url ? `Open ${s.url}` : 'Open the product'
    case 'click': return `Click "${s.on}"`
    case 'hover': return `Point at "${s.on}"`
    case 'type': return s.into ? `Type "${s.text}" into "${s.into}"` : `Type "${s.text}"`
    case 'press': return `Press ${s.key}`
    case 'scroll': return s.to ? `Scroll to "${s.to}"` : s.by < 0 ? 'Scroll up' : 'Scroll down'
    case 'see': return `Check "${s.text}" is showing`
    case 'wait': return `Wait ${s.seconds}s`
  }
  return s.do
}

// The other way round, for a person typing a step. Plain phrases only: what does not
// match comes back null and the field says so, rather than guessing at a click.
function readStep(line) {
  const t = String(line || '').trim().replace(/[“”]/g, '"')
  if (!t) return null
  const q = s => s.trim().replace(/^"(.*)"$/, '$1').trim()
  let m
  if ((m = /^open\s+(?:the product|it)$/i.exec(t)) || /^open$/i.test(t)) return { do: 'open' }
  if ((m = /^(?:open|go to|visit)\s+(.+)$/i.exec(t))) return { do: 'open', url: q(m[1]) }
  if ((m = /^(?:click|tap|press)\s+(?:on\s+)?("[^"]+"|.+)$/i.exec(t))) {
    const w = q(m[1])
    return /^press/i.test(t) && /^(enter|return|escape|esc|tab|space|backspace|up|down|left|right|cmd\+.|ctrl\+.)$/i.test(w)
      ? { do: 'press', key: w } : { do: 'click', on: w }
  }
  if ((m = /^(?:point at|hover(?:\s+over)?)\s+(.+)$/i.exec(t))) return { do: 'hover', on: q(m[1]) }
  if ((m = /^type\s+("[^"]*"|.+?)\s+(?:into|in)\s+(.+)$/i.exec(t))) return { do: 'type', text: q(m[1]), into: q(m[2]) }
  if ((m = /^type\s+(.+)$/i.exec(t))) return { do: 'type', text: q(m[1]) }
  if (/^scroll up$/i.test(t)) return { do: 'scroll', by: -600 }
  if (/^scroll(?: down)?$/i.test(t)) return { do: 'scroll', by: 600 }
  if ((m = /^scroll (?:down |up )?to\s+(.+)$/i.exec(t))) return { do: 'scroll', to: q(m[1]) }
  if ((m = /^(?:check|see|expect)\s+(.+?)(?:\s+is showing)?$/i.exec(t))) return { do: 'see', text: q(m[1]) }
  if ((m = /^wait(?:\s+(?:for\s+)?([\d.]+)\s*s?(?:econds?)?)?$/i.exec(t))) return { do: 'wait', seconds: m[1] ? +m[1] : 1 }
  return null
}

const hash = o => crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex').slice(0, 12)

// What footage depends on. A new line does not make a take wrong, a new step does.
const shootKey = (scene, film) => scene.kind === 'card'
  ? hash(['card', scene.card, film.aspect, film.product.colours, film.product.font, film.look])
  : hash([scene.by, scene.steps, scene.focus, scene.by === 'fetch' ? film.aspect : 0])

// Reading aloud runs at about two and a half words a second, with a breath at each end.
const sayable = s => String(s || '').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim()
const speakTime = s => { const n = sayable(s).split(' ').filter(Boolean).length; return n ? n / 2.55 + 0.35 : 0 }

// Code and markup keep their line breaks; words on screen are said separately, as slots,
// so a person can change a line without reading any of it.
const raw = (v, max) => (typeof v === 'string' ? v : '').replace(/\r/g, '').slice(0, max)
const colour = v => (typeof v === 'string' && v.length < 80 && !/[;{}<]|url/i.test(v) ? v.trim() : null)
function cleanGround(g, say) {
  if (typeof g === 'string') { const t = g.trim(); if (t.length < 400 && !/[;{}<]|url\(/i.test(t)) return t; say('ground is a colour, a gradient, or { kind, colours }'); return null }
  if (!g || typeof g !== 'object') return null
  if (!GROUNDS.includes(g.kind)) { say(`ground.kind is one of ${GROUNDS.join(', ')}`); return null }
  const colours = (Array.isArray(g.colours) ? g.colours : []).map(colour).filter(Boolean).slice(0, 4)
  if (!colours.length) { say('ground.colours is one to four colours, dark to light'); return null }
  if (g.kind === 'own' && !/vec3\s+shade\s*\(/.test(g.shade || '')) { say('an own ground needs shade: GLSL with vec3 shade(vec2 p, vec2 uv, float t)'); return null }
  return { kind: g.kind, colours, ...(g.kind === 'own' ? { shade: raw(g.shade, 6000) } : {}), ...(Array.isArray(g.at) ? { at: [num(g.at[0], -1, 2, 0.5), num(g.at[1], -1, 2, 0.5)] } : {}), speed: num(g.speed, 0, 6, 1), seed: num(g.seed, 0, 99, 0), dim: num(g.dim, 0.1, 1.4, 1), grain: num(g.grain, 0, 0.12, 0.03) }
}
function cleanEnter(e, say) {
  const x = typeof e === 'string' ? { kind: e } : e
  if (!x || typeof x !== 'object') return { kind: 'cut' }
  if (!TURNS.includes(x.kind)) { say(`enter.kind is one of ${TURNS.join(', ')}`); return { kind: 'cut' } }
  return { kind: x.kind, ...(x.from ? { from: str(x.from, 160) } : {}), ...(x.dur ? { dur: num(x.dur, 0.15, 2, 0.7) } : {}), ...(['left', 'right', 'up', 'down'].includes(x.dir) ? { dir: x.dir } : {}), ...(colour(x.colour) ? { colour: colour(x.colour) } : {}) }
}
const words = w => Object.fromEntries(Object.entries(w && typeof w === 'object' ? w : {}).slice(0, 24).map(([k, v]) => [String(k).replace(/[^\w-]/g, '').slice(0, 30), str(v, 240)]).filter(([k]) => k))
function cleanMotion(s, o, say) {
  const m = { beats: 6, ground: null, ink: null, enter: { kind: 'cut' }, energy: null, html: '', css: '', js: '', ...(o || {}) }
  if ('beats' in s) m.beats = Math.round(num(s.beats, 1, 64, 6) * 2) / 2
  if ('ground' in s) m.ground = cleanGround(s.ground, say)
  if ('ink' in s) m.ink = colour(s.ink)
  if ('enter' in s) m.enter = cleanEnter(s.enter, say)
  if ('energy' in s) m.energy = s.energy == null ? null : num(s.energy, 0, 3, 2)
  if ('html' in s) m.html = raw(s.html, 24000)
  if ('css' in s) m.css = raw(s.css, 16000)
  if ('js' in s) m.js = raw(s.js, 16000)
  if ('words' in s) m.words = { ...(s.html ? {} : m.words), ...words(s.words) }
  m.words = m.words || {}
  const used = [...m.html.matchAll(/\{\{\s*([\w-]+)\s*\}\}/g)].map(x => x[1])
  for (const k of used) if (!(k in m.words)) say(`html uses {{${k}}} and words has no "${k}"`)
  if (/<\s*(script|iframe|object|embed|link)\b/i.test(m.html)) say('html is only markup. What moves goes in js.')
  return m
}

function cleanScene(s, base, problems, at) {
  const o = { ...base }
  const say = m => problems.push(`${o.id || `scene ${at + 1}`}: ${m}`)
  if ('kind' in s) o.kind = pick(s.kind, KINDS, o.kind)
  if ('title' in s) o.title = str(s.title, 60)
  if ('say' in s) o.say = str(s.say, 600)
  if ('say' in s && o.sayAt && sentences(o.say).length !== o.sayAt.length) o.sayAt = null
  if ('say_at' in s) {
    const at = Array.isArray(s.say_at) ? s.say_at.map(Number) : null, n = sentences(o.say).length
    if (!at || !at.length) o.sayAt = null
    else if (at.length !== n || at.some((x, i) => !(x >= 0 && x <= 60) || (i && x <= at[i - 1]))) say(`say_at is one rising time for each sentence of say, and say has ${n}`)
    else o.sayAt = at.map(r2)
  }
  if ('feature' in s) o.feature = s.feature ? str(s.feature, 8) : null
  if ('show' in s) o.show = str(s.show, 240)
  if ('by' in s) { if (BY.includes(s.by)) o.by = s.by; else say(`by is "fetch" or "you", not "${s.by}"`) }
  if ('shot' in s) { if (SHOTS.includes(s.shot)) o.shot = s.shot; else say(`shot is one of ${SHOTS.join(', ')}, not "${s.shot}"`) }
  if ('focus' in s) o.focus = s.focus ? str(s.focus, 200) : null
  if ('hold' in s) o.hold = r2(num(s.hold, 0, 10, 1))
  if ('join' in s) o.join = pick(s.join, JOINS, o.join)
  if ('speed' in s) o.speed = r2(num(s.speed, 0.5, 4, 1))
  if ('trim' in s) {
    const a = s.trim && num(s.trim.start, 0, 3600, 0), b = s.trim && num(s.trim.end, 0, 3600, 0)
    o.trim = s.trim && b > a + 0.2 ? { start: r2(a), end: r2(b) } : null
  }
  if ('card' in s && s.card) o.card = { headline: str(s.card.headline, 120), sub: str(s.card.sub, 160) }
  if ('steps' in s) {
    o.steps = []
    for (const raw of Array.isArray(s.steps) ? s.steps.slice(0, 30) : []) {
      const c = typeof raw === 'string' ? cleanStep(readStep(raw) || { do: raw }) : cleanStep(raw)
      if (c.error) say(c.error); else o.steps.push(c.step)
    }
  }
  if (o.kind === 'motion') { o.by = 'fetch'; o.steps = []; o.motion = cleanMotion(s, o.motion, say) }
  if (o.kind === 'card' && !o.card) o.card = { headline: o.title || o.say || '', sub: '' }
  return o
}

const blankScene = id => ({ id, kind: 'screen', title: '', say: '', show: '', by: 'fetch', steps: [], shot: 'wide', focus: null, feature: null,
  hold: 0.8, join: 'cut', speed: 1, trim: null, card: null, motion: null, drawn: null, take: null, takes: [], voice: null })

function blank(o = {}) {
  return {
    v: V, id: o.id || crypto.randomBytes(6).toString('hex'), name: str(o.name, 80) || 'Untitled film',
    created: o.now || 0, updated: o.now || 0,
    brief: { ask: str(o.ask, 4000), audience: '', seconds: 45 },
    product: { name: '', url: '', about: '', colours: null, font: null },
    kind: pick(o.kind, FILMS, 'walk'), bpm: 118, mood: 'bright', pieces: [], direction: null,
    look: 'studio', aspect: '16:9', captions: true, music: null, voice: { kind: o.kind === 'demo' ? 'none' : 'mac', id: null },
    features: [], chosen: false,
    scenes: [], nextId: 1, rev: 1,
    cut: null,          // the last finished cut: { file, seconds, key, spans }
    notes: [],          // what the check found, newest pass only
  }
}

/** A film read off disk, repaired field by field. A bad field costs that field only. */
function normalize(f, now = 0) {
  const b = blank({ now })
  if (!f || typeof f !== 'object') return b
  const out = { ...b, ...f, brief: { ...b.brief, ...(f.brief || {}) }, product: { ...b.product, ...(f.product || {}) },
    voice: { ...b.voice, ...(f.voice || {}) } }
  out.aspect = pick(out.aspect, ASPECTS, '16:9')
  out.look = pick(out.look, LOOKS, 'studio')
  // every film from before there were two kinds is a walkthrough
  out.kind = pick(f.kind, FILMS, 'walk'); out.mood = pick(out.mood, MOODS, 'bright'); out.bpm = Math.round(num(out.bpm, 70, 170, 118)); out.pieces = (Array.isArray(f.pieces) ? f.pieces : []).filter(p => p && p.name && p.file)
  out.direction = f.direction && typeof f.direction === 'object' ? Direction.clean(f.direction, null) : null
  out.voice.kind = pick(out.voice.kind, VOICES, 'mac')
  let top = 0
  out.scenes = (Array.isArray(f.scenes) ? f.scenes : []).filter(s => s && typeof s === 'object').map(s => {
    const n = { ...blankScene(s.id), ...s }
    n.steps = (Array.isArray(s.steps) ? s.steps : []).map(x => cleanStep(x).step).filter(Boolean)
    n.takes = Array.isArray(s.takes) ? s.takes.filter(t => t && t.file) : []
    const m = /^S(\d+)$/.exec(n.id || '')
    if (m) top = Math.max(top, +m[1]); else n.id = null
    return n
  })
  out.nextId = Math.max(+f.nextId || 1, top + 1)
  const seen = new Set()
  for (const s of out.scenes) { if (!s.id || seen.has(s.id)) s.id = `S${out.nextId++}`; seen.add(s.id) }
  return out
}

/**
 * Write scenes into a film. Scenes sent with an id keep everything they already have and
 * change only the fields sent, so a rewrite of one line never costs a take. One sent
 * without an id is new. With replace, the list sent is the whole script, in order.
 * Returns { film, problems, changed }.
 */
function write(film, list, { replace = false, after = null } = {}) {
  const f = JSON.parse(JSON.stringify(film)), problems = [], changed = []
  const by = new Map(f.scenes.map(s => [s.id, s]))
  const made = []
  ;(Array.isArray(list) ? list : []).slice(0, MAX_SCENES).forEach((s, i) => {
    if (!s || typeof s !== 'object') return
    if (s.id && !by.has(s.id)) { problems.push(`there is no scene ${s.id}`); return }
    const base = s.id ? by.get(s.id) : blankScene(`S${f.nextId++}`)
    const next = cleanScene(s, base, problems, i)
    if (next.feature && !(f.features || []).some(x => x.id === next.feature)) { problems.push(`${next.id}: there is no feature ${next.feature}`); next.feature = null }
    by.set(next.id, next); made.push(next); changed.push(next.id)
  })
  if (replace) f.scenes = made
  else {
    f.scenes = f.scenes.map(s => by.get(s.id))
    const fresh = made.filter(s => !f.scenes.some(x => x.id === s.id))
    const at = after === 'start' ? 0 : after ? f.scenes.findIndex(s => s.id === after) + 1 : f.scenes.length
    f.scenes.splice(at || (after === 'start' ? 0 : f.scenes.length), 0, ...fresh)
  }
  if (f.scenes.length > MAX_SCENES) { problems.push(`a film holds ${MAX_SCENES} scenes`); f.scenes.length = MAX_SCENES }
  return { film: f, problems, changed }
}

function remove(film, id) { return { ...film, scenes: film.scenes.filter(s => s.id !== id) } }

// The same scene again, right after itself, with its footage: a place to start another from
function twin(film, id) {
  const f = JSON.parse(JSON.stringify(film)), i = f.scenes.findIndex(s => s.id === id)
  if (i < 0 || f.scenes.length >= MAX_SCENES) return { film, id: null }
  const s = JSON.parse(JSON.stringify(f.scenes[i])); s.id = `S${f.nextId++}`
  f.scenes.splice(i + 1, 0, s)
  return { film: f, id: s.id }
}

function move(film, id, to) {
  const list = film.scenes.slice(), from = list.findIndex(s => s.id === id)
  if (from < 0) return film
  const [s] = list.splice(from, 1)
  list.splice(Math.max(0, Math.min(list.length, to)), 0, s)
  return { ...film, scenes: list }
}

/** The film's own settings: what is named here can be set, and nothing else. */
function set(film, p = {}) {
  const f = { ...film, brief: { ...film.brief }, product: { ...film.product }, voice: { ...film.voice } }, problems = []
  const one = (k, list) => { if (k in p) { if (list.includes(p[k])) f[k] = p[k]; else problems.push(`${k} is one of ${list.join(', ')}`) } }
  if ('name' in p && str(p.name, 80)) f.name = str(p.name, 80)
  one('look', LOOKS); one('aspect', ASPECTS); one('kind', FILMS); one('mood', MOODS)
  if ('bpm' in p) f.bpm = Math.round(num(p.bpm, 70, 170, 118))
  if ('direction' in p) f.direction = p.direction === null ? null : Direction.clean(p.direction, film.direction, m => problems.push(m))
  if ('captions' in p) f.captions = !!p.captions
  if ('music' in p) { if (p.music == null || ['warm', 'bright', 'calm'].includes(p.music)) f.music = p.music || null; else problems.push('music is warm, bright, calm or null') }
  if ('seconds' in p) f.brief.seconds = Math.round(num(p.seconds, 5, 600, 45))
  if ('audience' in p) f.brief.audience = str(p.audience, 200)
  if ('features' in p) f.features = cleanFeatures(p.features, film.features || [], m => problems.push(m))
  if ('chosen' in p) f.chosen = !!p.chosen
  if ('ask' in p) f.brief.ask = str(p.ask, 4000)
  if (p.voice && typeof p.voice === 'object') {
    if (VOICES.includes(p.voice.kind)) f.voice = { kind: p.voice.kind, id: p.voice.id || null }
    else problems.push(`voice.kind is one of ${VOICES.join(', ')}`)
  }
  if (p.product && typeof p.product === 'object') {
    for (const [k, n] of [['name', 60], ['url', 500], ['about', 600], ['font', 80]]) if (k in p.product) f.product[k] = str(p.product[k], n)
    if ('colours' in p.product) f.product.colours = cleanColours(p.product.colours)
  }
  return { film: f, problems }
}

/**
 * What the product does, as things a demo could show, in the order it would show them. One
 * that is sent with its id keeps whatever the person decided about it and was not sent.
 */
function cleanFeatures(list, had, say = () => {}) {
  const by = new Map(had.map(x => [x.id, x])), took = new Set(had.map(x => x.id)); let n = had.reduce((m, x) => Math.max(m, +String(x.id).slice(1) || 0), 0)
  const out = []
  for (const x of (Array.isArray(list) ? list : []).slice(0, MAX_FEATURES)) {
    if (!x || typeof x !== 'object') continue
    const old = by.get(x.id) || null, name = str(x.name ?? (old && old.name), 60); if (!name) { say('each feature has a name'); continue }
    if (out.some(y => y.id === x.id && old)) continue
    const id = old ? old.id : `F${++n}`; took.add(id)
    out.push({ id, name, what: str(x.what ?? (old && old.what), 200), how: str(x.how ?? (old && old.how), 400), on: x.on == null ? (old ? old.on : true) : !!x.on })
  }
  return out
}
const picked = f => (f.features || []).filter(x => x.on)
/** The film in its chapters: runs of scenes about one feature, and what comes before, between and after. */
function chapters(film) {
  const out = [], name = id => ((film.features || []).find(x => x.id === id) || {}).name || null
  for (const s of film.scenes) { const last = out[out.length - 1]; if (last && last.feature === (s.feature || null)) { last.scenes.push(s.id); last.seconds += secondsOf(s, film) } else out.push({ feature: s.feature || null, name: name(s.feature), scenes: [s.id], seconds: secondsOf(s, film) }) }
  return out
}

function cleanColours(c) {
  if (!c || typeof c !== 'object') return null
  const hex = v => (/^#[0-9a-f]{6}$/i.test(v || '') ? v.toUpperCase() : null)
  const o = { ground: hex(c.ground), ink: hex(c.ink), accent: hex(c.accent) }
  return o.ground && o.ink ? o : null
}

/**
 * Put back any take that fits the script as it now stands. Undoing a step, or going back
 * to a shape already shot, finds the footage that was made for it rather than asking for
 * it again.
 */
function settle(film) {
  for (const s of film.scenes) {
    if (s.kind !== 'screen' || s.by !== 'fetch') continue
    const key = shootKey(s, film)
    if (s.take && s.take.key === key) continue
    const old = s.takes.filter(t => t.key === key && t.file).pop()
    if (old) s.take = old
  }
  return film
}

/** Where one scene has got to. The only words the page uses for it. */
function stateOf(scene, film) {
  const t = scene.take
  if (scene.kind === 'motion') return scene.drawn && scene.drawn.key === motionKey(scene, film) ? 'drawn' : 'composed'
  if (scene.kind === 'card') return 'ready'
  if (t && t.failed) return 'failed'
  if (t && t.key && t.key !== shootKey(scene, film)) return 'changed'
  if (t) return 'shot'
  return scene.by === 'you' ? 'yours' : 'written'
}

/** How long a scene will run: what it has to say, or what it has to show. */
/** Whether somebody's words ask for another length. Null, when a film was never talked about here, leaves it open. */
const asksLength = t => t == null || /\b\d+\s*-?\s*(s|secs?|seconds?|mins?|minutes?)\b|\b(shorter|longer|shorten|lengthen|length|too (long|short)|(half|twice|double) (as long|the length)|cut it down|trim it)\b/i.test(t)

const LINE_IN = 0.3            // a scene is seen for a moment before its line begins
// A line that nobody speaks can wait for what it is about: when each of its sentences comes up,
// in the scene's own seconds. A voice keeps its own time, so it is only for captions alone.
const sentences = t => sayable(t).split(/(?<=[.!?]["')]?) /).filter(Boolean)
const spoken = s => !!(s.voice && s.voice.seconds && s.voice.words === sayable(s.say))
function cued(s) {
  const l = sentences(s.say), at = s.sayAt
  if (!l.length || !Array.isArray(at) || at.length !== l.length || spoken(s)) return null
  let t = 0
  return l.map((text, i) => { const start = Math.max(at[i], t), need = speakTime(text); t = start + need + 0.05; return { text, start: r2(start), need } })
}
// Where a demo's scenes are laid out. Its captions have a strip of the frame to themselves, the
// room two lines may need at their size, so they never sit on what is being shown. Turned off,
// the scenes keep their shape and stand in the middle of the frame.
function room(film) {
  const [w, h] = { '1:1': [1080, 1080], '9:16': [1080, 1920] }[film.aspect] || [1920, 1080]; if (film.kind !== 'demo') return { x: 0, y: 0, w, h, own: false }
  const c = (film.direction && film.direction.craft && film.direction.craft.caption) || {}, at = c.at || 'low', tall = h > w, z = (c.size || 42) * (tall ? 1.12 : 1), even = n => 2 * Math.round(n / 2)
  if ((at === 'left' || at === 'right') && w > h) { const k = even(w * 0.24 + z * 1.6); return film.captions ? { x: at === 'left' ? k : 0, y: 0, w: w - k, h, own: true } : { x: k / 2, y: 0, w: w - k, h, own: false } }
  const lines = Math.min(2, Math.ceil(52 * z * 0.5 / (w * 0.82))), k = even(lines * z * 1.28 + 90 + (tall ? 90 : 0))
  return film.captions ? { x: 0, y: at === 'high' ? k : 0, w, h: h - k, own: true } : { x: 0, y: k / 2, w, h: h - k, own: false }
}
const lineTime = s => { if (spoken(s)) return s.voice.seconds; const c = cued(s), l = c && c[c.length - 1]; return l ? Math.max(0.1, l.start + l.need - LINE_IN) : speakTime(s.say) }
function secondsOf(scene, film) {
  // a composed scene lasts its beats, and as long as the line said over it when there is one
  if (scene.kind === 'motion') { const own = (scene.motion ? scene.motion.beats : 4) * 60 / ((film && film.bpm) || 118), line = film && film.kind === 'demo' ? lineTime(scene) : 0
    return Math.round(Math.max(own, line ? line + LINE_IN + 0.45 : 0) * 60) / 60 }
  const spoken = scene.voice && scene.voice.seconds ? scene.voice.seconds : speakTime(scene.say)
  if (scene.kind === 'card') return r2(Math.max(2.6, spoken + 0.6))
  const shot = scene.take && scene.take.seconds && !scene.take.failed
    ? (scene.trim ? scene.trim.end - scene.trim.start : scene.take.seconds) / (scene.speed || 1) : 0
  return r2(Math.max(spoken ? spoken + 0.5 : 0, shot || 0, shot || spoken ? 0 : 3))
}
const totalSeconds = film => r2(film.scenes.reduce((n, s) => n + secondsOf(s, film), 0))

/** The one next thing for the whole film, which is what the main button says and does. */
function nextStep(film) {
  if (!film.scenes.length && film.kind === 'demo') { const n = picked(film).length; return !(film.features || []).length ? { do: 'write', label: 'Find its features' } : { do: 'direct', label: n ? `Direct ${n === 1 ? 'this one' : `these ${n}`}` : 'Choose a feature' } }
  if (!film.scenes.length) return { do: 'write', label: film.kind === 'launch' ? 'Direct it' : 'Write the script' }
  if (composed(film)) return !film.cut || film.cut.key !== cutKey(film) ? { do: 'cut', label: film.cut ? 'Update the film' : 'Make the film' } : { do: 'export', label: 'Export' }
  const states = film.scenes.map(s => [s, stateOf(s, film)])
  const auto = states.filter(([s, st]) => s.by === 'fetch' && s.kind === 'screen' && ['written', 'changed', 'failed'].includes(st)).map(([s]) => s.id)
  if (auto.length) return { do: 'shoot', scenes: auto, label: auto.length === 1 ? 'Shoot 1 scene' : `Shoot ${auto.length} scenes` }
  const mine = states.filter(([s, st]) => s.by === 'you' && ['yours', 'changed'].includes(st)).map(([s]) => s.id)
  if (mine.length) return { do: 'record', scenes: mine, label: mine.length === 1 ? 'Record 1 scene' : `Record ${mine.length} scenes` }
  if (!film.cut || film.cut.key !== cutKey(film)) return { do: 'cut', label: film.cut ? 'Update the cut' : 'Make the cut' }
  return { do: 'export', label: 'Export' }
}

// Does the scene after this one carry on from the page this one ends on?
function flows(film, scene) {
  const n = film.scenes[film.scenes.findIndex(s => s.id === scene.id) + 1]
  return !!n && n.kind === 'screen' && n.by === 'fetch' && scene.by === 'fetch' && n.join === 'cut' && !(n.steps[0] && n.steps[0].do === 'open')
}

// What one scene's finished picture depends on, and what the whole cut does. Anything
// not in here can change without a single frame being drawn again.
// A composed shot depends on itself, the parts of the product in it, and the shot it comes
// out of, since the two are on screen together while one becomes the other.
const partsIn = (m, f) => (f.pieces || []).filter(p => m && m.html && m.html.includes(`"${p.name}"`)).map(p => [p.name, p.at])
// How a demo's captions and pressed controls are drawn. A new number has demos drawn again.
const MARKS = 3
const motionKey = (s, f) => { const i = f.scenes.findIndex(x => x.id === s.id), p = i > 0 && s.motion && s.motion.enter.kind !== 'cut' ? f.scenes[i - 1] : null
  const one = x => [x.id, x.motion && { ...x.motion, energy: 0, ...(x === s ? {} : { enter: 0 }) }, partsIn(x.motion, f)]
  return hash([7, one(s), p && one(p), f.aspect, f.bpm, f.product.font, (f.direction && f.direction.craft) || 0, ...(f.kind === 'demo' ? [secondsOf(s, f), f.captions ? sayable(s.say) : 0, lineTime(s), p && secondsOf(p, f), ...(cued(s) ? [s.sayAt] : []), room(f), MARKS] : [])]) }
const pictureKey = (s, f) => s.kind === 'motion' ? motionKey(s, f) : hash([s.kind, s.take && s.take.file, s.take && s.take.at, s.card, s.shot, s.focus, s.trim, s.speed, s.hold,
  s.hand || null, flows(f, s), secondsOf(s, f), f.look, f.aspect, f.product.colours, f.captions ? [sayable(s.say), s.voice && s.voice.seconds] : 0])
const cutKey = f => composed(f) ? hash([2, ...(f.kind === 'demo' ? [f.scenes.map(s => s.voice && s.voice.file), f.voice.kind, f.voice.id] : []), f.scenes.map(s => [s.id, motionKey(s, f), s.motion && s.motion.energy]), f.mood, f.bpm, f.aspect, f.voice.kind, (f.direction && f.direction.score) || 0]) : hash([f.scenes.map(s => [s.id, pictureKey(s, f), s.join, s.voice && s.voice.file]), f.music, f.aspect, f.voice.kind])

module.exports = { room, sentences, cued, composed, chapters, picked, cleanFeatures, lineTime, LINE_IN, V, KINDS, FILMS, MOODS, GROUNDS, TURNS, motionKey, BY, SHOTS, JOINS, ASPECTS, VOICES, LOOKS, STEPS, MAX_SCENES, blank, normalize, write, remove, twin, move, set,
  cleanStep, sayStep, readStep, shootKey, pictureKey, cutKey, settle, stateOf, asksLength, secondsOf, totalSeconds, speakTime, sayable, nextStep, flows, cleanColours, hash }
