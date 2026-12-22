// Making a film, as one set of verbs. The studio's buttons, the crew and an outside agent
// all come through here, so there is one idea of what "shoot" means and one record of
// what is running. Main-process module.
//
// A film moves by itself for as long as nothing needs a person: go() shoots what is
// unshot, has the crew mend a step that broke, speaks the lines and makes the cut. It
// stops at the first thing only a person can do (a scene they film, a click that spends
// money) and says which.

const fs = require('fs')
const path = require('path')
const Doc = require('./doc')
const Store = require('./store')
const Direction = require('./motion/direction')
const Facts = require('./facts')
const Take = require('./take')
const Set_ = require('./set')
const Voice = require('./voice')
const Cut = require('./cut')
const Check = require('./check')
const Motion = require('./motion/film')
const proc = require('../../processor')

const jobs = new Map()          // film id -> what is happening to it
let deps = {}                   // { send(channel, data), crew }
const seq = new Map()

const setUp = d => { deps = { ...deps, ...d } }
const tell = id => { if (deps.send) { try { deps.send('film', view(id)) } catch (e) { console.error('[film]', e.message) } } }
Store.onChange(f => tell(f.id))

/** The film with everything a page needs to draw it. Nothing here is saved. */
function view(id) {
  const film = Store.get(id), dir = Store.dirOf(id)
  const scenes = film.scenes.map(s => ({ ...s, state: Doc.stateOf(s, film), seconds: Doc.secondsOf(s, film), stepsSaid: s.steps.map(Doc.sayStep), voiced: Voice.current(film, s), part: partOf(film, s, dir) }))
  return { ...film, scenes, dir, seconds: Doc.totalSeconds(film), next: Doc.nextStep(film), busy: jobs.get(id) || null, claims: Facts.open(film), unread: Facts.unread(film), undo: Store.canUndo(id),
    fresh: !!(film.cut && film.cut.key === Doc.cutKey(film) && fs.existsSync(film.cut.file)) }
}
function partOf(film, s, dir) { const p = Cut.partOf(film, s, dir); return fs.existsSync(p) ? p : null }
const list = () => Store.list().map(f => ({ ...f, busy: !!jobs.get(f.id) }))

function step(id, patch) {
  const j = jobs.get(id)
  if (!j) return
  Object.assign(j, patch)
  tell(id)
}
/** One thing at a time to a film; a second request while one runs is refused in words. */
async function working(id, doing, fn) {
  if (jobs.get(id)) throw new Error('This film is already being worked on. Stop that first, or wait for it.')
  const job = { doing, at: Date.now(), say: '', done: 0, of: 0, scene: null }
  jobs.set(id, job); tell(id)
  // the set as it is right now, so a person can watch it work
  const eye = setInterval(async () => { if (job.doing !== 'shoot' || job.stop) return; const pic = await Set_.peek().catch(() => null); if (pic && deps.send) deps.send('film-peek', { id, pic }) }, 900)
  try { return await fn(job) } finally { clearInterval(eye); jobs.delete(id); tell(id) }
}
const stopped = () => Object.assign(new Error('Stopped.'), { stopped: true, cancelled: true })
const live = job => { if (job.stop) throw stopped() }
function stop(id) {
  const j = jobs.get(id)
  if (!j) return false
  j.stop = true
  Motion.stop()
  Set_.stop()
  if (j.jobId) { try { proc.cancel(j.jobId) } catch {} }
  if (deps.crew) deps.crew.stop(id)
  step(id, { say: 'Stopping' })
  return true
}

const put = (id, sceneId, patch) => Store.change(id, f => { const s = f.scenes.find(x => x.id === sceneId); if (s) Object.assign(s, patch); return f }, { quiet: true })

// ── the product ────────────────────────────────────────────────────────────
/** Look at the product, and remember what it is called and what colour it is. */
async function look(id, url) {
  const film = Store.get(id), dir = Store.dirOf(id)
  fs.mkdirSync(path.join(dir, 'takes'), { recursive: true })
  if (url && !film.product.url) Store.change(id, f => Doc.set(f, { product: { url: Set_.address(url) } }).film, { quiet: true })
  const file = path.join(dir, 'takes', `look-${Date.now().toString(36)}.jpg`)
  const r = await Set_.scout(Store.get(id), url, { file }); Facts.saw(dir, r)
  Store.change(id, f => {
    if (!f.product.colours) { f.product.colours = Doc.cleanColours(r.style.colours); f.product.font = r.style.font || null }
    if (!f.product.name) f.product.name = r.style.name || (r.title || '').split(/\s[|·:–-]\s/)[0].slice(0, 60)
    if (!f.product.palette) f.product.palette = r.style.palette || null
    if (!f.product.character) f.product.character = r.style.character || null
    if (!f.product.about) f.product.about = r.style.about || ''
    if (!f.product.picture) f.product.picture = file; else setTimeout(() => { try { fs.unlinkSync(file) } catch {} }, 60000)
    return f
  }, { quiet: true })
  return r
}
/**
 * Take real parts of the product to build shots from: each named, each as it stands after
 * the steps that lead to it. The parts are kept with the film.
 */
async function lift(id, parts) {
  const problems = [], asks = [], filmed = [], groups = new Map(), dir = path.join(Store.dirOf(id), 'pieces')
  for (const x of (Array.isArray(parts) ? parts : []).slice(0, 16)) {
    const name = String((x && x.name) || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32)
    if (!name || !x.what) { problems.push('each part has a name and what it is'); continue }
    const steps = []
    for (const s of x.steps || []) { const c = Doc.cleanStep(typeof s === 'string' ? Doc.readStep(s) || { do: s } : s); if (c.error) problems.push(`${name}: ${c.error}`); else { delete c.step.allowed; steps.push(c.step) } }
    const run = [], view = Array.isArray(x.view) && x.view.length === 2 ? x.view.map(Number) : null
    for (const s of x.run || []) { const c = Doc.cleanStep(typeof s === 'string' ? Doc.readStep(s) || { do: s } : s); if (c.error) problems.push(`${name}: ${c.error}`); else { delete c.step.allowed; run.push(c.step) } }
    if (run.length) { filmed.push({ name, what: String(x.what), steps, run, hold: +x.hold || 0, view }); continue }
    const k = JSON.stringify([steps, view]); if (!groups.has(k)) groups.set(k, { steps, view, wants: [] }); groups.get(k).wants.push({ name, what: String(x.what), steps, view })
  }
  const got = []
  for (const g of groups.values()) {
    try { got.push(...await Set_.lift(Store.get(id), g.wants, { steps: g.steps, view: g.view, dir })) } catch (e) { if (e.stopped) throw e; if (e.ask) asks.push({ on: e.on, what: g.wants[0].name }); problems.push(`${g.wants.map(w => w.name).join(', ')}: ${e.message}`) }
  }
  // Filmed at work, one at a time: each is a take of its own
  for (const w of filmed) {
    try { got.push(await Set_.reel(Store.get(id), w, { dir, onStep: say => step(id, { doing: 'lift', say }) })) } catch (e) { if (e.stopped) throw e; if (e.ask) asks.push({ on: e.on, what: w.name }); problems.push(`${w.name}: ${e.message}${e.near ? ` On the page then: ${e.near.can_press.slice(0, 14).join(', ')}.` : ''}`) }
  }
  const fine = got.filter(p => !p.missing)
  for (const p of got) if (p.missing) problems.push(`nothing on that page matches "${p.missing}" for ${p.name}`)
  if (fine.length) Store.change(id, f => {
    const names = new Set(fine.map(p => p.name)), asked = n => filmed.find(w => w.name === n) || [...groups.values()].flatMap(g => g.wants).find(w => w.name === n) || {}; f.pieces = [...f.pieces.filter(p => !names.has(p.name)), ...fine.map(p => ({ name: p.name, what: p.what, steps: asked(p.name).steps || [], ...(asked(p.name).view ? { view: asked(p.name).view } : {}), ...(p.roll ? { run: asked(p.name).run, hold: asked(p.name).hold, seconds: p.roll.seconds } : {}), file: path.join(dir, `${p.name}.json`), pic: p.pic, w: p.w, h: p.h, ground: p.ground, radius: p.radius, parts: p.parts, at: p.at }))]; return f
  }, { quiet: true, why: 'gathered parts' })
  // What it stopped at is the person's to answer, on the film's own page
  if (asks.length || (Store.get(id).asks || []).length) Store.change(id, f => { f.asks = [...new Map(asks.filter(a => a.on).map(a => [a.on, a])).values()]; return f }, { quiet: true, why: 'asked' })
  return { pieces: fine, problems }
}

/** The same parts off the product as it is today, so the film can be made again for it. */
const relift = id => working(id, 'shoot', async () => { const f = Store.get(id); step(id, { doing: 'lift', say: 'Taking the parts again' }); const r = await lift(id, f.pieces.map(p => ({ name: p.name, what: p.what, steps: p.steps, run: p.run, hold: p.hold, view: p.view }))); if (r.problems.length) throw new Error(r.problems.join('. ')); return { parts: r.pieces.length } })
/**
 * Film again what these scenes show, off the product as it runs now, and nothing else. The
 * scenes keep their lines, their framing and their place, and only they are drawn again.
 */
const refilm = (id, scenes) => working(id, 'shoot', async () => {
  const f = Store.get(id), body = f.scenes.filter(s => s.motion && scenes.includes(s.id)).map(s => s.motion.html).join('\n'), used = f.pieces.filter(p => body.includes(`"${p.name}"`) || body.includes(`'${p.name}'`))
  if (!used.length) throw new Error('Nothing in this one was filmed. It is type and layout.')
  const was = used.map(p => [p, p.run && p.seconds]); step(id, { doing: 'lift', say: 'Filming it again' })
  const r = await lift(id, used.map(p => ({ name: p.name, what: p.what, steps: p.steps, run: p.run, hold: p.hold, view: p.view })))
  if (r.problems.length) throw new Error(r.problems.join('. '))
  // footage that came out a different length was timed for the old one: said, for the director to retime
  const now = Store.get(id), moved = was.filter(([p, s]) => s && Math.abs((now.pieces.find(x => x.name === p.name) || {}).seconds - s) > 1.2).map(([p]) => p.name)
  return { parts: r.pieces.length, moved }
})
/** One chapter as a film of its own: its scenes, with music written to them, as a clip to post. */
const chapter = (id, at) => working(id, 'cut', async job => {
  await voices(id, job)
  const f = Store.get(id), c = Doc.chapters(f)[at]; if (!c) throw new Error('There is no such chapter.')
  const dir = Store.dirOf(id), out = path.join(dir, 'clips', `${Store.safeName(c.name || f.name)}.mp4`); fs.mkdirSync(path.dirname(out), { recursive: true })
  step(id, { doing: 'cut', scene: null, stepAt: null, done: 0, of: 100, say: `Making ${c.name || 'the clip'}` })
  const r = await Motion.make({ ...f, scenes: f.scenes.filter(s => c.scenes.includes(s.id)) }, dir, out, { alone: true, on: p => step(id, p.say ? { say: p.say, done: 97 } : { done: Math.round(p.done * 95) }) })
  return { file: out, seconds: r.seconds, name: c.name }
})
/** The film for the live stage, once it is known to draw. */
// The pictures of the scenes, and the one that stands for the film: said to the page only when they changed
function pictured(id, got) {
  const first = Object.values(got)[Math.min(1, Object.keys(got).length - 1)] || null, f = Store.get(id)
  if (f.poster === first && f.scenes.every(s => !got[s.id] || s.still === got[s.id])) return
  Store.change(id, x => { for (const s of x.scenes) if (got[s.id]) s.still = got[s.id]; x.poster = first; return x }, { quiet: true, why: 'pictured' })
}
// A film opened after its pictures went out of date gets new ones
const unpictured = f => Doc.composed(f) && f.scenes.some(s => s.motion && !(s.still && fs.existsSync(s.still)))
async function stage(id) { const f = Store.get(id); pictured(id, await Motion.stills(f, Store.dirOf(id))); return { film: Motion.build(f), key: Doc.cutKey(f) + f.pieces.map(p => p.at).join() } }

// Stills for the page, made again a moment after the last change, one film at a time
const waiting = new Map()
function picture(id) {
  clearTimeout(waiting.get(id))
  waiting.set(id, setTimeout(async () => {
    waiting.delete(id)
    try {
      const f = Store.get(id); if (!Doc.composed(f) || !f.scenes.length) return
      if (jobs.get(id)) return picture(id)
      pictured(id, await Motion.stills(f, Store.dirOf(id)))
    } catch (e) { console.error('[film] stills:', e.message) }
  }, 1200))
}
Store.onChange((f, why) => { if (Doc.composed(f) && !['pictured', 'gathered parts', 'cut', 'read'].includes(why)) picture(f.id) })
// The length is the person's choice, so a film that has wandered from it says so first
const offLength = f => { const n = Doc.totalSeconds(f), want = f.brief.seconds; return !want || Math.abs(n - want) <= Math.max(2, want * 0.12) ? [] : [{ level: 'error', say: `This runs ${Math.round(n)} seconds and the person asked for ${want}. ${n > want ? 'Take scenes out until what is left has the room it needs' : 'Give what is there more room, or tell more of it'}.` }] }
const see = (id, o) => { const f = Store.get(id); if (!f.scenes.some(s => s.motion)) throw new Error('There is nothing composed to look at yet.'); return Motion.sheet(f, Store.dirOf(id), o).then(r => { const j = likely(f); return { ...r, notes: [...offLength(f), ...j.notes, ...r.notes], near: j.near.slice(0, 3) } }) }
const refreshPictures = id => { if (!waiting.has(id) && unpictured(Store.get(id))) picture(id) }
// Held against the person's other launch films, newest first, and against the usual one
const others = id => Store.list().filter(x => x.kind !== 'walk' && x.id !== id && x.scenes).slice(0, 14).map(x => { try { return Store.get(x.id) } catch { return null } }).filter(Boolean)
const likely = f => Direction.judge(f, others(f.id))

async function drawInto(id, job) {
  // a demo's lines are spoken first: how long each one takes is how long its scene stays
  if (Store.get(id).kind === 'demo') { const bad = await voices(id, job); if (bad) throw new Error(bad) }
  const film = Store.get(id), dir = Store.dirOf(id), key = Doc.cutKey(film), out = path.join(dir, `${Store.safeName(film.name)}.mp4`)
  if (!film.scenes.length) throw new Error('There is nothing composed yet.')
  step(id, { doing: 'cut', scene: null, stepAt: null, done: 0, of: 100, say: 'Drawing the film' })
  let last = 0, r
  try {
    r = await Motion.make(film, dir, out, { on: p => { if (p.say) return step(id, { say: p.say, scene: null, done: 97 }); const n = Math.round(p.done * 95); if (n !== last || p.shot !== job.scene) { last = n; const s = film.scenes.find(x => x.id === p.shot); step(id, { done: n, scene: p.shot, say: (s && s.title) || 'Drawing the film' }) } } })
  } catch (e) { if (job.stop || e.stopped || e.cancelled) throw stopped(); throw e }
  live(job)
  const [width, height] = Cut.frame(film)
  Store.change(id, f => { for (const [i, sp] of r.spans.entries()) { const s = f.scenes.find(x => x.id === sp.id); if (s) s.drawn = { key: r.keys[i], file: Motion.segment(dir, film.scenes[i], film) } }
    f.cut = { file: out, seconds: r.seconds, spans: r.spans, key, at: Date.now(), width, height }; f.notes = r.notes.map(n => ({ scene: n.shot || n.scene || null, say: n.say, ...(n.fix ? { fix: n.fix } : {}), ...(n.phone ? { phone: true } : {}) })); return f }, { quiet: true, why: 'cut' })
  return { file: out, seconds: r.seconds, notes: Store.get(id).notes }
}

async function rehearse(id, steps, from) {
  const file = path.join(Store.dirOf(id), 'takes', `try-${Date.now().toString(36)}.jpg`)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const clean = [], problems = []
  for (const s of steps || []) { const c = Doc.cleanStep(typeof s === 'string' ? Doc.readStep(s) || { do: s } : s); if (c.error) problems.push(c.error); else { delete c.step.allowed; clean.push(c.step) } }
  if (problems.length) throw new Error(problems.join('. '))
  const r = await Set_.rehearse(Store.get(id), clean, { file, from })
  setTimeout(() => { try { fs.unlinkSync(file) } catch {} }, 120000)
  return r
}

/**
 * A first script with nobody writing it: the page's own headline, its own sections, and
 * where to go. A film to look at in a minute, for anyone with no agent on this Mac.
 */
async function tour(id) {
  return working(id, 'write', async () => {
    step(id, { say: 'Reading the page' })
    const r = await look(id), film = Store.get(id), name = film.product.name || 'This'
    const heads = r.headings.filter(h => h.level <= 3 && h.text.length > 3 && h.text.length < 90), top = heads[0]
    const rest = heads.slice(1).filter((h, i, a) => a.findIndex(x => x.text === h.text) === i && h.at === 'scroll').slice(0, 3)
    const line = t => { const s = t.replace(/\s+/g, ' ').trim(); return /[.!?]$/.test(s) ? s : s + '.' }
    const host = new URL(film.product.url).host.replace(/^www\./, '')
    const scenes = [
      { kind: 'card', title: 'Opening', card: { headline: name, sub: film.product.about.slice(0, 110) }, say: '' },
      { title: 'First look', say: top ? line(top.text) : `This is ${name}.`, show: 'the top of the page', steps: [{ do: 'open' }], shot: 'push', focus: top ? top.text : null },
      ...rest.map(h => ({ title: h.text.slice(0, 40), say: line(h.text), show: h.text, steps: [{ do: 'scroll', to: h.text }], shot: 'push', focus: h.text })),
      { kind: 'card', title: 'Close', card: { headline: name, sub: /^(localhost|127|\d)/.test(host) ? '' : host }, say: '', join: 'dissolve' },
    ]
    Store.change(id, f => Doc.write(f, scenes, { replace: true }).film, { why: 'wrote a first script' })
    return view(id)
  })
}

// ── shooting ───────────────────────────────────────────────────────────────
const canShoot = (s, f) => s.kind === 'screen' && s.by === 'fetch' && ['written', 'changed', 'failed'].includes(Doc.stateOf(s, f))

async function voices(id, job) {
  let trouble = null
  for (const s of Store.get(id).scenes) {
    live(job)
    const f = Store.get(id), now = f.scenes.find(x => x.id === s.id)
    if (!now || Voice.current(f, now) || (now.take && now.take.spoken)) continue
    step(id, { say: 'Reading the lines', scene: s.id })
    try { const v = await Voice.speak(f, now, Store.dirOf(id)); put(id, s.id, { voice: v }) } catch (e) { trouble = e.message }
  }
  return trouble
}

async function shootInto(id, ids, job) {
  const failed = []
  step(id, { doing: 'shoot', done: 0, of: ids.length })
  await voices(id, job)
  let broke = null, n = 0
  for (const sid of ids) {
    live(job)
    const film = Store.get(id), i = film.scenes.findIndex(s => s.id === sid), scene = film.scenes[i]
    if (!scene) continue
    // A scene that carries on from one that broke has nowhere to stand
    if (broke && !(scene.steps[0] && scene.steps[0].do === 'open')) {
      put(id, sid, { take: { file: null, failed: { step: -1, why: `It carries on from ${broke}, which has to work first.`, where: 'before' }, at: Date.now(), key: Doc.shootKey(scene, film) } })
      step(id, { done: ++n }); continue
    }
    broke = null
    step(id, { scene: sid, say: scene.title || scene.say || 'Shooting', stepAt: null })
    const v = scene.voice && Voice.current(film, scene) ? scene.voice.seconds : Doc.speakTime(scene.say)
    let take
    try {
      take = await Set_.shoot(film, sid, { dir: Store.dirOf(id), seconds: v ? v + Cut.LEAD + 0.3 : 0, onStep: s => step(id, { stepAt: s.step, say: s.say }) })
    } catch (e) { if (e.stopped) throw stopped(); throw e }
    if (take.failed) { broke = sid; failed.push({ scene: sid, ...take.failed, near: take.near }) }
    Store.change(id, f => {
      const s = f.scenes.find(x => x.id === sid)
      if (!s) return f
      if (take.file) s.takes = [...s.takes, take].slice(-12)
      s.take = take; s.trim = take.file ? null : s.trim
      return f
    }, { quiet: true })
    step(id, { done: ++n })
  }
  return failed
}

/** Shoot scenes: the ones named, or every one that is not shot as written. */
const shoot = (id, ids) => working(id, 'shoot', async job => {
  const f = Store.get(id), want = ids && ids.length ? f.scenes.filter(s => ids.includes(s.id) && s.kind === 'screen' && s.by === 'fetch') : f.scenes.filter(s => canShoot(s, f))
  const failed = await shootInto(id, want.map(s => s.id), job)
  return { shot: want.length - failed.length, failed }
})

// ── the cut ────────────────────────────────────────────────────────────────
async function cutInto(id, job) {
  if (Doc.composed(Store.get(id))) return drawInto(id, job)
  noticeHands(id)
  step(id, { doing: 'cut', scene: null, stepAt: null, done: 0, of: Store.get(id).scenes.length + 1, say: 'Reading the lines' })
  const quiet = await voices(id, job)
  const film = Store.get(id), dir = Store.dirOf(id), key = Doc.cutKey(film), parts = []
  if (!film.scenes.length) throw new Error('There is no script yet.')
  const missing = film.scenes.filter(s => s.kind === 'screen' && !(s.take && s.take.file))
  if (missing.length) throw new Error(`${missing.map(s => s.id).join(', ')} still ${missing.length === 1 ? 'has' : 'have'} to be shot.`)
  for (const s of film.scenes) {
    live(job)
    job.jobId = `film:${id}:${Date.now()}`
    step(id, { scene: s.id, say: s.title || (s.card && s.card.headline) || s.say })
    try { parts.push({ ...await Cut.part(film, s, dir, { jobId: job.jobId }), scene: s }) } catch (e) { if (job.stop || e.cancelled) throw stopped(); throw e }
    step(id, { done: parts.length })
  }
  live(job)
  step(id, { scene: null, say: 'Joining the scenes' })
  const out = path.join(dir, `${Store.safeName(film.name)}.mp4`)
  let c
  try { c = await Cut.join(film, parts, out, { jobId: job.jobId }) } catch (e) { if (job.stop || e.cancelled) throw stopped(); throw e }
  const notes = await Check.film(film, c, { voice: quiet }).catch(() => [])
  Store.change(id, f => { f.cut = { ...c, key, at: Date.now(), width: Cut.frame(film)[0], height: Cut.frame(film)[1] }; f.notes = notes; return f }, { quiet: true, why: 'cut' })
  return { file: out, seconds: c.seconds, notes }
}
const cut = id => working(id, 'cut', job => cutInto(id, job))

/**
 * Take the film as far as it can go on its own. Resolves with why it stopped:
 * done, write (no script), record (a scene of yours), stuck (a step that needs you).
 */
const go = (id, { mend = true } = {}) => working(id, 'shoot', async job => {
  if (!Store.get(id).scenes.length) return { stopped: 'write' }
  if (Doc.composed(Store.get(id))) { if (Doc.nextStep(Store.get(id)).do === 'cut') await drawInto(id, job); return { stopped: 'done', cut: Store.get(id).cut } }
  let failed = []
  for (let round = 0; round < 3; round++) {
    const f = Store.get(id), want = f.scenes.filter(s => canShoot(s, f)).map(s => s.id)
    if (!want.length) { failed = []; break }
    failed = await shootInto(id, want, job)
    const mine = failed.filter(x => !x.ask && x.where !== 'before')
    if (!failed.length || !mend || !mine.length || round === 2 || !deps.crew || !deps.crew.ready()) break
    live(job)
    step(id, { doing: 'mend', scene: mine[0].scene, stepAt: null, say: 'Finding another way' })
    const before = JSON.stringify(Store.get(id).scenes.map(s => s.steps))
    await deps.crew.mend(id, mine)
    live(job)
    if (JSON.stringify(Store.get(id).scenes.map(s => s.steps)) === before) break        // it has no better idea
  }
  if (failed.length) return { stopped: 'stuck', failed }
  const next = Doc.nextStep(Store.get(id))
  if (next.do === 'record') return { stopped: 'record', scenes: next.scenes }
  if (next.do === 'cut') await cutInto(id, job)
  return { stopped: 'done', cut: Store.get(id).cut }
})

// ── what a person brings ───────────────────────────────────────────────────
/** A recording of theirs (just made, from the Library, or a file) as a scene's take. */
async function attach(id, sceneId, file, { spoken = null } = {}) {
  const meta = await proc.probeMeta(file)
  if (!meta.width) throw new Error('That file has no picture in it.')
  const s = Store.get(id).scenes.find(x => x.id === sceneId)
  if (!s) throw new Error(`There is no scene ${sceneId}.`)
  const n = (seq.get(id) || 0) + 1; seq.set(id, n)
  const dir = path.join(Store.dirOf(id), 'takes'), still = path.join(dir, `${sceneId}-you-${Date.now().toString(36)}.jpg`)
  fs.mkdirSync(dir, { recursive: true })
  await proc.run(proc.FFMPEG, ['-y', '-ss', String(Math.min(meta.duration * 0.6, meta.duration - 0.1)), '-i', file, '-frames:v', '1', '-vf', 'scale=1280:-2', still]).catch(() => {})
  const said = spoken == null ? !!meta.hasAudio && !!Doc.sayable(s.say) : spoken
  let cues = []
  let listened = false
  if (said) cues = await heard(file).then(c => { listened = true; return c }).catch(e => { console.error('[film] listening:', e.message); return [] })
  // held to the scene it was for, before anybody builds on it
  const c = await Take.read(s, { file, cues, listened }).catch(e => { console.error('[film] take:', e.message); return null })
  Store.change(id, f => {
    const x = f.scenes.find(y => y.id === sceneId)
    x.by = 'you'
    x.take = { file, seconds: +meta.duration.toFixed(2), width: meta.width, height: meta.height, at: Date.now(), key: null, still: fs.existsSync(still) ? still : null, events: [], focus: null, spoken: said && !(listened && !cues.length), cues, check: c && { trim: c.trim, notes: c.notes, heard: c.heard, looked: false } }
    x.take.key = Doc.shootKey(x, f); x.takes = [...x.takes, x.take].slice(-12); x.trim = c ? c.trim : null; x.hand = null
    return f
  }, { quiet: true })
  if (deps.crew && deps.crew.eye) deps.crew.eye(id, sceneId).catch(e => console.error('[film] eye:', e.message))
  return view(id)
}
async function heard(file) {
  const r = await proc.transcribe(file, {})
  const srt = r && (r.srt || r.path)
  return srt && fs.existsSync(srt) ? parseSrt(fs.readFileSync(srt, 'utf8')) : []
}
function parseSrt(t) {
  const at = s => { const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(s); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : 0 }
  return t.split(/\r?\n\r?\n/).map(b => { const l = b.trim().split(/\r?\n/), i = l.findIndex(x => x.includes('-->')); if (i < 0) return null
    const [a, z] = l[i].split('-->'); return { start: at(a), end: at(z), text: l.slice(i + 1).join(' ').trim() } }).filter(c => c && c.text)
}
async function keepLine(id, sceneId, bytes) {
  const s = Store.get(id).scenes.find(x => x.id === sceneId)
  const v = await Voice.keep(s, Store.dirOf(id), Buffer.from(bytes))
  Store.change(id, f => { f.scenes.find(x => x.id === sceneId).voice = v; return f }, { quiet: true })
  return view(id)
}
function useTake(id, sceneId, at) {
  Store.change(id, f => { const s = f.scenes.find(x => x.id === sceneId), t = s && s.takes.find(x => x.at === at); if (t) { s.take = { ...t, key: Doc.shootKey(s, f) }; if (t.check) s.trim = t.check.trim } return f }, { quiet: true })
  return view(id)
}

/** What the person made of what was said about their take. */
function settle(id, sceneId, how) {
  Store.change(id, f => { const s = f.scenes.find(x => x.id === sceneId), t = s && s.take; if (!t || !t.check) return f
    if (how === 'words' && t.check.heard) s.say = Doc.sayable(t.check.heard)
    if (how === 'voice') { t.spoken = false; t.cues = [] }
    t.check = { ...t.check, notes: how === 'keep' ? [] : t.check.notes.filter(n => n.does !== how) }
    s.takes = s.takes.map(x => (x.at === t.at ? { ...x, spoken: t.spoken, cues: t.cues, check: t.check } : x))
    return f }, { why: 'settled a take' })
  return view(id)
}

/** The same film in another shape. Shot again for it, not cropped to it. */
function reshape(id, aspect) {
  const from = Store.get(id), word = { '16:9': 'wide', '1:1': 'square', '9:16': 'tall' }[aspect]
  const made = Store.create({ kind: from.kind, name: `${from.name.replace(/, (wide|square|tall)$/, '')}, ${word}`, ask: from.brief.ask })
  Store.change(made.id, f => ({ ...from, shapeOf: from.shapeOf || from.id, id: f.id, name: f.name, created: f.created, aspect, cut: null, notes: [], rev: 1,
    scenes: from.scenes.map(s => ({ ...s, take: s.by === 'you' ? s.take : null, takes: s.by === 'you' ? s.takes : [], hand: null })) }), { quiet: true })
  return made.id
}

/**
 * A new film that starts from what is known already. `like` keeps another film's look for a
 * new story; `unlike` is the same product and the same ask, taken somewhere else.
 */
function another(id, { ask = null } = {}) {
  const from = Store.get(id), base = (from.product.name || from.name).replace(/ · .*$/, ''), made = Store.create({ kind: from.kind === 'demo' ? 'demo' : 'launch', name: `${base} · another direction`, ask: from.brief.ask }), dir = path.join(Store.dirOf(made.id), 'pieces')
  fs.mkdirSync(dir, { recursive: true })
  // the parts are the product's and hold good; each film keeps its own copy
  const pieces = from.pieces.map(p => { const o = { ...p }; for (const k of ['file', 'pic']) if (p[k] && fs.existsSync(p[k])) { o[k] = path.join(dir, path.basename(p[k])); fs.copyFileSync(p[k], o[k], fs.constants.COPYFILE_FICLONE) } for (const x of p.run ? fs.readdirSync(path.dirname(p.file)) : []) if (x.startsWith(`${p.name}-`) && /^[a-z0-9]+\.roll$/.test(x.slice(p.name.length + 1))) fs.cpSync(path.join(path.dirname(p.file), x), path.join(dir, x), { recursive: true, mode: fs.constants.COPYFILE_FICLONE }); return o })
  Facts.carry(Store.dirOf(id), Store.dirOf(made.id))
  Store.change(made.id, f => ({ ...f, aspect: from.aspect, product: from.product, pieces, features: from.features || [], chosen: !!from.chosen, voice: from.voice, captions: from.captions, brief: { ...from.brief, ...(ask ? { ask } : {}), like: null, unlike: [from.id, ...(from.brief.unlike || [])].slice(0, 4) } }), { quiet: true })
  return made.id
}
/** Give a new film the look of one there is: everything but its story. */
function follow(id, like) {
  const from = Store.get(like); if (!from.direction) throw new Error('That film has no direction to follow.')
  const { idea, structure, from: _f, ...look } = from.direction
  Store.change(id, f => ({ ...f, bpm: from.bpm, mood: from.mood, direction: look, brief: { ...f.brief, like } }), { quiet: true })
}

/** One scene in the full editor, with everything the cut worked out already in it. */
function byHand(id, sceneId) {
  const film = Store.get(id), s = film.scenes.find(x => x.id === sceneId)
  if (!s || !s.take || !s.take.file) throw new Error('Shoot this scene first.')
  if (!s.hand) { proc.writeDoc(s.take.file, Cut.editOf(film, s).doc); put(id, sceneId, { hand: { at: Date.now() } }) }
  return s.take.file
}

// Saved again in the full editor since the cut last looked: its picture is out of date
function noticeHands(id) {
  for (const s of Store.get(id).scenes) {
    if (!s.hand || !s.take || !s.take.file) continue
    let at = 0
    try { at = Math.round(fs.statSync(proc.sidecarIn(s.take.file, '.fetchdoc.json')).mtimeMs) } catch {}
    if (at && at !== s.hand.saved) put(id, s.id, { hand: { ...s.hand, saved: at } })
  }
}
/** The whole film's captions as a file, on the film's own clock. */
function srt(id) {
  const f = Store.get(id), t = s => { const ms = Math.round(s * 1000), p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}` }
  let n = 0
  return f.cut.spans.flatMap(sp => { const s = f.scenes.find(x => x.id === sp.id); if (!s || !Doc.sayable(s.say)) return []
    return Voice.captions(s, s.voice ? s.voice.seconds : Doc.speakTime(s.say), f.kind === 'demo' ? Doc.LINE_IN : Cut.LEAD).map(c => `${++n}\n${t(sp.start + c.start)} --> ${t(Math.min(sp.end, sp.start + c.end))}\n${c.text}\n`) }).join('\n')
}

module.exports = { settle, refreshPictures, another, follow, others, likely, noticeHands, srt, setUp, view, list, look, lift, relift, refilm, chapter, stage, see, rehearse, tour, shoot, cut, go, stop, attach, keepLine, useTake, reshape, byHand, tell, parseSrt, busy: id => jobs.get(id) || null, anyBusy: () => jobs.size > 0 }
