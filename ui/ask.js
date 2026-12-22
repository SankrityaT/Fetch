// The one composer. Every place you say something to Biscuit uses this: a new film, a
// film's own page, Record, and the chat beside the editor.
//
// The box itself is Bussin UI's composer (ui/bussin, built from tools/bussin). This file
// gives it what only Fetch knows: the models the person's own CLIs can run, what @ can
// point at, words made from a voice on this Mac, and which copy of a product would be
// filmed. Each place says what it wants with mount() and hears back one plain message.
;(function () {
  'use strict'
  const { ipcRenderer, webUtils } = require('electron')
  const Chat = window.ChatRefs || require('./ui/chat-refs')
  const ids = { claude: 'anthropic', codex: 'openai' }, engineOf = { anthropic: 'claude', openai: 'codex' }

  // ── models ───────────────────────────────────────────────────────────────
  // One choice for the whole app, kept in prefs.chatModel. Picking here changes it
  // everywhere, and whatever runs next runs on it.
  const boxes = new Set()
  let catalogue = [], makers = []
  const saved = () => (window.modelPicker ? modelPicker.resolve(catalogue, window.prefs && window.prefs.chatModel) : null)
  async function models() {
    try { const on = await ipcRenderer.invoke('chat-engines') || []; catalogue = await ipcRenderer.invoke('chat-models', on.map(e => e.id)) || [] } catch { catalogue = [] }
    makers = catalogue.map(e => ({ id: ids[e.id] || e.id, name: e.label, access: 'plan', aka: e.id,
      models: e.models.map(m => ({ id: m.id, name: m.label, note: m.note || (e.default && e.default.model === m.id ? `Your ${e.label} default` : undefined), window: m.window || Infinity, effort: m.efforts && m.efforts.length ? m.efforts : undefined, start: m.defaultEffort || (e.default && m.efforts.includes(e.default.effort) ? e.default.effort : undefined), released: m.released })) }))
    for (const b of boxes) b.models()
  }
  function choose(c) {
    const e = catalogue.find(x => x.models.some(m => m.id === c.model)); if (!e) return
    window.savePrefs({ chatModel: { engine: e.id, model: c.model, effort: c.effort || null } })
    try { const l = [c.model, ...recent().filter(x => x !== c.model)].slice(0, 4); localStorage.setItem('ask.recent', JSON.stringify(l)) } catch {}
    window.dispatchEvent(new CustomEvent('fetch:model'))
    for (const b of boxes) b.models()
  }
  const recent = () => { try { return JSON.parse(localStorage.getItem('ask.recent')) || [] } catch { return [] } }
  window.addEventListener('prefs-changed', e => { if (e.detail && e.detail.chatModel) for (const b of boxes) b.models() })

  // ── what @ can point at ──────────────────────────────────────────────────
  // Read when a box is clicked into and kept for half a minute: walking three tools' folders
  // is not free, and nothing should be waited for once an @ is typed.
  const had = { at: 0, projects: [], recordings: [], films: [] }
  const list = (ch, d) => ipcRenderer.invoke(ch).then(r => r || d, () => d)
  async function warm() {
    if (Date.now() - had.at < 30000) return
    had.at = Date.now()
    const [p, r, f] = await Promise.all([list('list-projects', []), list('list-recordings', []), list('films-list', [])])
    Object.assign(had, { projects: Chat.normProjects(p), recordings: r, films: f })
    for (const b of boxes) b.refs()
  }
  const ago = t => { if (!t) return undefined; const m = (Date.now() - t) / 60000; return m < 60 ? `${Math.max(1, Math.round(m))}m` : m < 1440 ? `${Math.round(m / 60)}h` : m < 86400 ? `${Math.round(m / 1440)}d` : `${Math.round(m / 43200)}mo` }
  // Two things of one name can't both be written after an @, so the later one says where it is
  const once = l => { const n = new Set(); return l.map(x => { let name = x.name; if (n.has(name)) name = `${name} (${x.also || x.id.split('/').slice(-2)[0]})`; n.add(name); return { ...x, name } }) }
  function references(kinds, film) {
    const out = []
    for (const k of kinds) {
      if (k === 'scene' && film) for (const [i, s] of film.scenes.entries()) out.push({ id: `scene:${s.id}`, name: s.title || `Scene ${i + 1}`, icon: 'play', group: 'Scenes in this film', detail: s.say || Object.values((s.motion && s.motion.words) || {}).join(' ') || undefined, end: `${i + 1}`, also: s.id, data: { kind: 'scene', id: s.id } })
      if (k === 'project') for (const p of had.projects.slice().sort((a, b) => b.at - a.at)) out.push({ id: `project:${p.path}`, name: p.name, icon: 'folder', group: 'Projects', detail: [Chat.SOURCE[p.source], p.branch && p.branch.split('/').pop()].filter(Boolean).join(', '), aka: [p.repo, p.handle, ...p.aliases, p.branch].filter(Boolean).join(' '), end: ago(p.at), also: p.branch, data: Chat.tagFor(p) })
      if (k === 'film') for (const f of had.films) if (!film || f.id !== film.id) out.push({ id: `film:${f.id}`, name: f.name, icon: 'video', group: 'Films', detail: f.scenes ? `${f.scenes} scenes` : 'Not written yet', end: ago(f.updated), data: { kind: 'film', id: f.id, name: f.name } })
      if (k === 'recording') for (const r of had.recordings) { const still = Chat.isStill(r); out.push({ id: `file:${r.path}`, name: Chat.titleOf(r), icon: still ? 'image' : 'video', group: 'Recordings', detail: still ? 'Shot' : r.srt ? 'Transcribed' : 'Recording', end: ago(r.mtime), data: { name: r.name, path: r.path } }) }
    }
    return once(out)
  }

  const hear = async sound => { const r = await ipcRenderer.invoke('dictate', sound); return r && r.ok ? { text: r.text } : { error: (r && r.error) || 'Nothing was said.' } }
  // A picture copied from somewhere has no file, so it is given one
  async function where(f) {
    let p = ''; try { p = webUtils.getPathForFile(f) } catch {}
    return p || ipcRenderer.invoke('chat-attach-blob', { bytes: new Uint8Array(await f.arrayBuffer()), type: f.type })
  }

  function copied() {
    const { clipboard } = require('electron'), out = []
    try { for (const m of clipboard.read('NSFilenamesPboardType').matchAll(/<string>([^<]+)<\/string>/g)) out.push(m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')) } catch {}
    if (!out.length) try { const u = clipboard.read('public.file-url'); if (/^file:/.test(u)) out.push(require('url').fileURLToPath(u)) } catch {}
    return out.filter(f => { try { return require('fs').statSync(f).isFile() } catch { return false } })
  }
  const PICTURE = /\.(png|jpe?g|gif|webp|heic|tiff?|bmp|svg)$/i, MOVING = /\.(mov|mp4|webm|mkv|m4v)$/i, SOUND = /\.(m4a|mp3|wav|aac|flac|ogg)$/i
  function tile(f) {
    const n = require('fs').statSync(f).size, name = f.split('/').pop(), pic = PICTURE.test(name)
    return { id: `f${Math.random().toString(36).slice(2)}`, name, path: f, icon: pic ? 'image' : MOVING.test(name) ? 'video' : SOUND.test(name) ? 'sound' : 'file', detail: window.Fmt ? Fmt.bytes(n) : `${Math.round(n / 1024)} KB`, ...(pic ? { preview: require('url').pathToFileURL(f).href } : {}) }
  }

  // ── which product, and which copy of it ──────────────────────────────────
  const URLISH = /(?:^|\s)((?:https?:\/\/)?(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/\S*)?|https?:\/\/[^\s]+|(?:[a-z0-9-]+\.)+(?:com|app|dev|io|ai|co|org|net|so|xyz|sh|me|studio|design|tools|site|page|cloud|gg|fm|tv|us|uk|eu|in|de)(?:\/\S*)?)(?=[\s,;!?)]|\.(?:\s|$)|$)/i
  const addressIn = t => { const m = URLISH.exec(t || ''); if (!m) return null; const u = m[1].replace(/[.,;:!?)]+$/, ''); return /^https?:/.test(u) ? u : /^(localhost|127\.)/.test(u) ? `http://${u}` : `https://${u}` }

  /**
   * Puts a composer in an element.
   *
   * @param {HTMLElement} host
   * @param {object} o
   *   key          where its unsent words are kept between openings
   *   can          kinds @ points at, in order: 'scene' 'project' 'film' 'recording'
   *   product      true when naming a project or an address says what will be filmed
   *   onSend(m)    m = { text, now, mode, refs, files, words, source, about, attachments }
   *   the rest goes to the box as it is: placeholder, modes, places, commands, asks, doing, busy, onStop, finish
   */
  function mount(host, o) {
    const { key, can = ['project', 'recording'], product = false, onSend, onChange, ...own } = o
    const kept = () => { try { const d = JSON.parse(localStorage.getItem(`ask.${key}`)); return d && { text: d.text || '', mentions: d.mentions || [], mode: d.mode } } catch { return null } }
    const waiting = () => { try { return (key && JSON.parse(localStorage.getItem(`ask.${key}.line`))) || [] } catch { return [] } }
    const start = { mode: (own.modes && own.modes[0].id) || '', ...(key ? kept() : null) }
    if (own.modes && !own.modes.some(m => m.id === start.mode)) start.mode = own.modes[0].id
    let film = null, called = null, held = null, src = null, seen = null, asked = 0, off = null, saving = null

    const named = d => { const m = Bussin.split(d.text, d.mentions).map(p => p.ref).filter(r => r && r.data && r.data.kind === 'project').pop(); return { m, at: m ? m.data.path : addressIn(d.text) } }
    async function follow(d) {
      if (!product) return
      const { m, at } = named(d)
      if (at === seen || (at && at === off)) return
      if (!at) off = null
      seen = at; called = m ? m.name : null; const n = ++asked
      if (!at) { src = null; return ui.set({ source: null }) }
      // an address still being typed is not looked up letter by letter
      await new Promise(r => setTimeout(r, m ? 0 : 700)); if (n !== asked) return
      ui.set({ source: { icon: m ? 'folder' : 'web', name: m ? m.name : new URL(at).host, says: 'Looking for the current version', busy: true } })
      settle(await ipcRenderer.invoke('film-source', { at }), n)
    }
    function settle(r, n) {
      if (n !== asked) return
      src = r && r.ok ? r.value : null; if (src) held = { at: src.at, src }
      ui.set({ source: src ? { icon: src.icon, name: called || src.name, says: src.says, warn: src.warn || undefined, acts: src.acts, options: src.options, value: src.value } : r && r.error ? { icon: 'trouble', name: 'Not found', says: r.error } : null })
    }
    async function pickSource(id) {
      const n = ++asked, begin = /^start:/.test(id)
      ui.set({ source: { icon: 'run', name: called || src.name, says: begin ? 'Starting it. This can take a minute.' : 'Changing', busy: true } })
      const was = src, r = await (choosing = ipcRenderer.invoke('film-source', { at: src.at, pick: id })); choosing = null
      if (r && r.ok) held = { at: was.at, src: r.value }
      // it did not start: the product is still the one chosen, with the reason beside it
      settle(r && r.ok ? r : { ok: true, value: { ...was, warn: (r && r.error) || 'That did not work.' } }, n)
    }
    let choosing = null
    // Everything in the box as one message. A product still being looked for is waited for, so
    // a film is never started without knowing which copy it is of.
    async function gather(d = ui.box.draft(), now = false) {
      const used = Bussin.split(d.text, d.mentions).map(p => p.ref).filter(Boolean), at = product ? named(d).at : null
      const message = { text: d.text.trim(), now, mode: d.mode, refs: used.map(m => m.data).filter(Boolean), files: d.attachments.filter(a => a.path).map(a => a.path), words: d.attachments.filter(a => a.text !== undefined).map(a => a.text), about: d.about || null, attachments: d.attachments, source: src }
      // The box empties before its message is read, and emptying it forgets the product. What was
      // chosen for this one is therefore held apart, or a film is made of the copy they turned down.
      const mine = held && held.at === at ? held : null
      message.source = mine ? mine.src : null
      if (choosing) { await choosing; message.source = held && held.at === at ? held.src : message.source } else if (at && !mine) { const r = await ipcRenderer.invoke('film-source', { at }); message.source = r.ok ? r.value : null }
      if (message.source && product) { const { m } = named(d); if (m) message.source = { ...message.source, name: m.name } }
      return message
    }
    const forget = () => { off = null; held = null; seen = null; src = null; asked++; ui.set({ source: null }) }

    const ui = Bussin.composer(host, {
      finish: 'soft', icons: 'line', enter: 'send', ...own, start, line: waiting(),
      onLine: q => { if (key) try { q.length ? localStorage.setItem(`ask.${key}.line`, JSON.stringify(q.map(d => ({ ...d, attachments: d.attachments.map(({ preview, ...a }) => a) })))) : localStorage.removeItem(`ask.${key}.line`) } catch {} }, makers, recent: recent(), references: [], hear, where, source: null,
      pointAtFolder: (path, name) => point({ id: `project:${path}`, name, icon: 'folder', data: { kind: 'project', name, path, source: 'claude' } }),
      onSource: pickSource, onSourceOff: () => { off = seen; held = { at: seen, src: null }; src = null; asked++; ui.set({ source: null }) },
      onDraft: d => {
        const p = saved()
        if (d.model && (!p || d.model !== p.model || (d.effort || null) !== (p.effort || null))) choose(d)
        if (key) { clearTimeout(saving); saving = setTimeout(() => { try { localStorage.setItem(`ask.${key}`, JSON.stringify({ text: d.text, mentions: d.mentions, mode: d.mode })) } catch {} }, 300) }
        follow(d); if (onChange) onChange(d)
      },
      onSend: async (d, how) => { const m = await gather(d, how.now); forget(); return onSend(m) },
    })
    function point(r) {
      const d = ui.box.draft(), gap = d.text && !/\s$/.test(d.text) ? ' ' : ''
      ui.box.change({ mentions: [...d.mentions.filter(m => m.id !== r.id), r] }); ui.box.type(`${d.text}${gap}@${r.name} `)
    }
    const me = {
      set: p => ui.set(p), get draft() { return ui.box.draft() }, type: t => ui.box.type(t), change: p => ui.box.change(p), focus: () => ui.box.focus(), take: f => ui.box.take(f), point, gather,
      clear() { forget(); ui.box.change({ text: '', mentions: [], attachments: [] }) },
      models() { const p = saved(); ui.set({ makers, recent: recent() }); if (p) { const d = ui.box.draft(); if (d.model !== p.model || (d.effort || null) !== (p.effort || null)) ui.box.change({ model: p.model, effort: p.effort || undefined }) } },
      refs(f) { if (f !== undefined) film = f; ui.set({ references: references(can, film) }) },
      off() { boxes.delete(me); ui.off() },
    }
    boxes.add(me)
    // Files copied in Finder reach a page as nothing, or as a picture of their icon. The Mac
    // has their places, so they are read from there.
    host.addEventListener('paste', e => {
      const files = copied(); if (!files.length) return
      e.preventDefault(); e.stopPropagation()
      const d = ui.box.draft(); ui.box.change({ attachments: [...d.attachments, ...files.map(tile)] })
    }, true)
    host.addEventListener('focusin', warm)
    // coming back to the window is when a server has just been started, or a branch changed
    window.addEventListener('focus', () => { if (src && ui.box) ipcRenderer.invoke('film-source', { at: src.at, pick: src.value && !/^dir:/.test(src.value) ? src.value : null }).then(r => { if (src) settle(r, asked) }) })
    me.models(); me.refs(); if (start.text) follow(ui.box.draft())
    return me
  }

  window.Ask = { mount, models, warm, get catalogue() { return catalogue } }
  models(); setTimeout(warm, 1500)
})()
