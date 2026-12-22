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
    seconds: Doc.totalSeconds(film), next: Doc.nextStep(film), poster: posterOf(dir, film), aspect: film.aspect, kind: film.kind, direction: (film.direction && film.direction.idea && film.direction.name) || null }))
    .sort((a, b) => b.updated - a.updated)
}
function posterOf(dir, film) {
  const m = film.kind === 'launch' && film.poster; if (m && fs.existsSync(m)) return m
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

const forget = id => { live.delete(id); undo.delete(id) }

module.exports = { setRoot, root, onChange, list, create, get, dirOf, change, back, forward, canUndo, forget, safeName }
