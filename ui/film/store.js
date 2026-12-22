// Films on disk: <save folder>/Films/<name>/film.json, with the footage beside it.
//
//   film.json          the script and what it has produced
//   takes/             every take of every scene, never overwritten
//   voice/ parts/      narration and finished scenes, both made again if deleted
//   <name>.mp4         the finished film
//
// A folder with no Original in it is not a take folder (processor.js listRecordings), so
// neither the Library nor an older Fetch mistakes a film for a recording.

const fs = require('fs')
const path = require('path')
const Doc = require('./doc')

const KEEP = 60
let rootFn = null
const undo = new Map()          // id -> { past: [json], future: [json] }
const live = new Map()          // id -> { dir, film }
const watchers = new Set()

const setRoot = fn => { rootFn = fn }
const root = () => { const d = path.join(rootFn(), 'Films'); fs.mkdirSync(d, { recursive: true }); return d }
const onChange = fn => { watchers.add(fn); return () => watchers.delete(fn) }
const tell = (film, why) => { for (const fn of watchers) { try { fn(film, why) } catch (e) { console.error('[film]', e.message) } } }

const safeName = s => String(s || '').replace(/[/:\\\0-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^\.+/, '').trim().slice(0, 70) || 'Untitled film'
function freeDir(name, own = null) {
  const base = path.join(root(), safeName(name))
  let d = base
  for (let n = 2; fs.existsSync(d) && d !== own; n++) d = `${base} ${n}`
  return d
}

function readDir(dir) {
  try { return Doc.normalize(JSON.parse(fs.readFileSync(path.join(dir, 'film.json'), 'utf8'))) } catch { return null }
}
function scan() {
  for (const d of fs.readdirSync(root(), { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith('.')) continue
    const dir = path.join(root(), d.name)
    if ([...live.values()].some(x => x.dir === dir)) continue
    const film = readDir(dir)
    if (film) live.set(film.id, { dir, film })
  }
  for (const [id, x] of live) if (!fs.existsSync(path.join(x.dir, 'film.json'))) live.delete(id)
}

function save(id) {
  const x = live.get(id)
  fs.mkdirSync(x.dir, { recursive: true })
  // written beside and moved in, so a crash mid-write never costs the script
  const tmp = path.join(x.dir, '.film.json.tmp')
  fs.writeFileSync(tmp, JSON.stringify(x.film, null, 2))
  fs.renameSync(tmp, path.join(x.dir, 'film.json'))
}

function list() {
  scan()
  return [...live.values()].map(({ dir, film }) => ({ id: film.id, name: film.name, updated: film.updated, scenes: film.scenes.length,
    seconds: Doc.totalSeconds(film), next: Doc.nextStep(film), poster: posterOf(dir, film), aspect: film.aspect, kind: film.kind, direction: (film.direction && film.direction.idea && film.direction.name) || null,
    host: film.brief.host || null, source: (film.product.source && film.product.source.path) || null }))
    .sort((a, b) => b.updated - a.updated)
}
// Every word in every film, for finding one by something it says
const words = () => { scan(); return [...live.values()].map(({ film }) => ({ id: film.id, ask: film.brief.ask || '', scenes: film.scenes.map((s, i) => ({ id: s.id, at: i, title: s.title || '', still: s.still || (s.take && s.take.still) || null,
  say: s.motion ? Object.values(s.motion.words || {}).join(' ').replace(/\*/g, '') : [s.card && s.card.headline, s.say].filter(Boolean).join('. '), show: s.show || '' })) })) }
function posterOf(dir, film) {
  const m = film.kind !== 'walk' && film.poster; if (m && fs.existsSync(m)) return m
  const s = film.scenes.find(x => x.take && x.take.still && fs.existsSync(x.take.still))
  if (s) return s.take.still
  const p = film.product && film.product.picture; return p && fs.existsSync(p) ? p : null
}

function create(o = {}) {
  const film = Doc.blank({ ...o, now: Date.now() })
  const dir = freeDir(film.name)
  live.set(film.id, { dir, film })
  save(film.id); tell(film, 'created')
  return film
}
function entry(id) {
  if (!live.has(id)) scan()
  const x = live.get(id)
  if (!x) throw new Error(`There is no film ${id}. Ask for the list of films first.`)
  return x
}
const get = id => entry(id).film
const dirOf = id => entry(id).dir

/**
 * Change a film. fn takes the film and returns the next one. A change the person or an
 * agent made can be undone; what a shoot or a cut writes down (quiet) cannot, because
 * undoing a script edit must never throw footage away.
 */
function change(id, fn, { quiet = false, why = 'edited' } = {}) {
  const x = entry(id)
  const before = JSON.stringify(x.film)
  const next = fn(JSON.parse(before))
  if (!next || JSON.stringify(next) === before) return x.film
  if (!quiet) {
    const u = undo.get(id) || { past: [], future: [] }
    u.past.push(before); if (u.past.length > KEEP) u.past.shift()
    u.future = []
    undo.set(id, u)
  }
  x.film = { ...next, updated: Date.now(), rev: (x.film.rev || 0) + 1 }
  if (safeName(x.film.name) !== safeName(JSON.parse(before).name)) rename(x)
  save(id); tell(x.film, why)
  return x.film
}

// Footage paths are absolute inside the film, so they move with the folder.
function rename(x) {
  const to = freeDir(x.film.name, x.dir)
  if (to === x.dir) return
  const from = x.dir
  fs.renameSync(from, to)
  carried(x, from, to)
}
function carried(x, from, to) {
  x.dir = to
  const at = v => typeof v === 'string' && v.startsWith(from + path.sep) ? to + v.slice(from.length) : v
  const walk = o => { if (Array.isArray(o)) return o.map(walk); if (o && typeof o === 'object') { const n = {}; for (const k in o) n[k] = walk(o[k]); return n } return at(o) }
  x.film = walk(x.film)
  const u = undo.get(x.film.id)
  if (u) for (const k of ['past', 'future']) u[k] = u[k].map(j => JSON.stringify(walk(JSON.parse(j))))
}

// Undo moves the words and settings back and leaves footage, voice and the cut as they
// are now, scene by scene. stateOf then says which takes no longer match.
const MADE = ['take', 'takes', 'voice', 'drawn']
function step(id, from, to) {
  const x = entry(id), u = undo.get(id)
  if (!u || !u[from].length) return x.film
  u[to].push(JSON.stringify(x.film))
  const back = JSON.parse(u[from].pop())
  const now = new Map(x.film.scenes.map(s => [s.id, s]))
  for (const s of back.scenes) if (now.has(s.id)) for (const k of MADE) s[k] = now.get(s.id)[k]
  x.film = { ...back, cut: x.film.cut, pieces: x.film.pieces, updated: Date.now(), rev: (x.film.rev || 0) + 1 }
  if (safeName(back.name) !== path.basename(x.dir).replace(/ \d+$/, '')) rename(x)
  save(id); tell(x.film, 'undone')
  return x.film
}
const back = id => step(id, 'past', 'future')
const forward = id => step(id, 'future', 'past')
const canUndo = id => { const u = undo.get(id); return { undo: !!(u && u.past.length), redo: !!(u && u.future.length) } }

// A film of its own with everything this one has. On this Mac's disk the footage is shared
// until one of them changes it, so a copy costs nothing.
function copy(id) {
  const x = entry(id), name = `${x.film.name.replace(/ copy( \d+)?$/, '')} copy`, to = freeDir(name)
  fs.cpSync(x.dir, to, { recursive: true, mode: fs.constants.COPYFILE_FICLONE })
  const y = { dir: x.dir, film: { ...JSON.parse(JSON.stringify(x.film)), id: Doc.blank({ now: Date.now() }).id, copyOf: x.film.copyOf || x.film.shapeOf || x.film.id, name: name + path.basename(to).slice(safeName(name).length), created: Date.now(), updated: Date.now(), rev: 1 } }
  carried(y, x.dir, to); live.set(y.film.id, y); save(y.film.id); tell(y.film, 'copied')
  return y.film.id
}
// Put aside, not gone: the folder waits under a name the list does not read, so Undo is a
// rename. What is still waiting when Fetch starts goes to the Mac's own Trash (ipc.js).
const ASIDE = '.gone-'
function aside(id) {
  const x = entry(id), to = path.join(root(), `${ASIDE}${id}`)
  fs.renameSync(x.dir, to); live.delete(id); undo.delete(id)
  return { at: to, from: x.dir }
}
function back_(at, from) {
  const film = readDir(at); if (!film) throw new Error('That film is not there any more.')
  const to = fs.existsSync(from) ? freeDir(film.name) : from
  fs.renameSync(at, to)
  const x = { dir: to, film }; if (to !== from) carried(x, from, to)
  live.set(film.id, x); if (to !== from) save(film.id); tell(film, 'put back')
}
const waiting = () => { try { return fs.readdirSync(root()).filter(n => n.startsWith(ASIDE)).map(n => path.join(root(), n)) } catch { return [] } }

const forget = id => { live.delete(id); undo.delete(id) }

module.exports = { words, copy, aside, putBack: back_, waiting, setRoot, root, onChange, list, create, get, dirOf, change, back, forward, canUndo, forget, safeName }
