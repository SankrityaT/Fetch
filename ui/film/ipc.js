// The studio's line to the film service. One channel, one list of verbs, and every answer
// is { ok, value } or { ok, error }, so a refusal reaches the page as a sentence.
// Main-process module.

const fs = require('fs')
const path = require('path')
const { app, ipcMain, dialog, shell, BrowserWindow, screen, clipboard, Notification } = require('electron')
const Doc = require('./doc')
const Store = require('./store')
const Set_ = require('./set')
const Service = require('./service')
const Voice = require('./voice')
const Crew = require('./crew')
const Facts = require('./facts')
const Source = require('./source')

let prompter = null

// Where a finished film goes: the person says, in the Mac's own window. A run from source can
// be given a folder instead, so the last step can be tested without taking somebody's screen.
async function saveTo(win, name) {
  const set = !app.isPackaged && process.env.FETCH_SAVE_TO
  if (set) return path.join(set, name)
  const r = await dialog.showSaveDialog(win, { title: 'Save the film', defaultPath: path.join(require('os').homedir(), 'Desktop', name) })
  return r.canceled ? null : r.filePath || null
}

module.exports = ({ getWindow, getPrefs, saveRoot }) => {
  const send = (ch, d) => { const w = getWindow(); if (w && !w.isDestroyed()) w.webContents.send(ch, d) }
  Store.setRoot(saveRoot)
  Service.setUp({ send, crew: Crew })
  Crew.setUp({ send, pick: () => getPrefs().chatModel || null })
  Store.onChange(() => send('films', null))

  const edit = (id, fn, why) => Store.change(id, f => Doc.settle(fn(f)), { why })
  const host = u => { try { return new URL(Set_.address(u)).host } catch { return null } }

  // Named again as the film was, so the Trash shows a name a person knows
  async function binned(at) {
    if (!at || !fs.existsSync(at)) return
    let to = at
    try { const n = Store.safeName(JSON.parse(fs.readFileSync(path.join(at, 'film.json'), 'utf8')).name), d = path.join(path.dirname(at), `.bin-${process.pid}-${Date.now()}`); fs.mkdirSync(d); to = path.join(d, n); fs.renameSync(at, to); await shell.trashItem(to); fs.rmdirSync(d) } catch (e) { console.error('[film]', e.message); if (fs.existsSync(at)) await shell.trashItem(at).catch(() => {}) }
  }
  setTimeout(() => Store.waiting().forEach(binned), 4000)

  // Making a film takes minutes and people go elsewhere. What came of it is said by the Mac
  // when Fetch is not in front, and in the window when another page is up.
  const ENDS = { done: ['It is finished', 'Watch it'], record: ['One scene is yours to film', 'Film it'], stuck: ['It needs you', 'Look'], written: ['It is written', 'Read it'] }
  function news(id, r, err) {
    if (err && err.stopped) return
    const end = err ? ['It stopped', 'Look'] : ENDS[r && r.stopped]; if (!end) return
    let name; try { name = Store.get(id).name } catch { return }
    const w = getWindow(), says = err ? err.message : end[0]
    send('film-news', { id, name, title: end[0], says: err ? err.message : '', go: end[1], bad: !!err })
    if (process.env.FETCH_BEHIND || !w || w.isDestroyed() || w.isFocused() || !Notification.isSupported()) return
    const n = new Notification({ title: name, body: says, silent: true })
    n.on('click', () => { if (w.isDestroyed()) return; w.show(); w.focus(); send('film-open', id) }); n.show()
  }
  const TOLD = new Set(['make', 'go', 'cut', 'shoot', 'tour'])

  const verbs = {
    get: id => { Service.noticeHands(id); Service.refreshPictures(id); Crew.send(id); return Service.view(id) },
    set(id, patch) {
      let problems = []
      edit(id, f => {
        const p = { ...patch }
        if (p.product && p.product.url) { p.product = { ...p.product, url: Set_.address(p.product.url) } }
        const r = Doc.set(f, p); problems = r.problems
        // an address the person typed is an address the set may open (ops.js mayOpen), and
        // another product's colours and picture do not carry over to it
        if (p.product && p.product.url) { const h = host(p.product.url); if (h !== r.film.brief.host) { r.film.product.colours = null; r.film.product.picture = null; r.film.product.font = null }; r.film.brief.host = h }
        return r.film
      }, 'set up')
      if (problems.length) throw new Error(problems.join('. '))
    },
    // a step that cannot be read costs nothing: the script stays as it was
    write(id, scenes, opts) {
      const r = Doc.write(Store.get(id), scenes, opts)
      if (r.problems.length) throw new Error(r.problems.map(p => p.replace(/^S\d+: /, '')).join('. '))
      edit(id, () => Facts.typed(r.film, scenes), 'wrote'); Crew.soon(id)
      return r.changed
    },
    remove: (id, s) => { edit(id, f => Doc.remove(f, s), 'took a scene out'); Crew.soon(id) },
    move: (id, s, to) => { edit(id, f => Doc.move(f, s, to), 'moved a scene'); Crew.soon(id) },
    allow(id, s, n) { edit(id, f => { const x = f.scenes.find(y => y.id === s); if (x && x.steps[n]) x.steps[n].allowed = true; return f }, 'allowed a step') },
    // Yes to one named thing Fetch stopped at, for this film. Only the person can say it.
    yes(id, on) { Store.change(id, f => { f.brief.yes = [...new Set([...(f.brief.yes || []), String(on).slice(0, 120)])]; f.asks = (f.asks || []).filter(a => a.on !== on); return f }, { why: 'said yes' }) },
    auto: (id, s) => { Store.change(id, f => { const x = f.scenes.find(y => y.id === s); if (x) x.hand = null; return f }) },
    undo: id => { Store.back(id) }, redo: id => { Store.forward(id) },
    go: id => Service.go(id), shoot: (id, s) => Service.shoot(id, s), cut: id => Service.cut(id), stop: id => Service.stop(id) || Crew.stop(id),
    stage: id => Service.stage(id), relift: id => Service.relift(id), refilm: (id, scenes) => Service.refilm(id, scenes),
    chapter: (id, at) => Service.chapter(id, at),
    async saveClip(id, at) { const r = await Service.chapter(id, at), to = await saveTo(getWindow(), `${Store.safeName(r.name || 'Clip')}.mp4`); if (!to) return null; fs.copyFileSync(r.file, to); return to },
    tour: id => Service.tour(id),
    async make(id, ask, whole, with_) {
      await Crew.write(id, ask, with_)
      return whole && Store.get(id).scenes.length ? Service.go(id) : { stopped: 'written' }
    },
    direct: id => Crew.direct(id),
    check: id => Crew.check(id),
    ask: (id, text, o) => Crew.ask(id, text, o),
    attach: (id, s, file) => Service.attach(id, s, file),
    async pickFile(id, s) {
      const r = await dialog.showOpenDialog(getWindow(), { title: 'Use a recording', properties: ['openFile'], filters: [{ name: 'Video', extensions: ['mov', 'mp4', 'webm', 'mkv', 'm4v'] }] })
      return r.canceled ? null : Service.attach(id, s, r.filePaths[0])
    },
    keepLine: (id, s, bytes) => Service.keepLine(id, s, bytes),
    speak: async (id, s) => { const f = Store.get(id), x = f.scenes.find(y => y.id === s), v = await Voice.speak(f, x, Store.dirOf(id)); Store.change(id, g => { g.scenes.find(y => y.id === s).voice = v; return g }, { quiet: true }); return v },
    useTake: (id, s, at) => Service.useTake(id, s, at),
    settle: (id, s, how) => Service.settle(id, s, how),
    byHand: (id, s) => Service.byHand(id, s),
    another: (id, o) => Service.another(id, o),
    reshape: (id, aspect) => Service.reshape(id, aspect),
    signIn: id => Set_.signIn(Store.get(id)),
    async export(id, what) {
      const v = Service.view(id)
      if (!v.cut || !fs.existsSync(v.cut.file)) throw new Error('Make the cut first.')
      const ext = what === 'srt' ? 'srt' : 'mp4'
      const to = await saveTo(getWindow(), `${Store.safeName(v.name)}.${ext}`); if (!to) return null
      if (ext === 'srt') fs.writeFileSync(to, Service.srt(id)); else fs.copyFileSync(v.cut.file, to)
      return to
    },
    reveal: id => { const v = Service.view(id); shell.showItemInFolder(v.cut && fs.existsSync(v.cut.file) ? v.cut.file : path.join(v.dir, 'film.json')) },
    // Out of the list at once, and in the Mac's Trash when the chance to undo is over
    trash(id) { if (Service.busy(id)) throw new Error('Stop it first.'); const x = Store.aside(id); send('films', null); return x },
    putBack: (id, x) => { Store.putBack(x.at, x.from) },
    trashed: (id, x) => binned(x.at),
    copy: id => Store.copy(id),
    twin(id, s) { let made = null; edit(id, f => { const r = Doc.twin(f, s); made = r.id; return r.film }, 'copied a scene'); if (!made) throw new Error('This film has as many scenes as it can hold.'); return made },
    copyScript: id => { const v = Service.view(id); clipboard.writeText(v.scenes.map(s => (s.kind === 'card' ? `[${s.card.headline}]${s.say ? `\n${s.say}` : ''}` : s.say)).filter(Boolean).join('\n\n')) },
    // the words, over everything, while a person films their own scene
    prompt(id, s) {
      const v = Service.view(id), i = v.scenes.findIndex(x => x.id === s), x = v.scenes[i]
      if (!prompter || prompter.isDestroyed()) {
        const a = screen.getPrimaryDisplay().workArea, w = 620, h = 210
        prompter = new BrowserWindow({ width: w, height: h, x: Math.round(a.x + (a.width - w) / 2), y: a.y + 10, frame: false, transparent: true, hasShadow: true, resizable: false, alwaysOnTop: true, focusable: false, skipTaskbar: true, show: false,
          webPreferences: { nodeIntegration: true, contextIsolation: false } })
        prompter.setAlwaysOnTop(true, 'screen-saver'); prompter.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
        prompter.setContentProtection(true)           // read it, never film it
        prompter.loadFile(path.join(__dirname, 'prompter.html'))
        prompter.webContents.once('did-finish-load', () => { prompter.webContents.send('line', card(v, i)); prompter.showInactive() })
      } else prompter.webContents.send('line', card(v, i))
      function card(f, n) { return { say: x.say, show: x.show, at: `Scene ${n + 1} of ${f.scenes.length}`, seconds: Math.round(Doc.speakTime(x.say)) } }
    },
    unprompt: () => { if (prompter && !prompter.isDestroyed()) prompter.destroy(); prompter = null },
  }

  ipcMain.handle('film-do', async (e, id, verb, ...args) => {
    try {
      if (!verbs[verb]) throw new Error(`Fetch does not know how to ${verb}.`)
      const value = await verbs[verb](id, ...args)
      if (TOLD.has(verb)) news(id, value)
      return { ok: true, value: value === undefined ? null : value }
    } catch (err) { if (TOLD.has(verb)) news(id, null, err); return { ok: false, error: err.message, stopped: !!err.stopped } }
  })
  ipcMain.handle('film-words', () => { try { return Store.words() } catch { return [] } })
  // Which copy of a product would be filmed, how recent it is, and what else it could be.
  // Looking only reads. A project is started when the person chooses the row that says so.
  ipcMain.handle('film-source', async (e, { at, pick } = {}) => {
    try {
      const go = /^start:(.+)$/.exec(pick || '')
      if (go) { const url = await Source.start(go[1]), port = new URL(url).port; return { ok: true, value: await Source.look({ at, pick: `run:${port}:${go[1]}` }) } }
      return { ok: true, value: await Source.look({ at, pick }) }
    } catch (err) { return { ok: false, error: err.message } }
  })
  ipcMain.handle('films-list', () => { try { return Service.list().map(f => ({ ...f, live: Crew.busy(f.id) })) } catch (e) { console.error('[film]', e.message); return [] } })
  ipcMain.handle('film-new', (e, o = {}) => {
    try {
      const from = o.source || null, url = o.url || (from && from.use && from.use.url) ? Set_.address(o.url || from.use.url) : null
      const film = Store.create({ name: o.name || (from && from.name) || (url ? host(url).replace(/^www\./, '') : 'Untitled film'), ask: o.ask || '', kind: o.kind || 'launch' })
      Store.change(film.id, f => { const r = Doc.set(f, { seconds: o.seconds || 45, aspect: o.aspect || '16:9', ...(url ? { product: { url } } : {}) }).film; if (url) r.brief.host = host(url); if (from) { r.product.name = r.product.name || from.name; r.product.source = from.source ? { ...from.source, seen: from.says } : null }; return r }, { quiet: true })
      if (o.like && (o.kind || 'launch') === 'launch') Service.follow(film.id, o.like)
      return { ok: true, value: film.id }
    } catch (err) { return { ok: false, error: err.message } }
  })
  ipcMain.handle('film-voices', () => Voice.list().catch(() => ({ mac: [], eleven: { connected: false, voices: [] } })))
  ipcMain.handle('film-crew', async () => { await require('../agent-connect').primeWhich(); const p = Crew.pick(); return p ? { engine: p.engine } : null })
  return { quit: () => { Source.quit(); Set_.closeStage(); if (prompter && !prompter.isDestroyed()) prompter.destroy() } }
}
