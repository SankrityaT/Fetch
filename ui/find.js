// Command K: one search over everything in Fetch. Films by name or by any line in them,
// scenes, recordings and shots, the person's projects, and every command with its key.
// Renderer, after chat-refs.js. The search itself is Bussin's (ui/bussin); this brings what
// can be found and what Enter does with it.
;(function () {
  'use strict'
  const { ipcRenderer } = require('electron')
  const { pathToFileURL } = require('url')
  const Refs = window.ChatRefs, has = { films: [], words: [], recordings: [], projects: [] }, pic = new Map()
  const clock = s => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`
  const ago = t => { if (!t) return undefined; const m = (Date.now() - t) / 60000; return m < 60 ? `${Math.max(1, Math.round(m))} min` : m < 1440 ? `${Math.round(m / 60)} h` : m < 86400 ? `${Math.round(m / 1440)} d` : `${Math.round(m / 43200)} mo` }
  const fresh = t => (t ? Math.max(0, 1 - (Date.now() - t) / 6e9) : 0)
  const go = view => () => show(view), film = t => t.id.slice(5)

  // What Fetch can do, by the words someone would use for it
  const DO = [
    { name: 'New film', icon: 'add', keys: 'mod+N', words: 'make video launch demo walkthrough create', go: () => window.films.start() },
    { name: 'Record the screen', icon: 'video', keys: 'mod+1', words: 'capture camera mic take', go: go('record') },
    { name: 'Take a shot', icon: 'image', words: 'screenshot picture capture', go: () => { show('record'); document.querySelector('#shotBtn, [data-shot]')?.click() } },
    { name: 'Library', icon: 'tiles', keys: 'mod+2', words: 'recordings shots files', go: go('library') },
    { name: 'Activity', icon: 'history', keys: 'mod+4', words: 'log what happened agents', go: go('activity') },
    { name: 'Import a video', icon: 'upload', keys: 'mod+O', words: 'open file bring in', go: () => doImport() },
    { name: 'Settings', icon: 'tune', keys: 'mod+,', words: 'preferences options keys voice', go: go('settings') },
    { name: 'Fold the sidebar', icon: 'panel', keys: 'mod+\\', words: 'hide show menu', go: () => document.getElementById('sideFold').click() },
    { name: 'Ask Biscuit', icon: 'chat', keys: 'mod+J', words: 'chat agent help', go: () => window.toggleChat() },
  ]
  const KINDS = [
    { id: 'do', name: 'Do', one: 'command', icon: 'run', most: 4 },
    { id: 'film', name: 'Films', one: 'film', icon: 'video', most: 5, acts: [
      { id: 'open', name: 'Open', icon: 'play', go: t => window.films.open(film(t)) },
      { id: 'finder', name: 'Show in Finder', icon: 'folder', go: t => ipcRenderer.invoke('film-do', film(t), 'reveal') },
      { id: 'copy', name: 'Make a copy', icon: 'copy', go: t => window.films.copy(film(t)) }] },
    { id: 'scene', name: 'Scenes', one: 'scene', icon: 'slides', most: 4 },
    { id: 'recording', name: 'Recordings', one: 'recording', icon: 'video', most: 5, acts: [
      { id: 'edit', name: 'Edit', icon: 'edit', go: t => openInEditor(t.id.slice(5)) },
      { id: 'finder', name: 'Show in Finder', icon: 'folder', go: t => ipcRenderer.send('reveal', t.id.slice(5)) }] },
    { id: 'project', name: 'Projects', one: 'project', icon: 'folder', most: 4, acts: [
      { id: 'film', name: 'Make a film of it', icon: 'slides', go: t => window.films.start(has.projects.find(p => `proj:${p.path}` === t.id)) }] },
  ]

  function things() {
    pic.clear()
    const out = DO.map((d, i) => ({ id: `do:${i}`, kind: 'do', name: d.name, icon: d.icon, keys: d.keys, words: d.words, weight: 0.4, acts: [{ id: 'go', name: 'Go', icon: 'run', go: d.go }] }))
    const words = new Map(has.words.map(w => [w.id, w]))
    for (const f of has.films) {
      const w = words.get(f.id)
      if (f.poster) pic.set(`film:${f.id}`, `${pathToFileURL(f.poster).href}?v=${f.updated}`)
      out.push({ id: `film:${f.id}`, kind: 'film', name: f.name, note: [window.side.says(f).words, f.scenes ? clock(f.seconds) : ''].filter(Boolean).join(', '), text: w ? w.ask : '', words: f.kind === 'launch' ? 'launch film' : 'walkthrough demo', when: ago(f.updated), weight: 0.5 + fresh(f.updated) / 2 })
      if (w) for (const s of w.scenes) {
        const id = `scene:${f.id}:${s.id}`; if (s.still) pic.set(id, pathToFileURL(s.still).href)
        out.push({ id, kind: 'scene', name: s.title || s.say.slice(0, 60) || `Scene ${s.at + 1}`, note: f.name, text: [s.say, s.show].filter(Boolean).join('\n'), weight: fresh(f.updated) / 3, acts: [{ id: 'open', name: 'Go to it', icon: 'play', go: () => window.films.open(f.id, s.id) }] })
      }
    }
    for (const r of has.recordings) { const still = Refs.isStill(r); if (still) pic.set(`file:${r.path}`, pathToFileURL(r.path).href); else if (r.thumb) pic.set(`file:${r.path}`, pathToFileURL(r.thumb).href)
      out.push({ id: `file:${r.path}`, kind: 'recording', name: Refs.titleOf(r), note: still ? 'Shot' : 'Recording', icon: still ? 'image' : 'video', when: ago(r.mtime), weight: fresh(r.mtime) }) }
    for (const p of has.projects) out.push({ id: `proj:${p.path}`, kind: 'project', name: p.name, note: [Refs.SOURCE[p.source], p.branch && p.branch.split('/').pop()].filter(Boolean).join(', '), words: [p.repo, p.handle, ...p.aliases].filter(Boolean).join(' '), when: ago(p.at), weight: fresh(p.at) / 2 })
    return out
  }
  let sig = ''
  async function read() {
    const ask = (ch, d) => ipcRenderer.invoke(ch).then(r => r || d, () => d)
    const [films, words, recordings] = await Promise.all([ask('films-list', []), ask('film-words', []), ask('list-recordings', [])])
    Object.assign(has, { films, words, recordings }); put()
    has.projects = Refs.normProjects(await ask('list-projects', [])); put()
  }
  function put() {
    const now = JSON.stringify([has.films.map(f => [f.id, f.updated]), has.recordings.length, has.projects.length]); if (now === sig) return
    sig = now
    const all = things(), last = has.films.slice(0, 4).map(f => ({ id: `film:${f.id}` }))
    Bussin.search.set({
      things: all, kinds: KINDS, keys: 'mod+K', finish: 'soft', icons: 'line', hint: 'Find a film, a line in one, a recording or a command', label: 'Search everything',
      shelves: [...(last.length ? [{ id: 'last', name: 'Your films', things: last }] : []), { id: 'do', name: 'Do', things: DO.map((d, i) => ({ id: `do:${i}` })) }],
      pictureOf: t => pic.get(t.id), agent: { name: 'Biscuit' },
      onAsk: q => (/^films?$/.test(document.documentElement.dataset.view) ? window.films.talk(q) : window.toggleChat(true, q)),
    })
  }
  window.findAnything = () => {
    if (Bussin.search.shown) return Bussin.search.show(false)
    if (document.querySelector('.scrim')) return          // something is being asked; answer that first
    if (window.fetchCloseMenus) window.fetchCloseMenus()
    if (!sig) put()
    Bussin.search.show(true); read()
  }
})()
