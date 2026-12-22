// A film: the script, and what running it has produced so far.
//
// The script is the source and footage is the build output. Each scene carries the line
// to say, what must be on screen for the scene to be worth having, and the steps that get
// there, so a scene can be made again on its own and a film can be shot again when the
// product changes. Nothing here is a timeline: order and length follow from the scenes.
//
// Pure: no Electron, no filesystem, no DOM. store.js does the IO.

const crypto = require('crypto')

const V = 1
const MAX_SCENES = 24
const KINDS = ['screen', 'card']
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

function cleanScene(s, base, problems, at) {
  const o = { ...base }
  const say = m => problems.push(`${o.id || `scene ${at + 1}`}: ${m}`)
  if ('kind' in s) o.kind = pick(s.kind, KINDS, o.kind)
  if ('title' in s) o.title = str(s.title, 60)
  if ('say' in s) o.say = str(s.say, 600)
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
  if (o.kind === 'card' && !o.card) o.card = { headline: o.title || o.say || '', sub: '' }
  return o
}

const blankScene = id => ({ id, kind: 'screen', title: '', say: '', show: '', by: 'fetch', steps: [], shot: 'wide', focus: null,
  hold: 0.8, join: 'cut', speed: 1, trim: null, card: null, take: null, takes: [], voice: null })

function blank(o = {}) {
  return {
    v: V, id: o.id || crypto.randomBytes(6).toString('hex'), name: str(o.name, 80) || 'Untitled film',
    created: o.now || 0, updated: o.now || 0,
    brief: { ask: str(o.ask, 4000), audience: '', seconds: 45 },
    product: { name: '', url: '', about: '', colours: null, font: null },
    look: 'studio', aspect: '16:9', captions: true, music: null, voice: { kind: 'mac', id: null },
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
  one('look', LOOKS); one('aspect', ASPECTS)
  if ('captions' in p) f.captions = !!p.captions
  if ('music' in p) { if (p.music == null || ['warm', 'bright', 'calm'].includes(p.music)) f.music = p.music || null; else problems.push('music is warm, bright, calm or null') }
  if ('seconds' in p) f.brief.seconds = Math.round(num(p.seconds, 5, 600, 45))
  if ('audience' in p) f.brief.audience = str(p.audience, 200)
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
  if (scene.kind === 'card') return 'ready'
  if (t && t.failed) return 'failed'
  if (t && t.key && t.key !== shootKey(scene, film)) return 'changed'
  if (t) return 'shot'
  return scene.by === 'you' ? 'yours' : 'written'
}

/** How long a scene will run: what it has to say, or what it has to show. */
function secondsOf(scene) {
  const spoken = scene.voice && scene.voice.seconds ? scene.voice.seconds : speakTime(scene.say)
  if (scene.kind === 'card') return r2(Math.max(2.6, spoken + 0.6))
  const shot = scene.take && scene.take.seconds && !scene.take.failed
    ? (scene.trim ? scene.trim.end - scene.trim.start : scene.take.seconds) / (scene.speed || 1) : 0
  return r2(Math.max(spoken ? spoken + 0.5 : 0, shot || 0, shot || spoken ? 0 : 3))
}
const totalSeconds = film => r2(film.scenes.reduce((n, s) => n + secondsOf(s), 0))

/** The one next thing for the whole film, which is what the main button says and does. */
function nextStep(film) {
  if (!film.scenes.length) return { do: 'write', label: 'Write the script' }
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
const pictureKey = (s, f) => hash([s.kind, s.take && s.take.file, s.take && s.take.at, s.card, s.shot, s.focus, s.trim, s.speed, s.hold,
  s.hand || null, flows(f, s), secondsOf(s), f.look, f.aspect, f.product.colours, f.captions ? [sayable(s.say), s.voice && s.voice.seconds] : 0])
const cutKey = f => hash([f.scenes.map(s => [s.id, pictureKey(s, f), s.join, s.voice && s.voice.file]), f.music, f.aspect, f.voice.kind])

module.exports = { V, KINDS, BY, SHOTS, JOINS, ASPECTS, VOICES, LOOKS, STEPS, MAX_SCENES, blank, normalize, write, remove, move, set,
  cleanStep, sayStep, readStep, shootKey, pictureKey, cutKey, settle, stateOf, secondsOf, totalSeconds, speakTime, sayable, nextStep, flows, cleanColours, hash }
