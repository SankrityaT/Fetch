// The studio: the list of films, the place a film starts, and a film's own page.
// Renderer. Everything it does goes through one channel (ui/film/ipc.js).
//
// The script is on the left and is the only thing you edit. The picture is on the right,
// with the crew under it. The strip along the bottom is the film's real length. There
// are no modes: one button at the top always says what the film needs next.
;(function () {
  'use strict'
  const { ipcRenderer, webUtils } = require('electron')
  const { pathToFileURL } = require('url')
  const $id = i => document.getElementById(i)
  const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const icon = (n, c = 'icon-sm') => `<svg class="${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`
  const clock = s => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`
  // an apostrophe is allowed in an address, and would end the quotes a style puts round it
  const url = (f, v) => (f ? `${pathToFileURL(f).href.replace(/'/g, '%27')}${v ? `?v=${v}` : ''}` : '')
  const say = (m, k, ms, more) => toast(esc(m), k, ms, more)

  const st = { list: [], id: null, film: null, at: null, showing: 'scene', talk: [], live: null, reading: false, crew: null, voices: null, peek: null, playing: false }
  const scene = () => st.film && st.film.scenes.find(s => s.id === st.at)
  const SHAPES = { '16:9': ['Wide', 16 / 9], '1:1': ['Square', 1], '9:16': ['Tall', 9 / 16] }
  const SHOTS = [['wide', 'Wide'], ['push', 'Move in'], ['close', 'Close'], ['proof', 'Lift out']]
  const KINDS = [['launch', 'Launch film', 'What it is and why it matters, in motion, with music.', 'slides'], ['demo', 'Product demo', 'Each feature shown properly, a chapter at a time.', 'read'], ['walk', 'Walkthrough', 'One path through it, filmed scene by scene, with a voice.', 'see']]
  const dog = pose => `./assets/mascot/${pose}.png`
  const LENGTHS = { launch: [15, 25, 35, 50], demo: [45, 60, 90, 150], walk: [30, 45, 60, 90] }
  const GROUNDS = [['silk', 'Silk'], ['waves', 'Waves'], ['beam', 'Light'], ['aura', 'Glow'], ['mesh', 'Haze'], ['studio', 'Studio'], ['dots', 'Dots'], ['paper', 'Paper'], ['ruled', 'Grid'], ['planes', 'Shapes'], ['stripes', 'Stripes'], ['halftone', 'Halftone'], ['contour', 'Map'], ['sky', 'Sky'], ['mosaic', 'Pixels'], ['own', 'Made for it']]
  const SAID = [['structure', 'Story'], ['pace', 'Pace'], ['camera', 'Camera'], ['turns', 'Changes'], ['type', 'Type'], ['colour', 'Colour'], ['place', 'Places'], ['sound', 'Sound'], ['sign', 'Its own move'], ['never', 'Never']]
  const MOODS = [['bright', 'Bright'], ['warm', 'Warm'], ['deep', 'Deep'], ['epic', 'Epic']]
  const launch = f => { const k = (f || st.film || {}).kind; return !!k && k !== 'walk' }        // composed, not filmed scene by scene
  const demo = f => (f || st.film || {}).kind === 'demo'
  const LOOKS = [['studio', 'Studio'], ['product', 'Its colours'], ['paper', 'Paper'], ['clean', 'Clean'], ['film', 'Film'], ['bare', 'Bare']]

  // What an agent says, with the little markdown it cannot help writing. Escaped first.
  function md(t) {
    const inline = x => esc(x).replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    return String(t || '').replace(/\s*\u2014\s*/g, ', ').trim().split(/\n\s*\n/).map(b => {
      const out = []; let list = null
      for (const l of b.split('\n')) {
        const m = /^\s*(?:[-*\u2022]|(\d+)[.)])\s+(.*)$/.exec(l)
        if (m) { if (!list) out.push(list = { tag: m[1] ? 'ol' : 'ul', items: [] }); list.items.push(m[2]) } else if (list && /^\s{2,}\S/.test(l)) list.items[list.items.length - 1] += ' ' + l.trim()
        else if (l.trim()) { list = null; out.push({ tag: 'p', items: [l.replace(/^#+\s*/, '')] }) }
      }
      return out.map(o => (o.tag === 'p' ? `<p>${inline(o.items[0])}</p>` : `<${o.tag}>${o.items.map(i => `<li>${inline(i)}</li>`).join('')}</${o.tag}>`)).join('')
    }).join('')
  }

  /** Ask the service for something. Answers its value; a refusal is said out loud. */
  async function act(verb, ...args) {
    const r = await ipcRenderer.invoke('film-do', st.id, verb, ...args)
    if (!r.ok) { if (!r.stopped) say(r.error, 'bad', 6500); return undefined }
    return r.value
  }

  // ── the films, in the sidebar and on the page where one starts ────────────
  async function refresh() {
    st.list = await ipcRenderer.invoke('films-list')
    window.side.films(st.list)
    paintRecent(); paintPicks()
  }
  const view = () => document.documentElement.dataset.view
  function paintRecent() {
    const el = $id('homeRecent')
    if (!el) return
    el.hidden = !st.list.length
    const sig = JSON.stringify(st.list.slice(0, 9).map(f => [f.id, f.name, f.poster, f.updated, window.side.says(f).words]))
    if (el.sig === sig) return
    el.sig = sig
    el.innerHTML = `<h2>Your films</h2><div class="home-grid">${st.list.slice(0, 9).map(f => `<button class="clip" data-film="${f.id}">
      <span class="clip-shot" ${f.poster ? `data-whole="${f.aspect !== '16:9'}" style="--pic:url('${url(f.poster, f.updated)}')"` : ''}>${f.poster ? '' : `<img src="${dog('sit-film')}" alt="">`}</span>
      <span class="clip-body" style="display:block"><span class="clip-name" style="display:block">${esc(f.name)}</span><span class="clip-meta" style="display:block">${f.scenes ? `${clock(f.seconds)} \u00b7 ` : ''}${esc(window.side.says(f).words)}</span></span></button>`).join('')}</div>`
  }

  // ── where a film starts ──────────────────────────────────────────────────
  const start = { kind: 'launch', seconds: 25, aspect: '16:9' }
  const likeOf = () => st.list.find(f => f.id === start.like)
  function paintHome() {
    $id('homeMount').innerHTML = `<div class="home">
      <div class="hero">
        <img class="biscuit hero-dog" id="homeDog" src="${dog('idle')}" alt="">
        <h1 class="hero-title">What are we making <em class="accent">today</em>?</h1>
        <p class="hero-sub">Say what people should see. Biscuit directs it, films it and cuts it.</p>
        <div class="hero-ask" id="homeAsk"></div>
        <div class="hero-chips" id="homeOr">
          <button class="chip chip-lg hero-chip" data-start="record">${icon('record-fill')} Just record</button>
          <button class="chip chip-lg hero-chip" data-start="tour">${icon('cursor')} Tour of a page</button>
          <button class="chip chip-lg hero-chip" data-start="blank">${icon('file-text')} Blank script</button>
        </div>
      </div>
      <section class="home-recent" id="homeRecent" hidden></section></div>`
    const host = $id('homeAsk')
    if (home) home.off()
    home = Ask.mount(host, { key: 'home', can: ['project', 'film', 'recording'], product: true, onSend: begin, modes: MODES,
      placeholder: 'What should people see? Type @ to pick your product, or paste its address' })
    paintPicks(); paintCrewLine(); paintRecent()
    $id('homeOr').onclick = e => { const b = e.target.closest('[data-start]'); if (b) other(b.dataset.start) }
    const face = p => { const d = $id('homeDog'); if (d && !d.src.endsWith(`/${p}.png`)) { d.src = dog(p); d.classList.remove('face-swap'); void d.offsetWidth; d.classList.add('face-swap') } }
    host.addEventListener('focusin', () => face('curious')); host.addEventListener('focusout', () => face('idle'))
  }
  let home = null
  const MODES = [{ id: 'script', name: 'Show me first', note: 'Biscuit writes it, then stops for you to look.', icon: 'read' }, { id: 'whole', name: 'Make it all', note: 'Written, filmed and cut without stopping.', icon: 'run' }]
  // Four choices, on the strip above the box. Each says what is chosen, and opens what it could be instead.
  function paintPicks() {
    if (!home) return
    const l = likeOf(); if (start.like && !l) start.like = null
    const set = (k, v) => { start[k] = v; if (k === 'kind') { start.seconds = LENGTHS[v][1]; start.like = null } paintPicks() }
    const place = (k, icon, options, cur) => ({ icon, name: (options.find(o => o.id === String(cur)) || options[0]).name, options, onPick: v => set(k, k === 'seconds' ? +v : v || null) })
    home.set({ places: [
      place('kind', KINDS.find(k => k[0] === start.kind)[3], KINDS.map(([id, name, note, icon]) => ({ id, name, note, icon })), start.kind),
      place('seconds', 'clock', LENGTHS[start.kind].map(n => ({ id: String(n), name: `${n} seconds` })), start.seconds),
      place('aspect', 'large', Object.entries(SHAPES).map(([id, [name]]) => ({ id, name, note: { '16:9': 'For a site or YouTube', '1:1': 'For a feed', '9:16': 'For a phone' }[id] })), start.aspect),
      ...(start.kind !== 'walk' && st.list.some(f => f.direction) ? [place('like', 'tune', [{ id: '', name: 'Its own look', note: 'Worked out from this product. No two alike.' }, ...st.list.filter(f => f.direction).slice(0, 6).map(f => ({ id: f.id, name: `Like ${f.name}`, note: f.direction }))], start.like || '')] : []),
    ] })
  }
  function paintCrewLine() {
    if (home) home.set({ trouble: st.crew ? undefined : { says: 'No agent is on this Mac yet. Install Claude Code or Codex, or start from a blank script.', hold: true } })
  }
  // What is about to be filmed has to be there to film, and that is said before anything is written
  const reach = m => { if (m.source && !m.source.use) { say(m.source.warn || 'That product cannot be opened yet.', 'bad', 7000); throw new Error('not there') } }
  const fresh = async (m, more) => { const r = await ipcRenderer.invoke('film-new', { ask: m.text, source: m.source, ...start, ...more }); if (!r.ok) { say(r.error, 'bad'); throw new Error(r.error) } start.like = null; paintPicks(); return r.value }
  // The product itself is not listed again: the copy chosen for it may not be the one the @ named
  const withIt = m => ({ refs: m.refs.filter(r => !(r.kind === 'project' && m.source && m.source.at === r.path)), files: m.files, words: m.words, names: namesOf(m) })
  const namesOf = m => m.attachments.filter(a => a.path).map(a => a.name)
  async function begin(m) {
    if (!m.text) { say('Say what the film is about first. One sentence is enough.'); throw new Error('nothing said') }
    reach(m)
    const id = await fresh(m)
    open(id).then(() => act('make', m.text, m.mode === 'whole', withIt(m))).then(after)
  }
  async function other(how) {
    if (how === 'record') return show('record')
    const m = await home.gather()
    if (how === 'tour' && !m.source) { home.focus(); return say('Say where the page is first: type @ to pick a project, or paste an address.') }
    try { reach(m) } catch { return }
    const id = await fresh(m, { kind: 'walk', seconds: 45 }); home.clear(); await open(id)
    if (how === 'tour') await act('tour'); else { await act('write', [{ title: '', say: '', steps: m.source ? [{ do: 'open' }] : [] }]); edit('S1') }
  }

  // ── a film ───────────────────────────────────────────────────────────────
  async function open(id, at) {
    if (document.activeElement) document.activeElement.blur()
    window.side.opened(id)
    if (st.id !== id) { Object.assign(st, { id, film: null, at: null, showing: 'scene', talk: [], live: null, reading: false, peek: null }); if (talkBox) { talkBox.off(); talkBox = null } $id('filmMount').innerHTML = '' }
    show('film')
    const f = await act('get')
    if (!f) return show('films')
    if (f.fresh && !at) st.showing = 'film'
    paint(f)
    if (at && f.scenes.some(x => x.id === at)) pick(at)
    refresh()
  }
  function shell() {
    $id('filmMount').innerHTML = `<div class="film">
      <header class="film-head">
        <div class="film-who"><input class="film-name" id="filmName" aria-label="The film's name" spellcheck="false"><span class="film-says" id="filmSays"></span></div>
        <span class="grow"></span>
        <button class="btn btn-ghost btn-icon" id="filmUndo" data-tip="Undo" aria-label="Undo">${icon('arrow-counter-clockwise')}</button>
        <button class="btn btn-ghost btn-icon" id="filmRedo" data-tip="Redo" aria-label="Redo">${icon('arrow-clockwise')}</button>
        <button class="btn btn-ghost" id="filmSet">${icon('sliders-horizontal')} Settings</button>
        <button class="btn film-next" id="filmNext"></button>
      </header>
      <div class="film-body">
        <section class="script" id="script" aria-label="Script"></section>
        <section class="side-by">
          <div class="stage-wrap"><div class="stage-pic" id="stagePic"></div></div>
          <div class="stage-bar" id="stageBar"></div>
          <div class="talk" id="talk"></div>
          <div class="talk-ask" id="talkAsk"></div>
        </section>
      </div>
      <footer class="strip" id="strip" aria-label="The film, by length"></footer></div>`
    const name = $id('filmName')
    name.onkeydown = e => { if (e.key === 'Enter') name.blur(); if (e.key === 'Escape') { name.value = st.film.name; name.blur() } }
    name.onblur = () => { const v = name.value.trim(); if (v && v !== st.film.name) act('set', { name: v }); else name.value = st.film.name }
    $id('filmUndo').onclick = () => act('undo'); $id('filmRedo').onclick = () => act('redo')
    $id('filmSet').onclick = e => settings(e.currentTarget)
    $id('filmNext').onclick = next
    $id('script').addEventListener('click', scriptClick)
    $id('script').addEventListener('focusout', fieldDone)
    $id('script').addEventListener('keydown', scriptKey)
    $id('script').addEventListener('change', e => { if (e.target.matches('[data-take]')) act('useTake', st.at, +e.target.value) })
    $id('stageBar').addEventListener('click', barClick)
    $id('strip').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b) return; if (st.showing === 'film') { const sp = span(b.dataset.id); if (sp) { const v = $id('stageVid'); if (v) v.currentTime = sp.start + 0.05 } } pick(b.dataset.id, st.showing) })
    wireStripDrag($id('strip'))
    new ResizeObserver(() => { const k = $id('talk'); if (k && k.toEnd) k.scrollTop = k.scrollHeight }).observe($id('talk'))
    $id('talk').addEventListener('scroll', e => { const k = e.currentTarget; k.toEnd = k.scrollTop + k.clientHeight > k.scrollHeight - 24 }, { passive: true })
    talkBox = Ask.mount($id('talkAsk'), { key: `film.${st.id}`, can: ['scene', 'recording', 'film', 'project'], finish: 'compact', placeholder: 'Tell Biscuit what to change', onSend: told, onStop: () => act('stop') })
    $id('talk').onclick = e => { const b = e.target.closest('[data-fix]'); if (b) ask(b.dataset.fix, b.dataset.scene || null); if (e.target.closest('[data-stop]')) act('stop'); const y = e.target.closest('[data-yes]'); if (y) act('yes', y.dataset.yes).then(() => ask(`Yes, press "${y.dataset.yes}" when you film. Carry on from where you stopped.`)); const m = e.target.closest('.said-more'); if (m) { const s = m.closest('.said'), on = s.dataset.long === 'true'; s.dataset.long = String(!on); m.textContent = on ? 'Less' : 'More' } }
  }
  // How long it is, and what was asked for only when the two are really apart
  const lengthSaid = f => { const n = f.fresh ? f.cut.seconds : f.seconds, want = f.brief.seconds; return Math.abs(n - want) <= Math.max(2, want * 0.08) ? clock(n) : `${clock(n)}, aiming for ${clock(want)}` }
  const span = id => st.film.cut && (st.film.cut.spans || []).find(s => s.id === id)

  function paint(f) {
    if (!f) return
    st.film = f
    if (!$id('script')) shell()
    if (!f.scenes.some(s => s.id === st.at)) st.at = f.scenes.length ? f.scenes[0].id : null
    if (f.busy && f.busy.scene && f.busy.scene !== st.at && !typing()) st.at = f.busy.scene
    if (st.showing === 'film' && !f.cut) st.showing = 'scene'
    paintHead(); paintScript(); paintStage(); paintStrip(); paintTalk()
  }
  const field = a => !!a && (/INPUT|TEXTAREA/.test(a.tagName) || a.isContentEditable)
  const typing = () => { const a = document.activeElement; return !!a && !!a.closest && !!a.closest('#script') && field(a) }

  const busyWord = b => ({ shoot: 'Shooting', lift: 'Taking the parts', cut: launch() ? 'Making the film' : 'Making the cut', mend: 'Finding another way', write: 'Writing' })[b.doing] || 'Working'
  function paintHead() {
    const f = st.film, n = $id('filmName'), b = $id('filmNext'), w = !!st.live
    if (document.activeElement !== n) { n.value = f.name; n.size = Math.max(6, Math.min(34, f.name.length + 1)) }
    const said = window.side.says({ ...f, scenes: f.scenes.length, busy: f.busy }), line = $id('filmSays'), html = `${said.hot ? '<span class="dots" style="margin:0 1px 0 0"></span>' : ''}<span>${esc(said.words)}</span>${f.scenes.length ? `<span class="mono">${lengthSaid(f)}</span>` : ''}`
    line.dataset.hot = String(said.hot); if (line.sig !== html) { line.sig = html; line.innerHTML = html }
    $id('filmUndo').disabled = !f.undo.undo || !!f.busy; $id('filmRedo').disabled = !f.undo.redo || !!f.busy
    const on = f.busy || w
    b.className = `btn film-next ${on ? 'is-busy' : 'btn-primary'}`
    const face = f.busy ? `<span class="turning" style="--p:${f.busy.of ? f.busy.done / f.busy.of : 0.1}"></span>${busyWord(f.busy)}${f.busy.of === 100 ? ` ${f.busy.done}%` : f.busy.of > 1 ? ` ${Math.min(f.busy.of, f.busy.done + 1)} of ${f.busy.of}` : ''}<em>Stop</em>`
      : w ? `<span class="turning spin" style="--p:.25"></span>${f.scenes.length ? 'Changing it' : demo() && f.next.do === 'write' ? 'Looking for them' : launch() ? 'Directing' : 'Writing'}<em>Stop</em>` : esc(f.next.label)
    if (b.sig !== face) { b.sig = face; b.innerHTML = face }
    b.hidden = !on && /^(write|direct)$/.test(f.next.do) && !st.crew; b.disabled = !on && f.next.do === 'direct' && !f.features.some(x => x.on)
  }
  async function next() {
    const f = st.film
    if (f.busy || st.live) return act('stop')
    if (f.next.do === 'export') return exportSheet()
    if (f.next.do === 'write') { if (f.brief.ask) return after(await act('make', f.brief.ask, false)); return talkBox.focus() }
    if (f.next.do === 'direct') return after(await act('direct'))
    if (f.next.do === 'record') { pick(f.next.scenes[0]); return record(f.next.scenes[0]) }
    after(await act('go'))
  }
  // Where a run stopped, said once, with the thing to do about it already on screen
  function after(r) {
    if (!r) return
    if (r.stopped === 'done') { st.showing = 'film'; paint(st.film); const v = $id('stageVid'); if (v) v.play().catch(() => {}) }
    if (r.stopped === 'record' && r.scenes) { pick(r.scenes[0]); say('The rest is shot. This one is yours to film.') }
    if (r.stopped === 'stuck' && r.failed) pick(r.failed[0].scene)
  }

  // ── the script ───────────────────────────────────────────────────────────
  const STATE = { failed: ['warning-circle-fill', 'It did not work'], changed: ['arrows-clockwise', 'Changed since it was shot'], yours: ['video-camera', 'You film this one'] }
  // What the film is like and why, before anything in it: the one thing that keeps it from
  // being the film everybody else got
  function paintDirection(el, f) {
    let row = el.querySelector('.direction'); const d = f.direction
    if (!launch(f) || !d || !d.idea) { if (row) row.remove(); return }
    const sig = JSON.stringify([d, !!f.busy, !!st.live, st.crew && 1])
    if (!row) { row = document.createElement('details'); row.className = 'direction' }
    if (row.sig !== sig) { row.sig = sig; const off = f.busy || st.live ? 'disabled' : ''
      row.innerHTML = `<summary><b>${esc(d.name || 'Direction')}</b><p>${esc(d.idea)}</p>${icon('caret-down')}</summary><div class="direction-in">
        ${(d.from || []).length ? `<div class="kv"><span>Comes from</span><ul>${d.from.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}${SAID.filter(([k]) => d[k]).map(([k, w]) => `<div class="kv"><span>${w}</span><p>${esc(d[k])}</p></div>`).join('')}
        <div class="direction-do">${st.crew ? `<button class="btn btn-sm" data-dir="another" ${off}>Try another direction</button>` : ''}<button class="btn btn-sm btn-ghost" data-dir="follow">New film in this look</button></div></div>`
      row.onclick = async e => { const b = e.target.closest('[data-dir]'); if (!b) return
        if (b.dataset.dir === 'follow') return inLook(f.id)
        another() } }
    if (el.firstChild !== row) el.prepend(row)
  }
  function paintScript() {
    const el = $id('script'), f = st.film
    el.dataset.kind = f.kind
    if (!f.scenes.length && demo(f) && f.features.length) return paintFeatures(el, f)
    if (!f.scenes.length) {
      const works = st.live || (f.busy && f.busy.doing === 'write'), line = works ? (st.live && (st.live.line || st.live.said)) || (f.busy && f.busy.say) || 'Thinking' : ''
      // his picture is kept while the words under it change, so it never starts over
      if (works && el.querySelector('#waitLine')) { $id('waitLine').textContent = line; return }
      el.innerHTML = works
        ? `<div class="script-wait"><video src="./assets/mascot/motion/thinking.webm" autoplay loop muted playsinline></video><p class="lead">${esc(f.brief.ask || 'Looking at the page')}</p><p class="soft"><span class="dots"></span><span id="waitLine">${esc(line)}</span></p></div>`
        : `<div class="script-wait"><img src="${dog('sit-film')}" alt=""><p class="lead">${esc(f.brief.ask || 'An empty script')}</p><p class="soft">${launch(f) ? 'Nothing is composed yet. Tell Biscuit what the film is about, below the picture.' : `Nothing is written yet.${st.crew ? ' Ask Biscuit for it, or' : ''}`} <button ${launch(f) ? 'hidden' : ''} class="link" data-do="add">write the first scene yourself</button></p></div>`
      return
    }
    // Rows are kept between paints, so a line being typed is never taken away by news
    const keep = new Map([...el.querySelectorAll('.scene')].map(n => [n.dataset.id, n]))
    if (el.querySelector('.script-wait,.features')) el.innerHTML = ''
    paintDirection(el, f)
    const heads = new Map([...el.querySelectorAll('.chapter')].map(n => [n.dataset.key, n])), seenAt = {}
    let t = 0, at = el.querySelector('.direction') ? 1 : 0, last
    const seat = n => { if (el.children[at] !== n) el.insertBefore(n, el.children[at] || null); at++ }
    f.scenes.forEach((s, i) => {
      if (demo(f) && (s.feature || null) !== last) { last = s.feature || null; if (last || i) { const h = chapterHead(f, last, s.id, t, heads, seenAt); if (h) seat(h) } }
      let row = keep.get(s.id)
      if (!row) { row = document.createElement('article'); row.className = 'scene'; row.dataset.id = s.id }
      keep.delete(s.id)
      const sig = JSON.stringify([s, s.id === st.at, f.busy && f.busy.scene === s.id && [f.busy.stepAt, f.busy.doing], !!f.busy, Math.round(t), f.voice.kind, i, f.look])
      if (row.sig !== sig && !(field(document.activeElement) && row.contains(document.activeElement))) { row.sig = sig; drawScene(row, s, t, i) }
      seat(row)
      t += s.seconds
    })
    for (const n of keep.values()) n.remove()
    for (const n of heads.values()) n.remove()
    let add = el.querySelector('.scene-add')
    if (!add) { add = document.createElement('button'); add.className = 'scene-add'; add.dataset.do = 'add'; add.innerHTML = `${icon('plus')} Add a scene` }
    add.hidden = launch(f)
    el.append(add)
  }
  // What the product does, before any of it is a film: which of it goes in, and in what order
  function paintFeatures(el, f) {
    const works = !!(st.live || f.busy), sig = JSON.stringify([f.features, works, st.live && st.live.line]); if (el.sig === sig && el.querySelector('.features')) return
    if (field(document.activeElement) && el.contains(document.activeElement) && el.querySelector('.features')) return
    el.sig = sig; const n = f.features.filter(x => x.on).length
    el.innerHTML = `<div class="features"><header><h2>What should it <em>show</em>?</h2><p class="soft">${works ? `<span class="dots"></span>${esc((st.live && (st.live.line || st.live.said)) || (f.busy && f.busy.say) || 'Working')}` : `Biscuit found ${f.features.length === 1 ? 'this' : `these ${f.features.length}`}. Each one you keep becomes a chapter.`}</p></header>
      <ol>${f.features.map((x, i) => `<li class="feature" data-id="${x.id}" data-on="${x.on}" draggable="${!works}"><button class="feature-on" role="checkbox" aria-checked="${x.on}" aria-label="Show ${esc(x.name)}" data-do="keep" ${works ? 'disabled' : ''}>${x.on ? `<b>${f.features.slice(0, i + 1).filter(y => y.on).length}</b>` : ''}</button>
        <div><input class="feature-name" value="${esc(x.name)}" data-f="name" aria-label="Its name" spellcheck="false" ${works ? 'disabled' : ''}><p>${esc(x.what)}</p></div>
        <span class="feature-move"><button class="btn btn-sm btn-ghost btn-icon" data-do="earlier" data-tip="Earlier" aria-label="Earlier" ${i && !works ? '' : 'disabled'}>${icon('caret-down', 'icon-sm flip')}</button><button class="btn btn-sm btn-ghost btn-icon" data-do="later" data-tip="Later" aria-label="Later" ${i < f.features.length - 1 && !works ? '' : 'disabled'}>${icon('caret-down')}</button></span></li>`).join('')}</ol>
      ${works ? '' : `<div class="feature-new">${icon('plus')}<input placeholder="Something it does that is not here" aria-label="Add a feature" spellcheck="false"></div>`}
      ${n ? '' : '<p class="soft">Keep at least one.</p>'}</div>`
    const box = el.querySelector('.features'), put = list => act('set', { features: list }), all = () => st.film.features.map(x => ({ ...x }))
    box.onclick = e => { const li = e.target.closest('.feature'), d = e.target.closest('[data-do]'); if (!li || !d) return
      const l = all(), i = l.findIndex(x => x.id === li.dataset.id), k = d.dataset.do
      if (k === 'keep') l[i].on = !l[i].on; else { const [x] = l.splice(i, 1); l.splice(k === 'earlier' ? i - 1 : i + 1, 0, x) }
      put(l) }
    box.onchange = e => { const i = e.target, v = i.value.trim(); if (i.closest('.feature-new')) { i.blur(); return v && put([...all(), { name: v, what: '', on: true }]) }
      const l = all(), x = l.find(y => y.id === i.closest('.feature').dataset.id); i.blur(); if (v && v !== x.name) { x.name = v; put(l) } else i.value = x.name }
    box.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.dispatchEvent(new Event('change', { bubbles: true })) } if (e.key === 'Escape' && e.target.tagName === 'INPUT') { e.target.value = e.target.defaultValue; e.target.blur() } }
    let from = null
    box.ondragstart = e => { const li = e.target.closest('.feature'); if (!li) return; from = li.dataset.id; e.dataTransfer.effectAllowed = 'move'; li.classList.add('lifted') }
    box.ondragend = () => { from = null; box.querySelectorAll('.lifted,.into').forEach(n => n.classList.remove('lifted', 'into')) }
    box.ondragover = e => { const li = e.target.closest('.feature'); if (!from || !li) return; e.preventDefault(); box.querySelectorAll('.into').forEach(n => n.classList.remove('into')); if (li.dataset.id !== from) li.classList.add('into') }
    box.ondrop = e => { const li = e.target.closest('.feature'); if (!from || !li || li.dataset.id === from) return; e.preventDefault(); const l = all(), a = l.findIndex(x => x.id === from), b = l.findIndex(x => x.id === li.dataset.id), [x] = l.splice(a, 1); l.splice(b, 0, x); put(l) }
  }
  // A demo is read by its chapters, and each can be filmed again, saved by itself or taken out
  function chapterHead(f, feature, first, t, heads, seenAt) {
    const n = seenAt[feature] = (seenAt[feature] || 0) + 1, key = `${feature}:${n}`, name = feature ? (f.features.find(x => x.id === feature) || {}).name || feature : 'The close'
    const mine = chapterOf(f, first), secs = mine.reduce((a, s) => a + s.seconds, 0), off = !!(f.busy || st.live), sig = JSON.stringify([name, first, Math.round(secs), off])
    let h = heads.get(key); heads.delete(key)
    if (!h) { h = document.createElement('header'); h.className = 'chapter'; h.dataset.key = key }
    if (h.sig !== sig) { h.sig = sig; h.innerHTML = `<b>${esc(name)}</b><span class="mono">${clock(secs)}</span><span class="grow"></span>${feature ? `<button class="btn btn-sm btn-ghost btn-icon" data-tip="This chapter" aria-label="What to do with ${esc(name)}" ${off ? 'disabled' : ''}>${icon('dots-three')}</button>` : ''}`
      const b = h.querySelector('button'); if (b) b.onclick = e => { e.stopPropagation(); const r = b.getBoundingClientRect(); chapterMenu(first, name, r.left, r.bottom + 4) }
      h.oncontextmenu = e => { if (feature && !off) { e.preventDefault(); chapterMenu(first, name, e.clientX, e.clientY) } } }
    return h
  }
  const chapterOf = (f, first) => { const i = f.scenes.findIndex(s => s.id === first), out = []; for (let j = i; j < f.scenes.length && (f.scenes[j].feature || null) === (f.scenes[i].feature || null); j++) out.push(f.scenes[j]); return out }
  function chapterMenu(first, name, x, y) {
    const f = st.film, mine = chapterOf(f, first), ids = mine.map(s => s.id)
    // which chapter this is, counted as the film counts them: a new one wherever the feature changes
    const at = f.scenes.slice(0, f.scenes.findIndex(s => s.id === first) + 1).filter((s, i, a) => i && (s.feature || null) !== (a[i - 1].feature || null)).length
    window.Bussin.menu(x, y, name, [
      { id: 'film', name: 'Film it again', icon: 'video', go: () => { refilm(ids, name) } },
      { id: 'clip', name: 'Save it as a clip', icon: 'download', go: async () => { const to = await act('saveClip', at); if (to) say(`${name} is saved as its own clip.`, 'ok') } },
      ...(st.crew ? [{ id: 'ask', name: 'Ask about this chapter', icon: 'chat', go: () => { about(first) } }] : []),
      { group: 'end', items: [{ id: 'out', name: 'Take it out', icon: 'bin', go: async () => { for (const id of ids) await act('remove', id); say(`${name} is out.`, null, 6000, { undo: async () => { for (let i = 0; i < ids.length; i++) await act('undo') } }) } }] }])
  }
  // The footage these scenes show, taken afresh. When it runs a different length the director fits the scenes to it.
  async function refilm(ids, name) { const r = await act('refilm', ids); if (!r) return
    if (r.moved.length && st.crew) return ask(`The footage in ${ids.join(', ')} was filmed again and runs a different length now: ${r.moved.join(', ')}. Retime ${ids.length > 1 ? 'those scenes' : 'that scene'} to it and change nothing else.`)
    say(`${name || 'The scene'} is filmed again.`, 'ok') }
  const stillOf = s => s.still || (s.take && s.take.still)
  const thumb = (s, t, busy) => `<button class="scene-at" data-do="pick" tabindex="-1" aria-label="Show it" ${stillOf(s) ? `style="background-image:url('${url(stillOf(s))}')"` : ''}>${busy ? '<span class="turning spin" style="--p:.3"></span>' : stillOf(s) ? '' : icon(s.kind === 'card' ? 'text-t' : s.by === 'you' ? 'video-camera' : 'monitor')}<small>${clock(t)}</small></button>`
  // A composed scene: every line on it, how long it stays, and what it stands on
  function drawShot(row, s, t, i) {
    const f = st.film, on = s.id === st.at, m = s.motion, busy = f.busy && f.busy.scene === s.id, kind = m.ground && m.ground.kind, lines = Object.entries(m.words)
    row.dataset.on = String(on); row.dataset.busy = String(!!busy); row.dataset.state = s.state; row.dataset.kind = 'motion'
    row.innerHTML = `${thumb(s, t, busy)}<div class="scene-main">
      ${on ? '' : lines.length > 1 ? `<p class="scene-say">${slant(lines[0][1])}</p><p class="scene-word">${lines.slice(1).map(([, v]) => slant(v)).join(' ')}</p>` : lines.length ? `<p class="scene-say">${slant(lines[0][1])}</p><p class="scene-does">${esc(s.title || '')}</p>` : `<p class="scene-say soft">${esc(s.title || 'No words')}</p>`}
      ${on ? lines.map(([k, v], n) => (on ? `<div class="${n ? 'scene-word' : 'scene-say'}" data-f="word" data-k="${esc(k)}" contenteditable="true" role="textbox" aria-label="Words" spellcheck="false" data-ph="No words">${slant(v)}</div>` : `<p class="${n ? 'scene-word' : 'scene-say'}">${slant(v)}</p>`)).join('') || `<p class="scene-say soft">${esc(s.title || 'No words')}</p>` : ''}
      ${demo(f) ? (on ? `<textarea class="scene-under" data-f="say" rows="1" placeholder="What is said here, or nothing">${esc(s.say)}</textarea>` : s.say && !lines.length ? '' : s.say ? `<p class="scene-does">${esc(s.say)}</p>` : '') : ''}
      ${on ? `<div class="kv"><span>Lasts</span><span class="stepper"><button class="btn btn-sm btn-ghost btn-icon" data-do="less" aria-label="Shorter" ${m.beats <= 2 ? 'disabled' : ''}><span aria-hidden="true">\u2212</span></button><b>${s.seconds.toFixed(1)}s</b><button class="btn btn-sm btn-ghost btn-icon" data-do="more" aria-label="Longer">${icon('plus')}</button></span></div>
      ${kind ? `<div class="kv"><span>Stands on</span><span class="pick-set" data-set="ground">${GROUNDS.filter(([k]) => (st.wide === s.id ? k !== 'own' || kind === k : f.scenes.some(x => x.motion && x.motion.ground && x.motion.ground.kind === k))).map(([k, w]) => `<button data-v="${k}" aria-pressed="${kind === k}" ${k === 'own' && kind !== k ? 'disabled' : ''}>${w}</button>`).join('')}${st.wide === s.id ? '' : '<button data-do="wide">Others</button>'}</span></div>` : ''}
      <div class="scene-tail">${demo(f) && s.say ? `<button class="btn btn-sm btn-ghost" data-do="line" data-tip="Read this line in your own voice">${icon('microphone')} ${s.voice && s.voice.kind === 'you' ? 'Read again' : 'Read it'}</button>${f.voice.kind === 'none' && !(s.voice && s.voice.kind === 'you') ? '' : `<button class="btn btn-sm btn-ghost btn-icon" data-do="hear" data-tip="Hear the line" aria-label="Hear the line">${icon('speaker-high')}</button>`}` : ''}${st.crew ? `<button class="btn btn-sm btn-ghost${demo(f) ? ' btn-icon' : ''}" data-do="about" data-tip="Ask Biscuit about this scene">${demo(f) ? icon('paw-print') : 'Ask about it'}</button>` : ''}${/<piece|data-piece/.test(m.html) ? `<button class="btn btn-sm btn-ghost btn-icon" data-do="film" data-tip="Film what it shows again" aria-label="Film what it shows again">${icon('arrow-clockwise')}</button>` : ''}<span class="grow"></span>${i ? `<button class="btn btn-sm btn-ghost btn-icon" data-do="up" data-tip="Earlier" aria-label="Earlier">${icon('caret-down', 'icon-sm flip')}</button>` : ''}${i < f.scenes.length - 1 ? `<button class="btn btn-sm btn-ghost btn-icon" data-do="down" data-tip="Later" aria-label="Later">${icon('caret-down')}</button>` : ''}<button class="btn btn-sm btn-ghost btn-icon" data-do="drop" data-tip="Take this scene out" aria-label="Take this scene out">${icon('trash')}</button></div>` : ''}</div>`
    row.querySelectorAll('[contenteditable]').forEach(wordField)
  }
  // Words are edited the way they are set: a slanted word is slanted here too, and Command I
  // turns one on or off. Underneath it is kept as *word*, which is what the film reads.
  const slant = v => esc(v).replace(/\*([^*]+)\*/g, '<em>$1</em>')
  const unslant = el => [...el.childNodes].map(n => (n.nodeType === 3 ? n.data.replace(/\*/g, '') : n.nodeName === 'BR' ? ' ' : /^(EM|I)$/.test(n.nodeName) ? n.textContent.replace(/\*/g, '').replace(/^(\s*)([\s\S]*?)(\s*)$/, (m, a, b, c) => a + (b ? `*${b}*` : '') + c) : unslant(n))).join('')
  function wordField(el) {
    const read = () => unslant(el).replace(/\s+/g, ' ').trim()
    Object.defineProperty(el, 'value', { get: read, set: v => { el.innerHTML = slant(v) } }); el.defaultValue = read()
    el.addEventListener('beforeinput', e => {
      if (/^insertFrom/.test(e.inputType)) { e.preventDefault(); const t = e.dataTransfer && e.dataTransfer.getData('text/plain'); if (t) document.execCommand('insertText', false, t.replace(/\s+/g, ' ')) } else if (/^format(?!Italic)|^insert(Paragraph|LineBreak)/.test(e.inputType)) e.preventDefault()
    })
    el.addEventListener('blur', () => (el.value === el.defaultValue ? repaint() : fieldDone({ target: el })))
  }
  function drawScene(row, s, t, i) {
    if (s.kind === 'motion') return drawShot(row, s, t, i)
    const on = s.id === st.at, f = st.film, card = s.kind === 'card', busy = f.busy && f.busy.scene === s.id, mark = STATE[s.state]
    row.dataset.on = String(on); row.dataset.busy = String(!!busy); row.dataset.state = s.state; row.dataset.kind = s.kind
    const line = card && !on ? `<p class="scene-card">${esc(s.card.headline || 'An empty card')}</p>${s.say ? `<p class="scene-under">${esc(s.say)}</p>` : ''}`
      : card ? `<textarea class="scene-card" data-f="headline" rows="1" placeholder="The words on the card">${esc(s.card.headline)}</textarea><input class="field-bare" data-f="sub" value="${esc(s.card.sub)}" placeholder="A smaller line under it"><textarea class="scene-under" data-f="say" rows="1" placeholder="Something to say over it, or nothing">${esc(s.say)}</textarea>`
      : `<textarea class="scene-say" data-f="say" rows="1" placeholder="What is said here">${esc(s.say)}</textarea>`
    const does = card || on ? '' : `<p class="scene-does">${mark ? icon(mark[0] === 'arrows-clockwise' ? 'arrow-clockwise' : mark[0], 'icon-xs') : ''}${esc(s.state === 'failed' ? s.take.failed.why : s.state === 'changed' ? 'Changed since it was shot' : s.by === 'you' && s.take && s.take.check && s.take.check.notes.length ? s.take.check.notes[0].say : s.state === 'yours' ? `You film this: ${s.show || s.title || 'no instruction yet'}` : s.show || s.stepsSaid.join(', then ') || 'Nothing happens yet')}</p>`
    row.innerHTML = `${thumb(s, t, busy)}<div class="scene-main">${line}${does}${on ? detail(s, i) : ''}</div>`
  }
  function detail(s, i) {
    const f = st.film, bad = s.take && s.take.failed, b = f.busy && f.busy.scene === s.id ? f.busy : null
    const tail = `<div class="scene-tail"><button class="btn btn-sm btn-ghost" data-do="line" data-tip="Read this line in your own voice">${icon('microphone')} ${s.voice && s.voice.kind === 'you' ? 'Read again' : 'Read it'}</button><button class="btn btn-sm btn-ghost btn-icon" data-do="hear" data-tip="Hear the line" aria-label="Hear the line">${icon('speaker-high')}</button>${st.crew ? `<button class="btn btn-sm btn-ghost btn-icon" data-do="about" data-tip="Ask Biscuit about this scene" aria-label="Ask Biscuit about this scene">${icon('paw-print')}</button>` : ''}<span class="grow"></span>
      ${i ? `<button class="btn btn-sm btn-ghost btn-icon" data-do="up" data-tip="Earlier" aria-label="Earlier">${icon('caret-down', 'icon-sm flip')}</button>` : ''}${i < f.scenes.length - 1 ? `<button class="btn btn-sm btn-ghost btn-icon" data-do="down" data-tip="Later" aria-label="Later">${icon('caret-down')}</button>` : ''}<button class="btn btn-sm btn-ghost btn-icon" data-do="drop" data-tip="Take this scene out" aria-label="Take this scene out">${icon('trash')}</button></div>`
    if (s.kind === 'card') return tail
    const steps = s.by === 'you' ? '' : `<div class="kv"><span>Steps</span><ol class="steps">${s.stepsSaid.map((x, n) => `<li data-n="${n}" data-is="${bad && bad.step === n ? 'bad' : b && b.stepAt != null ? (n < b.stepAt ? 'done' : n === b.stepAt ? 'now' : '') : ''}"><input data-f="step" data-n="${n}" value="${esc(x)}" spellcheck="false"></li>`).join('')}
      <li class="step-new"><input data-f="step" data-n="${s.steps.length}" placeholder="${s.steps.length ? 'Then' : 'Click Sign up, type a name into Name, scroll to Pricing'}" spellcheck="false"></li></ol></div>`
    const fail = bad ? `<div class="scene-fail"><p>${esc(bad.why)}</p>${bad.ask ? '<p class="soft">Fetch stops before anything that could pay, send or delete.</p>' : s.take.near && s.take.near.can_press ? `<p class="soft">On the page instead: ${esc(s.take.near.can_press.slice(0, 7).join(', '))}</p>` : ''}
      ${f.busy ? '' : `<div class="acts">${bad.ask ? `<button class="btn btn-sm" data-do="allow">Yes, do it</button>` : ''}${st.crew && !bad.ask && bad.where !== 'before' ? `<button class="btn btn-sm" data-do="mend">Ask for another way</button>` : ''}<button class="btn btn-sm btn-ghost" data-do="shoot">Try again</button><button class="btn btn-sm btn-ghost" data-do="signin">Sign in on the set</button></div>`}</div>` : ''
    const c = s.by === 'you' && s.take && s.take.check, own = !c || b ? '' : c.notes.length ? `<div class="scene-fail">${c.notes.map(n => `<p>${esc(n.say)}</p><p class="soft">${esc(n.fix)}</p>`).join('')}
      <div class="acts"><button class="btn btn-sm" data-do="again">Film it again</button>${c.notes.some(n => n.does === 'words') && c.heard ? '<button class="btn btn-sm btn-ghost" data-do="t-words">Keep my words</button>' : ''}${c.notes.some(n => n.does === 'voice') ? '<button class="btn btn-sm btn-ghost" data-do="t-voice">Let Fetch say it</button>' : ''}<button class="btn btn-sm btn-ghost" data-do="t-keep">Keep this take</button></div></div>`
      : `<p class="scene-does">${icon('check', 'icon-xs')}${c.looked ? 'This take shows what the scene asks for' : 'The sound and length of this take are right'}</p>`
    return `${fail}${own}
      <div class="kv"><span>Shows</span><input class="field-bare" data-f="show" value="${esc(s.show)}" placeholder="What must be on screen"></div>
      <div class="kv"><span>Filmed by</span><span class="pick-set" data-set="by"><button data-v="fetch" aria-pressed="${s.by === 'fetch'}">Fetch</button><button data-v="you" aria-pressed="${s.by === 'you'}">You</button></span></div>
      ${steps}
      ${s.by === 'fetch' ? `<div class="kv"><span>Look at</span><input class="field-bare" data-f="focus" value="${esc(s.focus || '')}" placeholder="Words on the one thing that matters"></div>` : ''}
      <div class="kv"><span>Frame</span><span class="pick-set" data-set="shot">${SHOTS.map(([k, w]) => `<button data-v="${k}" aria-pressed="${s.shot === k}">${w}</button>`).join('')}</span></div>
      ${tail}`
  }

  function pick(id, showing = 'scene') { if (typing()) document.activeElement.blur(); st.at = id; st.showing = showing; paint(st.film); if (launch() && showing !== 'film') showShot(id); const r = $id('script').querySelector(`[data-id="${id}"]`); if (r) r.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }
  function edit(id) { pick(id); const t = $id('script').querySelector(`[data-id="${id}"] textarea,[data-id="${id}"] [contenteditable]`); if (t) t.focus() }
  function scriptClick(e) {
    const row = e.target.closest('.scene'), d = e.target.closest('[data-do]'), set = e.target.closest('.pick-set button')
    if (d && d.dataset.do === 'add') return addScene(null)
    if (!row) return
    const id = row.dataset.id
    if (d && d.dataset.do === 'wide') { st.wide = id; row.sig = null; return paintScript() }
    if (set && set.parentNode.dataset.set === 'ground') { const m = st.film.scenes.find(x => x.id === id).motion; return act('write', [{ id, ground: { ...m.ground, kind: set.dataset.v } }]) }
    if (set && set.parentNode.dataset.set) return act('write', [{ id, [set.parentNode.dataset.set]: set.dataset.v }])
    if (id !== st.at) { const words = e.target.matches('textarea'), pos = words ? e.target.selectionStart : 0; pick(id); if (words) { const t = $id('script').querySelector(`[data-id="${id}"] textarea.scene-say`); if (t) { t.focus(); t.setSelectionRange(pos, pos) } } return }
    if (!d) return
    const i = st.film.scenes.findIndex(s => s.id === id), s = st.film.scenes[i]
    ;({ about: () => about(id), film: () => refilm([id], s.title), less: () => act('write', [{ id, beats: s.motion.beats - 1 }]), more: () => act('write', [{ id, beats: s.motion.beats + 1 }]), up: () => act('move', id, i - 1), down: () => act('move', id, i + 1), drop: () => takeOut(id), shoot: () => shoot(id), signin: signIn, again: () => record(id), 't-words': () => act('settle', id, 'words'), 't-voice': () => act('settle', id, 'voice'), 't-keep': () => act('settle', id, 'keep'),
      hear: () => hear(id), line: () => readLine(id), allow: async () => { await act('allow', id, s.take.failed.step); shoot(id) },
      mend: () => ask(`Scene ${id} could not be filmed: ${s.take.failed.why} Find another way.`, id) })[d.dataset.do]?.()
  }
  const shoot = id => act('shoot', [id])
  async function addScene(after) { const r = await act('write', [{ title: '', say: '', steps: [] }], after ? { after } : {}); if (r) edit(r[0]) }
  // A field is saved when it is left. A step that cannot be read as one stays in the
  // field, with what a step can be, rather than being thrown away.
  async function fieldDone(e) {
    const i = e.target, k = i.dataset && i.dataset.f, row = i.closest && i.closest('.scene')
    if (!k || !row) return
    const s = st.film.scenes.find(x => x.id === row.dataset.id)
    if (!s) return
    row.sig = null
    if (k === 'step') {
      const n = +i.dataset.n, was = s.stepsSaid[n] || '', v = i.value.trim()
      if (v === was) return repaint()
      const steps = s.steps.slice()
      if (!v) steps.splice(n, 1); else { steps[n] = v }
      const ok = await act('write', [{ id: s.id, steps }])
      return ok ? null : repaint()
    }
    if (k === 'word') { const v = i.value.trim(), w = i.dataset.k; return v === s.motion.words[w] ? repaint() : act('write', [{ id: s.id, words: { [w]: v } }]) }
    const v = i.value.trim(), was = k === 'headline' || k === 'sub' ? s.card[k] : s[k] || ''
    if (v === was) return repaint()
    act('write', [{ id: s.id, ...(k === 'headline' || k === 'sub' ? { card: { ...s.card, [k]: v } } : { [k]: v || (k === 'focus' ? null : '') }) }])
  }
  const repaint = () => setTimeout(() => { if (st.film && !typing()) paint(st.film) }, 0)
  function scriptKey(e) {
    const k = e.target.dataset && e.target.dataset.f
    if (!k) return
    if (e.key === 'Escape') { e.preventDefault(); e.target.value = e.target.defaultValue; e.target.blur() }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      const id = e.target.closest('.scene').dataset.id, n = +e.target.dataset.n
      e.target.blur()
      if (k === 'step' && e.target.value.trim()) setTimeout(() => { const nx = $id('script').querySelector(`[data-id="${id}"] input[data-n="${n + 1}"]`); if (nx) nx.focus() }, 120)
      if (k === 'say' && e.metaKey) addScene(id)
    }
  }

  // ── the picture ──────────────────────────────────────────────────────────
  function paintStage() {
    const el = $id('stagePic'), f = st.film, s = scene(), [, ratio] = SHAPES[f.aspect]
    el.style.setProperty('--ratio', ratio)
    let key, html
    const shooting = f.busy && (f.busy.doing === 'shoot' || f.busy.doing === 'mend')
    if (launch(f) && f.scenes.length && !(st.showing === 'film' && f.cut)) return paintLive(el)
    if (shooting) { key = 'live'; html = `<img id="stageLive" alt=""><div class="stage-say"><span class="live-dot"></span><span id="stageLine"></span></div>` }
    else if (st.showing === 'film' && f.cut) { key = `film${f.cut.at}`; html = `<video id="stageVid" src="${url(f.cut.file, f.cut.at)}" playsinline preload="auto"></video>` }
    else if (!s) { key = `none${f.product.picture}`; html = f.product.picture ? `<img src="${url(f.product.picture)}" alt="The product">` : '<p class="stage-none">The picture shows up here.</p>' }
    else if (s.kind === 'card') { key = `card${s.part}${JSON.stringify(s.card)}${f.look}`; html = s.part ? `<video id="stageVid" src="${url(s.part)}" playsinline preload="auto" data-end="1"></video>` : `<div class="stage-card" data-look="${f.look}" ${f.look === 'product' && f.product.colours ? `style="background:${f.product.colours.ground};color:${f.product.colours.ink}"` : ''}><b>${esc(s.card.headline)}</b><span>${esc(s.card.sub)}</span></div>` }
    else if (s.part) { key = s.part; html = `<video id="stageVid" src="${url(s.part)}" playsinline preload="auto" ${s.take && s.take.still ? `poster="${url(s.take.still)}"` : ''}></video>` }
    else if (s.take && s.take.file) { key = s.take.file; html = `<video id="stageVid" src="${url(s.take.file)}" playsinline preload="auto" muted poster="${url(s.take.still)}"></video>` }
    else if (s.take && s.take.still) { key = s.take.still; html = `<img src="${url(s.take.still)}" alt="Where it stopped">` }
    else if (s.by === 'you') { key = `you${s.id}${s.show}`; html = `<div class="stage-yours"><p>${esc(s.show || 'Show this in your own way.')}</p><div class="acts"><button class="btn btn-primary" data-bar="record">Record this scene</button><button class="btn" data-bar="file">Use a recording</button></div></div>` }
    else { key = `plan${s.id}${f.product.picture}`; html = f.product.picture ? `<img class="ghost" src="${url(f.product.picture)}" alt=""><p class="stage-none">Not shot yet</p>` : '<p class="stage-none">Not shot yet</p>' }
    if (el.dataset.key !== key) {
      el.dataset.key = key; el.innerHTML = html
      const v = $id('stageVid')
      playAs()
      if (v) { v.ontimeupdate = v.onpause = v.onloadedmetadata = tick; v.onplay = () => { const step = () => { tick(); if (v.isConnected && !v.paused) requestAnimationFrame(step) }; step() }; v.onclick = toggle; if (v.dataset.end) v.onloadeddata = () => { if (v.currentTime < 0.1) v.currentTime = Math.max(0, v.duration - 0.05) } }
      el.querySelectorAll('[data-bar]').forEach(b => { b.onclick = barClick })
    }
    if (shooting) { const l = $id('stageLine'); l.textContent = f.busy.say || 'Getting there'; if (st.peek) $id('stageLive').src = st.peek }
    paintBar()
  }
  // The film itself, playing live from what is composed: nothing has to be made to see it,
  // and a word changed on the left is changed in the picture a moment later.
  const live = { t: 0, seconds: 0, on: false, key: null, asked: null, plan: null, up: false, el: null, seen: new Set(), warming: false, then: false }
  const toStage = m => { if (live.el && live.el.contentWindow) live.el.contentWindow.postMessage(m, '*') }
  const player_ = { get currentTime() { return live.t }, set currentTime(v) { live.t = v; toStage({ seek: v }) }, get duration() { return live.seconds }, get paused() { return !live.on }, play() { if (live.warming || warmLive()) { live.then = true; toStage({ hurry: true }); const c = $id('stageCover'); if (c) c.classList.add('asked') } else toStage({ play: true }); return Promise.resolve() }, pause() { live.then = false; toStage({ pause: true }) }, dataset: {} }
  const media = () => $id('stageVid') || ($id('stageLiveFrame') && live.plan ? player_ : null)
  function paintLive(el) {
    if (el.dataset.key !== 'stage') {
      el.dataset.key = 'stage'; Object.assign(live, { key: null, asked: null, plan: null, up: false, on: false, seen: new Set(), warming: false, then: false })
      el.innerHTML = '<iframe id="stageLiveFrame" class="stage-live" sandbox="allow-scripts" src="fetch-stage://stage/ui/film/motion/stage.html" tabindex="-1" title="The film"></iframe><div class="stage-tap"></div><p class="stage-none" id="stageWait"><span class="dots"></span></p>'
      live.el = $id('stageLiveFrame'); el.querySelector('.stage-tap').onclick = toggle
      new ResizeObserver(sizeLive).observe(el)
    }
    sizeLive(); loadLive(); paintBar()
  }
  // Scenes nobody has watched yet are drawn once behind a still, so the first showing runs
  // as evenly as the second. True when there was something to do.
  function warmLive() {
    const cold = live.plan.shots.map(s => s.id).filter(id => !live.seen.has(id)); if (!cold.length || live.warming) return false
    live.warming = true
    const s = scene(), pic = s && stillOf(s), c = document.createElement('div'); c.className = 'stage-cover'; c.id = 'stageCover'
    if (pic) c.style.backgroundImage = `url('${url(pic)}')`
    c.innerHTML = '<span class="stage-say"><span class="dots" style="margin:0"></span>Getting it ready</span>'
    $id('stagePic').append(c); toStage({ wait: 1200 }); toStage({ warm: cold }); return true
  }
  // and never while somebody is doing something else with the page
  for (const k of ['scroll', 'wheel', 'pointermove', 'pointerdown', 'keydown']) window.addEventListener(k, () => { if (live.warming && !live.then) toStage({ wait: 1200 }) }, { capture: true, passive: true })
  function sizeLive() { const el = $id('stagePic'), f = st.film; if (!live.el || !live.el.isConnected || !f) return; const [w, h] = { '16:9': [1920, 1080], '1:1': [1080, 1080], '9:16': [1080, 1920] }[f.aspect]; live.el.style.width = w + 'px'; live.el.style.height = h + 'px'; const k = Math.min(el.clientWidth / w, el.clientHeight / h); live.el.style.transform = `translate(${(el.clientWidth - w * k) / 2}px, ${(el.clientHeight - h * k) / 2}px) scale(${k})` }
  async function loadLive() {
    const f = st.film, want = JSON.stringify([f.id, f.scenes.map(s => [s.id, { ...s.motion, energy: 0 }]), f.bpm, f.aspect, f.pieces.map(p => p.at), (f.direction && f.direction.craft) || 0, ...(demo(f) ? [f.captions, f.scenes.map(s => [s.say, s.sayAt, s.seconds])] : [])])
    if (!live.up || live.asked === want) return
    live.asked = want
    const r = await act('stage'); if (live.asked !== want) return
    if (!r) { $id('stageWait') && ($id('stageWait').textContent = 'This scene cannot be drawn yet.'); return }
    const at = live.plan ? live.t : 0
    toStage({ film: r.film, key: want, t: at })
  }
  window.addEventListener('message', e => {
    const m = e.data; if (!m || !m.stage || !live.el || e.source !== live.el.contentWindow) return
    if (m.ready) { live.up = true; toStage({ rate: heard.rate }); return loadLive() }
    if (m.loaded) { const first = !live.plan; live.plan = m.plan; live.seconds = m.plan.seconds; const w = $id('stageWait'); if (w) w.remove(); if (first || live.goto) { const s = m.plan.shots.find(x => x.id === (live.goto || st.at)); live.goto = null; if (s) player_.currentTime = Math.min(s.start + s.dur * 0.6, live.seconds) } if (first) warmLive(); paintBar() }
    if (m.warm) { m.warm.forEach(id => live.seen.add(id)); live.warming = false; const c = $id('stageCover'); if (c) { c.style.opacity = '0'; setTimeout(() => c.remove(), 200) } if (live.then) { live.then = false; toStage({ play: true }) } }
    if (m.t != null) { live.t = m.t; live.on = m.on; tick() }
  })
  function showShot(id) { const s = live.plan && live.plan.shots.find(x => x.id === id); if (s) { player_.pause(); player_.currentTime = s.start + s.dur * 0.6 } else live.goto = id }

  // How fast it plays while it is watched, and how loud. The film itself is not changed by either.
  // Loudness is kept from one day to the next, speed only for as long as Fetch is open.
  const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2]
  const heard = (() => { try { const h = JSON.parse(localStorage.getItem('filmSound')); if (h && h.vol >= 0 && h.vol <= 1) return { vol: h.vol, mute: !!h.mute, rate: 1 } } catch {} return { vol: 1, mute: false, rate: 1 } })()
  function playAs() {
    const v = $id('stageVid'); toStage({ rate: heard.rate }); if (!v) return
    v.playbackRate = v.defaultPlaybackRate = heard.rate; v.volume = heard.vol; if (!v.hasAttribute('muted')) v.muted = heard.mute
  }
  function setPlay(o) { Object.assign(heard, o); try { localStorage.setItem('filmSound', JSON.stringify({ vol: heard.vol, mute: heard.mute })) } catch {} playAs(); if (st.film) paintBar() }
  const faster = d => { const i = RATES.indexOf(heard.rate) + d; if (RATES[i]) setPlay({ rate: RATES[i] }) }
  const quiet = () => setPlay(heard.mute || !heard.vol ? { mute: false, vol: heard.vol || 1 } : { mute: true })
  const loudIcon = () => icon(heard.mute || !heard.vol ? 'speaker-slash' : 'speaker-high')
  function ratePop(b) {
    const p = pop(b, RATES.map(r => `<button class="pop-row" role="menuitemradio" aria-checked="${r === heard.rate}" data-rate="${r}"><span>${r === 1 ? 'Normal speed' : `${r}×`}</span>${r === heard.rate ? icon('check') : ''}</button>`).join(''), 'pop-rate')
    p.onclick = e => { const r = e.target.closest('[data-rate]'); if (r) { closePop(); setPlay({ rate: +r.dataset.rate }) } }
  }
  function loudPop(b) {
    const p = pop(b, `<button class="btn btn-ghost btn-icon" data-quiet aria-label="${heard.mute ? 'Sound on' : 'Mute'}">${loudIcon()}</button><input type="range" class="slider" min="0" max="100" value="${heard.mute ? 0 : Math.round(heard.vol * 100)}" aria-label="Volume">`, 'pop-loud'), s = p.querySelector('input'), q = p.querySelector('[data-quiet]')
    const show = () => { const n = heard.mute ? 0 : Math.round(heard.vol * 100); s.value = n; s.style.setProperty('--fill', `${n}%`); q.innerHTML = loudIcon(); q.setAttribute('aria-label', heard.mute ? 'Sound on' : 'Mute') }
    s.oninput = () => { setPlay({ vol: s.value / 100, mute: false }); show() }; q.onclick = () => { quiet(); show() }; show(); s.focus()
  }

  function paintBar() {
    const el = $id('stageBar'), f = st.film, s = scene(), v = media(), film = st.showing === 'film' && !!f.cut
    const takes = s && s.takes.length > 1 && !film ? `<select class="take-pick" data-take aria-label="Which take">${s.takes.map((t, i) => `<option value="${t.at}" ${s.take && s.take.at === t.at ? 'selected' : ''}>Take ${i + 1}</option>`).join('')}</select>` : ''
    const can = s && s.kind === 'screen' && !film && !f.busy
    const sig = JSON.stringify([film, !!f.cut, s && [s.id, s.by, s.state, s.take && s.take.at, s.takes.length, !!s.hand], !!v, !!f.busy, f.fresh, heard.rate, heard.mute || !heard.vol])
    if (el.sig !== sig) {
      el.sig = sig
      el.innerHTML = `${v ? `<button class="btn btn-ghost btn-icon" data-bar="play" id="barPlay" aria-label="Play"></button><input type="range" class="slider scrub" id="barScrub" min="0" max="1000" value="0" aria-label="Where in the film"><span class="bar-time" id="barTime"></span>` : '<span class="grow"></span>'}
        ${takes}${can && s.by === 'fetch' ? `<button class="btn btn-sm btn-ghost" data-bar="shoot">${s.take ? 'Shoot again' : 'Shoot this scene'}</button>` : ''}${can && s.by === 'you' && s.take ? '<button class="btn btn-sm btn-ghost" data-bar="record">Record again</button>' : ''}
        ${can && s.take && s.take.file ? `<button class="btn btn-sm btn-ghost" data-bar="${s.hand ? 'auto' : 'hand'}">${s.hand ? 'Back to the automatic edit' : 'Edit by hand'}</button>` : ''}
        ${v ? `<button class="btn btn-sm btn-ghost bar-rate" data-bar="rate" data-tip="Speed while watching" aria-label="Speed, ${heard.rate} times" aria-haspopup="menu">${heard.rate}×</button>` : ''}${v && v !== player_ && !v.hasAttribute('muted') ? `<button class="btn btn-ghost btn-icon" data-bar="loud" data-tip="Volume. M mutes" aria-label="Volume" aria-haspopup="dialog">${loudIcon()}</button>` : ''}
        ${v ? `<button class="btn btn-ghost btn-icon" data-bar="full" data-tip="Full screen, F" aria-label="Full screen, F">${icon('arrows-out-simple')}</button>` : ''}
        ${f.cut ? `<span class="pick-set" data-show><button data-bar="scene" aria-pressed="${!film}">${launch(f) ? 'Live' : 'Scene'}</button><button data-bar="film" aria-pressed="${film}">${launch(f) ? 'Finished' : 'Film'}</button></span>` : ''}`
      const sc = $id('barScrub')
      if (sc) sc.oninput = () => { const x = media(); if (x && x.duration) x.currentTime = x.duration * sc.value / 1000 }
      const tp = el.querySelector('[data-take]'); if (tp) tp.onchange = () => act('useTake', st.at, +tp.value)
    }
    tick()
  }
  function tick() {
    const v = media(), b = $id('barPlay'), sc = $id('barScrub')
    if (!v || !b) return
    if (b.dataset.on !== String(!v.paused)) { b.dataset.on = String(!v.paused); b.innerHTML = icon(v.paused ? 'play-fill' : 'pause-fill'); b.setAttribute('aria-label', v.paused ? 'Play' : 'Pause') }
    if (sc && v.duration) { sc.value = v.currentTime / v.duration * 1000; sc.style.setProperty('--fill', `${v.currentTime / v.duration * 100}%`) }
    const said = `${clock(Math.floor(v.currentTime))} / ${clock(v.duration || 0)}`, bt = $id('barTime'); if (bt.textContent !== said) bt.textContent = said
    const head = $id('stripHead')
    const whole = v === player_ ? live.plan.shots.map(x => ({ id: x.id, start: x.start })) : st.showing === 'film' && st.film.cut ? st.film.cut.spans : null
    if (whole) {
      const sp = [...whole].reverse().find(x => v.currentTime >= x.start - 0.01)
      if (head) { head.hidden = false; head.style.transform = `translateX(${v.currentTime / (v.duration || 1) * 100}%)` }
      if (sp && !v.paused && sp.id !== st.at && !typing()) { st.at = sp.id; paintScript(); paintStrip(); const r = $id('script').querySelector(`[data-id="${sp.id}"]`); if (r) r.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }
    } else if (head) head.hidden = true
  }
  const toggle = () => { const v = media(); if (v) { if (v.dataset.end && v.paused && v.currentTime > v.duration - 0.2) v.currentTime = 0; v.paused ? v.play().catch(() => {}) : v.pause() } }
  // The picture alone, over everything. Space still plays, and Escape comes back.
  const full = () => { if (document.fullscreenElement) return void document.exitFullscreen(); if (media()) $id('stagePic').requestFullscreen().catch(() => {}) }
  function barClick(e) {
    const b = e.target.closest('[data-bar]')
    if (!b) return
    ;({ play: toggle, full, rate: () => ratePop(b), loud: () => loudPop(b), shoot: () => shoot(st.at), record: () => record(st.at), file: () => act('pickFile', st.at), scene: () => { st.showing = 'scene'; paint(st.film) }, film: () => { st.showing = 'film'; paint(st.film) },
      auto: () => act('auto', st.at), hand: async () => { const file = await act('byHand', st.at); if (file) { st.back = st.id; openInEditor(file) } } })[b.dataset.bar]?.()
  }

  // ── the strip ────────────────────────────────────────────────────────────
  function paintStrip() {
    const el = $id('strip'), f = st.film
    el.hidden = !f.scenes.length
    const spans = f.fresh ? new Map(f.cut.spans.map(s => [s.id, s.end - s.start])) : null
    const sig = JSON.stringify([f.scenes.map(s => [s.id, s.seconds, s.state, s.still || (s.take && s.take.still), s.card]), f.fresh, f.busy && f.busy.scene])
    if (el.sig === sig) return el.querySelectorAll('.piece').forEach(b => { b.dataset.on = String(b.dataset.id === st.at) })
    el.sig = sig
    el.innerHTML = `<div class="strip-in">${f.scenes.map(s => { const n = spans ? spans.get(s.id) || s.seconds : s.seconds, pic = s.still || (s.take && s.take.still)
      return `<button class="piece" draggable="true" data-id="${s.id}" data-on="${s.id === st.at}" data-state="${s.state}" data-busy="${!!(f.busy && f.busy.scene === s.id)}" style="flex-grow:${n};${pic ? `background-image:url('${url(pic)}')` : ''}" aria-label="${esc(s.title || s.say || 'Scene')}, ${Math.round(n)} seconds">${s.kind === 'card' ? `<i>${esc(s.card.headline)}</i>` : pic ? '' : `<i class="plain">${esc(s.title || s.show || s.say)}</i>`}<small>${launch(f) ? n.toFixed(1) : Math.round(n)}s</small></button>` }).join('')}<span id="stripHead" class="strip-head" hidden></span></div>`
    tick()
  }
  function wireStripDrag(el) {
    let from = null
    el.addEventListener('dragstart', e => { const b = e.target.closest('.piece'); if (!b) return; from = b.dataset.id; e.dataTransfer.effectAllowed = 'move'; b.classList.add('lifted') })
    el.addEventListener('dragend', () => { from = null; el.querySelectorAll('.lifted,.into').forEach(n => n.classList.remove('lifted', 'into')) })
    el.addEventListener('dragover', e => { const b = e.target.closest('.piece'); if (!from || !b) return; e.preventDefault(); el.querySelectorAll('.into').forEach(n => n.classList.remove('into')); if (b.dataset.id !== from) b.classList.add('into') })
    el.addEventListener('drop', e => { const b = e.target.closest('.piece'); if (!from || !b || b.dataset.id === from) return; e.preventDefault(); act('move', from, st.film.scenes.findIndex(s => s.id === b.dataset.id)) })
  }

  // Lines a second reader would not put its name to, said as something to look at
  const doubts = f => (f.claims || []).map(c => ({ scene: c.scene, say: `"${c.line}" may not be exactly true. ${c.why}`, fix: c.say ? `Nearer the truth: "${c.say}"` : 'Say only what the product shows.' }))

  // ── the crew ─────────────────────────────────────────────────────────────
  function paintTalk() {
    const el = $id('talk'), f = st.film, l = st.live
    const notes = f.busy || l ? [] : [...doubts(f), ...(f.fresh ? f.notes.filter(n => n.level !== 'info') : [])]
    const asks = f.busy || l ? [] : f.asks || []
    const sig = JSON.stringify([st.talk.length, l, st.reading, notes, asks, !!st.crew])
    $id('talkAsk').hidden = !st.crew; paintBox()
    if (el.sig === sig) return
    el.sig = sig
    const spent = ms => { const s = Math.max(1, Math.round((ms || 0) / 1000)); return s < 90 ? `${s}s` : `${Math.round(s / 60)} min` }
    const worked = m => (m.work && m.work.length ? `<details><summary>Worked for ${spent(m.ms)}, ${m.work.length} step${m.work.length === 1 ? '' : 's'}</summary><ul>${m.work.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>` : '')
    el.innerHTML = `${st.talk.slice(-30).map(m => (m.who === 'you' ? `<p class="said-you">${esc(m.text)}</p>${m.along ? `<p class="said-along">With ${esc(m.along.join(', '))}</p>` : ''}` : `<div class="said" ${m.bad ? 'data-bad' : ''} ${String(m.text).length > 230 ? 'data-long="true"' : ''}><img src="${dog(m.bad ? 'sad' : 'idle')}" alt="Biscuit"><div class="said-in">${worked(m)}<div class="said-text">${md(m.text)}</div>${String(m.text).length > 230 ? '<button class="said-more">More</button>' : ''}</div></div>`)).join('')}
      ${l ? `<div class="said now"><img src="${dog('thinking')}" alt="Biscuit"><div class="said-in"><p><span class="dots"></span>${esc(l.line || l.said || 'Thinking')}</p></div></div>` : st.reading ? `<div class="said now"><img src="${dog('thinking')}" alt="Biscuit"><div class="said-in"><p><span class="dots"></span>Checking your words against the product</p></div></div>` : ''}
      ${asks.map(a => `<div class="said note"><p>Fetch stopped before pressing <b>${esc(a.on)}</b>, because it could change something real.</p><button class="btn btn-sm" data-yes="${esc(a.on)}">Yes, press it</button></div>`).join('')}
      ${notes.map(n => `<div class="said note"><p>${n.scene ? `<b>${esc((f.scenes.find(s => s.id === n.scene) || {}).title || n.scene)}.</b> ` : ''}${esc(n.say)}</p>${st.crew ? `<button class="btn btn-sm btn-ghost" data-fix="${esc(`${n.say} ${n.fix || 'Fix it.'}`)}" data-scene="${n.scene || ''}">Fix this</button>` : ''}</div>`).join('')}`
    el.toEnd = true; el.scrollTop = el.scrollHeight        // long things are folded, so the end is the newest thing whole
  }
  let talkBox = null
  const COMMANDS = [['make', 'Film what is missing and cut it', 'run'], ['direction', 'A second film of this product, unlike this one', 'compare'], ['tall', 'Laid out again for a phone', 'phone'], ['square', 'Laid out again for a feed', 'tiles'], ['save', 'Save the film as an MP4', 'download'], ['undo', 'Take back the last change', 'undo']].map(([id, note, icon]) => ({ id, name: id, note, icon }))
  const ASKS = { launch: ['Make the opening stronger', 'Let the product fill more of the frame', 'Cut the weakest scene'], demo: ['Go slower where something is pressed', 'Go closer on the controls', 'Say it in fewer words'], walk: ['Tighten every line', 'Move in closer on what matters', 'End on the result'] }
  // The box knows what the film is doing: it says it, offers Stop, and holds the next message in line
  function paintBox() {
    if (!talkBox) return
    const f = st.film, l = st.live, on = !!(l || f.busy), could = f.scenes.length && !on
    talkBox.refs(f)
    talkBox.set({ busy: on, // what Biscuit is thinking is said right above the box already
      doing: f.busy && !l ? { icon: 'video', says: busyWord(f.busy), what: f.busy.of > 1 && f.busy.of !== 100 ? `${Math.min(f.busy.of, f.busy.done + 1)} of ${f.busy.of}` : undefined } : undefined,
      commands: COMMANDS.filter(c => (c.id === 'make' ? f.scenes.length && f.next.do !== 'export' : c.id === 'direction' ? launch(f) && f.direction && f.direction.idea : c.id === 'tall' ? f.scenes.length && f.aspect !== '9:16' : c.id === 'square' ? f.scenes.length && f.aspect !== '1:1' : c.id === 'save' ? f.fresh : f.undo.undo)),
      asks: could ? ASKS[f.kind].map(says => ({ says })) : undefined })
  }
  function about(id) {
    const i = st.film.scenes.findIndex(s => s.id === id), s = st.film.scenes[i]
    talkBox.change({ about: { id, name: s.title || `Scene ${i + 1}`, icon: 'play', asks: ['Say it shorter', 'Hold it longer', 'Show another part of the product'].map(says => ({ says })) } }); talkBox.focus()
  }
  async function told(m) {
    const go = /^\/(\w+)\s*$/.exec(m.text)
    if (go) { const f = st.film, does = { make: async () => after(await act('go')), direction: another, tall: () => reshape('9:16'), square: () => reshape('1:1'), save: () => exportSheet(), undo: () => act('undo') }[go[1]]; if (does) { void f; return void does() } }
    // Command Enter: what it is doing now is not wanted any more
    if (m.now && (st.live || st.film.busy)) { await act('stop'); for (let i = 0; i < 40 && (st.live || (st.film && st.film.busy)); i++) await new Promise(r => setTimeout(r, 150)) }
    const text = m.text || (m.files.length ? 'Look at what I attached.' : m.words.length ? 'Read what I pasted.' : 'Look at what I pointed at.')
    if (!st.film.scenes.length) return void act('make', text, false, withIt(m)).then(after)
    act('ask', text, { scene: m.about ? m.about.id : null, refs: m.refs, attachments: m.files, words: m.words, names: namesOf(m) })
  }
  async function ask(text, on) {
    if (!text || st.live) return
    if (!st.film.scenes.length) return after(await act('make', text, false))
    await act('ask', text, { scene: on === undefined ? null : on })
  }
  async function another() { const f = st.film, id = await act('another'); if (id) { await open(id); after(await act('make', f.brief.ask, false)) } }
  async function reshape(to) {
    const f = st.film, id = await act('reshape', to); if (!id) return
    await open(id)
    if (!launch(f)) after(await act('go')); else await act('ask', `This film is now ${SHAPES[to][0].toLowerCase()}. Lay every scene out again for that frame, keeping its story, words and timing.`)
  }

  // ── a scene of yours ─────────────────────────────────────────────────────
  async function record(id) {
    await act('prompt', id)
    window.__forScene = { film: st.id, scene: id }
    show('record')
    if (window.takeForScene) window.takeForScene()
  }
  window.filmTake = async file => {                 // app.js finishTake, when the take was for a scene
    const w = window.__forScene; window.__forScene = null
    await ipcRenderer.invoke('film-do', w.film, 'unprompt')
    st.id = null; await open(w.film); pick(w.scene)
    await act('attach', w.scene, file)
  }
  window.filmTakeOff = () => { const w = window.__forScene; if (!w) return; window.__forScene = null; ipcRenderer.invoke('film-do', w.film, 'unprompt'); open(w.film).then(() => pick(w.scene)) }

  let mic = null
  async function readLine(id) {
    if (mic) return mic.stop()
    const s = st.film.scenes.find(x => x.id === id)
    if (!s.say) return say('Write the line first.')
    const b = $id('script').querySelector(`[data-id="${id}"] [data-do="line"]`)
    let stream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true } }) } catch { return say('Fetch cannot hear the microphone. Allow it in System Settings, Privacy and Security.', 'bad', 7000) }
    const rec = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' }), bits = []
    rec.ondataavailable = e => bits.push(e.data)
    rec.onstop = async () => { stream.getTracks().forEach(t => t.stop()); mic = null; const r = await act('keepLine', id, new Uint8Array(await new Blob(bits).arrayBuffer())); if (r) hear(id) }
    rec.start(); mic = rec
    if (b) { b.classList.add('is-hearing'); b.innerHTML = `${icon('stop-fill')} Stop` }
  }
  const player = new Audio()
  async function hear(id) {
    let s = st.film.scenes.find(x => x.id === id), v = s && s.voice
    if (!s || !s.say) return say('There is nothing to say in this scene yet.')
    if (!v || !s.voiced) v = await act('speak', id)
    if (v) { player.src = url(v.file); player.play().catch(() => {}) }
  }
  async function signIn() { if (await act('signIn')) say('Sign in there, then close that window. Fetch stays signed in on its own set, apart from your browsers.', '', 8000) }

  // ── film settings, and getting it out ────────────────────────────────────
  function pop(at, html, cls = '') {
    closePop()
    const p = document.createElement('div'); p.className = `pop ${cls}`; p.id = 'filmPop'; p.innerHTML = html
    document.body.append(p)
    const r = at.getBoundingClientRect()
    p.style.transformOrigin = 'top right'
    p.style.top = `${r.bottom + 8}px`; p.style.right = `${Math.max(12, innerWidth - r.right)}px`
    setTimeout(() => document.addEventListener('pointerdown', away), 0)
    return p
  }
  const away = e => { if (!e.target.closest('#filmPop')) closePop() }
  const closePop = () => { document.removeEventListener('pointerdown', away); const p = $id('filmPop'); if (p) p.remove() }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePop() })

  async function settings(btn) {
    if ($id('filmPop')) return closePop()
    // the panel opens now; the voices on this Mac take a moment to ask for
    if (!st.voices) { st.voices = { mac: [], eleven: { connected: false, voices: [] }, waiting: true }; ipcRenderer.invoke('film-voices').then(v => { st.voices = v; if (st.draw) st.draw() }, () => { st.voices = null }) }
    const draw = p => {
      const f = st.film, v = st.voices, val = `${f.voice.kind}:${f.voice.id || ''}`
      const opt = (k, l) => `<option value="${esc(k)}" ${k === val || (k.endsWith(':') && val.startsWith(k) && f.voice.kind !== 'mac') ? 'selected' : ''}>${esc(l)}</option>`
      const macs = v.mac.map((m, i) => `<option value="mac:${esc(m.id)}" ${f.voice.kind === 'mac' && (f.voice.id === m.id || (!f.voice.id && !i)) ? 'selected' : ''}>${esc(m.id)}</option>`).join('')
      const set = (k, list, cur) => `<span class="pick-set" data-k="${k}">${list.map(([x, w]) => `<button data-v="${x == null ? '' : x}" aria-pressed="${x === cur}">${w}</button>`).join('')}</span>`
      p.innerHTML = `<label class="set-row"><span>Product</span><input class="input" id="setUrl" value="${esc(f.product.url)}" placeholder="An address, or localhost:3000" spellcheck="false"></label>
        ${launch(f) ? `${f.direction && f.direction.score ? '' : `<div class="set-row"><span>Music</span>${set('mood', MOODS, f.mood)}</div>`}
        <div class="set-row"><span>Tempo</span>${set('bpm', [[Math.max(70, Math.round(f.bpm * 0.9)), 'Slower'], [f.bpm, `${f.bpm}`], [Math.min(170, Math.round(f.bpm * 1.1)), 'Faster']], f.bpm)}</div>` : ''}
        ${launch(f) ? '' : `<div class="set-row tall"><span>Look</span><div class="looks" data-k="look">${LOOKS.map(([k, w]) => `<button data-v="${k}" aria-pressed="${f.look === k}" ${k === 'product' && !f.product.colours ? 'disabled' : ''}><i data-look="${k}" ${k === 'product' && f.product.colours ? `style="background:${f.product.colours.accent || f.product.colours.ground}"` : ''}></i>${w}</button>`).join('')}</div></div>`}
        ${launch(f) && !demo(f) ? '' : `<label class="set-row"><span>Voice</span><select class="input" id="setVoice"><optgroup label="On this Mac">${macs || (v.waiting ? "<option disabled>Finding them</option>" : "<option disabled>None found</option>")}</optgroup>${v.eleven.connected ? `<optgroup label="ElevenLabs">${v.eleven.voices.map(x => opt(`eleven:${x.id}`, x.name)).join('')}</optgroup>` : ''}<optgroup label="Or">${opt('you:', 'You, line by line')}${opt('none:', 'No voice, captions only')}</optgroup></select></label>`}
        ${launch(f) ? '' : `<div class="set-row"><span>Music</span>${set('music', [[null, 'None'], ['warm', 'Warm'], ['bright', 'Bright'], ['calm', 'Calm']], f.music)}</div>`}
        ${launch(f) && !demo(f) ? '' : `<div class="set-row"><span>Captions</span>${set('captions', [[true, 'On'], [false, 'Off']], f.captions)}</div>`}
        ${launch(f) ? '' : `<div class="set-row"><span>Shape</span>${set('aspect', Object.entries(SHAPES).map(([k, [w]]) => [k, w]), f.aspect)}</div>`}
        <div class="set-row"><span>Aim for</span>${set('seconds', LENGTHS[f.kind].map(n => [n, `${n}s`]), f.brief.seconds)}</div>
        <div class="set-row acts"><button class="btn btn-sm btn-ghost" data-go="signIn" ${f.product.url ? '' : 'disabled'}>Sign in on the set</button><button class="btn btn-sm btn-ghost" data-go="copy" ${launch(f) ? 'hidden' : ''}>Copy the script</button>${launch(f) && f.scenes.length ? `<button class="btn btn-sm btn-ghost" data-go="relift" data-tip="Bring in the product's parts as they are today">Take the parts again</button>` : ''}<span class="grow"></span><button class="btn btn-sm btn-ghost" data-go="trash">Move to Trash</button></div>`
      $id('setUrl').onchange = e => act('set', { product: { url: e.target.value } })
      if ($id('setVoice')) $id('setVoice').onchange = e => { const i = e.target.value.indexOf(':'); act('set', { voice: { kind: e.target.value.slice(0, i), id: e.target.value.slice(i + 1) || null } }) }
    }
    const p = pop(btn, '', 'pop-set')
    st.draw = () => { const a = document.activeElement; if ($id('filmPop') === p && !(a && p.contains(a) && /INPUT|SELECT/.test(a.tagName))) draw(p) }
    draw(p)
    p.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return
      const k = b.parentNode.dataset.k, g = b.dataset.go
      if (k) { const x = b.dataset.v; b.blur(); await act('set', { [k]: k === 'seconds' || k === 'bpm' ? +x : k === 'captions' ? x === 'true' : k === 'music' ? x || null : x }) }
      if (g) closePop()
      if (g === 'signIn') signIn()
      if (g === 'relift') act('relift')
      if (g === 'copy') { await act('copyScript'); say('The script is on the clipboard.', 'ok') }
      if (g === 'trash') bin(st.id, st.film.name)
    }
  }
  // What somebody would want to know before the film leaves: said once, never in the way
  function warned(f) {
    const name = id => (f.scenes.find(s => s.id === id) || {}).title || id, small = f.notes.filter(n => n.phone), open = doubts(f), out = []
    const list = l => (l.length < 3 ? l.join(' and ') : `${l.slice(0, 2).join(', ')} and ${l.length - 2} more`)
    const off = f.notes.filter(n => !n.phone), where = [...new Set(off.map(n => n.scene).filter(Boolean))]
    if (off.length) out.push({ say: off.length === 1 ? off[0].say : where.length ? `Something looks wrong in ${list(where.map(name))}.` : `${off.length} things look wrong in this film.`, go: 'Fix it', ask: `Put these right and change nothing else. ${off.map(n => `${n.scene ? `${n.scene}: ` : ''}${n.say}${n.fix ? ` ${n.fix}` : ''}`).join(' ')} Keep the story, the lines and the length.` })
    if (small.length) out.push({ say: `Small words will be hard to read on a phone: ${list(small.map(n => name(n.scene)))}.`, go: 'Go closer', ask: `Some of the product's words are too small for a phone. ${small.map(n => `${n.scene}: ${n.say} ${n.fix}`).join(' ')} Keep the story, the lines and the length.` })
    if (open.length) out.push({ say: open.length === 1 ? open[0].say : `${open.length} lines may not be exactly true.`, go: 'Put it right', ask: open.map(d => `${d.scene}: ${d.say} ${d.fix}`).join(' ') })
    return out
  }
  function exportSheet() {
    const f = st.film, c = f.cut, others = Object.entries(SHAPES).filter(([k]) => k !== f.aspect)
    const p = pop($id('filmNext'), `<div class="out-file" draggable="true"><i style="background-image:url('${url(f.poster || (f.scenes.find(s => s.take && s.take.still) || { take: {} }).take.still)}')"></i><div><b>${esc(f.name)}</b><small>${clock(c.seconds)}, ${c.width} by ${c.height}, MP4</small></div></div>
      ${warned(f).map(w => `<div class="out-warn">${icon('warning-circle')}<span>${esc(w.say)}</span>${st.crew ? `<button class="btn btn-sm btn-ghost" data-warn="${esc(w.ask)}">${w.go}</button>` : ''}</div>`).join('')}
      <button class="pop-row" data-out="mp4">${icon('download-simple')} Save the film</button>
      <button class="pop-row" data-out="srt" ${launch(f) && !demo(f) ? 'hidden' : ''}>${icon('closed-captioning')} Save the captions</button>
      <button class="pop-row" data-out="show">${icon('folder-open')} Show it in Finder</button>
      <hr>${others.map(([k, [w]]) => `<button class="pop-row" data-shape="${k}">${icon('sparkle')} Make a ${w.toLowerCase()} one too</button>`).join('')}
      <button class="pop-row" data-out="again">${icon('arrow-clockwise')} ${launch(f) ? 'Take the product\'s parts again' : 'Shoot it all again'}</button>`, 'pop-out')
    p.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return
      closePop()
      if (b.dataset.warn) return ask(b.dataset.warn)
      if (b.dataset.shape) return reshape(b.dataset.shape)
      if (b.dataset.out === 'show') return act('reveal')
      if (b.dataset.out === 'again' && launch(f)) { if (await act('relift')) after(await act('go')); return }
      if (b.dataset.out === 'again') { const ids = f.scenes.filter(s => s.kind === 'screen' && s.by === 'fetch').map(s => s.id); const r = await act('shoot', ids); if (r && !r.failed.length) after(await act('go')); return }
      // Lines changed since they were last read are read before the film leaves. What is doubted
      // is said once, over the same button, and the person decides.
      if (b.dataset.out === 'mp4' && f.unread && st.crew) {
        say('Checking the changed words against the product first.', 'ok', 4000)
        const id = st.id; await act('check'); if (st.id !== id || view() !== 'film') return
        const now = await act('get'); if (now) paint(now)
        if (now && doubts(now).length) return exportSheet()
      }
      const file = await act('export', b.dataset.out)
      if (file) say(`Saved to ${file.replace(/^\/Users\/[^/]+/, '~')}`, 'ok', 8000, { go: { name: 'Show it', icon: 'folder', go: () => ipcRenderer.send('reveal', file) } })
    }
  }

  // ── what can be done with a film or a scene, where it lies ───────────────
  const doTo = async (id, verb, ...a) => { const r = await ipcRenderer.invoke('film-do', id, verb, ...a); if (!r.ok && !r.stopped) say(r.error, 'bad', 6500); return r.ok ? r.value : undefined }
  async function bin(id, name) {
    const x = await doTo(id, 'trash'); if (!x) return
    if (st.id === id) { st.id = null; st.film = null; if (view() === 'film') show('films') }
    refresh()
    say(`${name} is in the Trash`, '', 8000, { undo: () => doTo(id, 'putBack', x).then(refresh), onGone: how => { if (how !== 'undo') doTo(id, 'trashed', x) } })
  }
  async function inLook(id) {
    const f = st.film && st.film.id === id ? st.film : await doTo(id, 'get'); if (!f) return
    Object.assign(start, { kind: 'launch', like: f.id, seconds: LENGTHS.launch.includes(f.brief.seconds) ? f.brief.seconds : 25, aspect: f.aspect }); show('films'); paintPicks()
    const s = f.product.source
    if (s && s.path) home.point({ id: `project:${s.path}`, name: f.product.name || s.path.split('/').pop(), icon: 'folder', data: { kind: 'project', name: f.product.name, path: s.path } }); else if (f.product.url) home.type(`${home.draft.text} ${f.product.url} `.trimStart())
    home.focus()
  }
  async function copy(id) { const n = await doTo(id, 'copy'); if (n) { await refresh(); open(n) } }
  async function takeOut(s) {
    const x = st.film.scenes.find(y => y.id === s), id = st.id; if ((await act('remove', s)) === undefined) return
    const at = ((await act('get')) || {}).rev
    say(`${x.title || 'The scene'} is out`, '', 8000, { undo: () => { if (st.id === id && st.film.rev !== at) return say('Something else was changed since. Undo at the top goes back one step at a time.'); doTo(id, 'undo') } })
  }
  function filmMenu(id, x, y) {
    const f = st.list.find(o => o.id === id); if (!f) return
    Bussin.menu(x, y, f.name, [
      { id: 'open', name: 'Open', icon: 'play', go: () => { open(id) } },
      { id: 'name', name: 'Rename', icon: 'edit', go: () => { open(id).then(() => { const n = $id('filmName'); if (n) { n.focus(); n.select() } }) } },
      { id: 'copy', name: 'Make a copy', icon: 'copy', go: () => copy(id) },
      ...(f.scenes ? [{ group: 'made', items: [
        ...Object.entries(SHAPES).filter(([k]) => k !== f.aspect).map(([k, [w]]) => ({ id: k, name: `Make a ${w.toLowerCase()} one`, icon: k === '9:16' ? 'phone' : 'tiles', go: () => { open(id).then(() => reshape(k)) } })),
        ...(f.kind === 'launch' && f.direction ? [{ id: 'like', name: 'New film in this look', icon: 'tune', go: () => { inLook(id) } }] : [])] }] : []),
      { group: 'end', items: [{ id: 'show', name: 'Show in Finder', icon: 'folder', go: () => doTo(id, 'reveal') }, { id: 'bin', name: 'Move to Trash', icon: 'bin', off: f.busy ? 'Stop it first' : false, go: () => { bin(id, f.name) } }] },
    ])
  }
  function sceneMenu(id, x, y) {
    const f = st.film, i = f.scenes.findIndex(s => s.id === id), s = f.scenes[i], on = !!(f.busy || st.live), wait = on && 'When Biscuit is done'
    if (!s) return
    pick(id, st.showing)
    Bussin.menu(x, y, s.title || `Scene ${i + 1}`, [
      ...(st.crew ? [{ id: 'about', name: 'Ask Biscuit about it', icon: 'chat', go: () => { about(id) } }] : []),
      ...(s.kind === 'screen' ? [s.by === 'you' ? { id: 'record', name: s.take ? 'Film it again' : 'Film it', icon: 'video', off: wait, go: () => { record(id) } } : { id: 'shoot', name: s.take ? 'Shoot it again' : 'Shoot it', icon: 'video', off: wait, go: () => { shoot(id) } },
        { id: 'file', name: 'Use a recording', icon: 'upload', off: wait, go: () => { act('pickFile', id) } }] : []),
      { group: 'where', items: [
        { id: 'twin', name: 'Duplicate', icon: 'copy', off: wait, go: async () => { const n = await act('twin', id); if (n) pick(n) } },
        { id: 'up', name: 'Move earlier', icon: 'up', off: i ? wait : 'It is the first', go: () => { act('move', id, i - 1) } },
        { id: 'down', name: 'Move later', icon: 'down', off: i < f.scenes.length - 1 ? wait : 'It is the last', go: () => { act('move', id, i + 1) } }] },
      { group: 'end', items: [{ id: 'out', name: 'Take it out', icon: 'bin', off: wait, go: () => { takeOut(id) } }] },
    ])
  }
  document.addEventListener('contextmenu', e => {
    if (e.target.closest('[contenteditable],textarea,input,.bsn')) return
    const f = e.target.closest('[data-film]'), s = e.target.closest('#script .scene, #strip .piece')
    if (f) { e.preventDefault(); filmMenu(f.dataset.film, e.clientX, e.clientY) } else if (s) { e.preventDefault(); sceneMenu(s.dataset.id, e.clientX, e.clientY) }
  })
  ipcRenderer.on('film-open', (e, id) => open(id))
  ipcRenderer.on('film-news', (e, n) => { if (n.id === st.id && view() === 'film') return; say(n.title, n.bad ? 'bad' : 'ok', 9000, { says: n.bad ? `${n.name}: ${n.says}` : n.name, go: { name: n.go, icon: 'play', go: () => open(n.id) } }) })

  // ── wiring ───────────────────────────────────────────────────────────────
  ipcRenderer.on('film', (e, f) => { if (f.id !== st.id) return refreshSoon(); const was = st.film && st.film.busy; if (!f.busy) st.peek = null; if (view() === 'film' || $id('script')) paint(f); if (st.draw) st.draw(); if (!!was !== !!f.busy) refreshSoon() })
  ipcRenderer.on('film-talk', (e, t) => { if (t.id !== st.id) return; st.talk = t.talk; st.live = t.live; st.reading = !!t.reading; if (st.film) paint(st.film) })
  ipcRenderer.on('film-peek', (e, p) => { if (p.id !== st.id) return; st.peek = p.pic; const i = $id('stageLive'); if (i) i.src = p.pic })
  let soon = null
  const refreshSoon = () => { clearTimeout(soon); soon = setTimeout(refresh, 200) }
  ipcRenderer.on('films', refreshSoon)
  document.addEventListener('click', e => { const b = e.target.closest('[data-film]'); if (b) open(b.dataset.film) })
  function begun(p) { show('films'); if (!home) return; if (p) home.point({ id: `project:${p.path}`, name: p.name, icon: 'folder', data: { kind: 'project', name: p.name, path: p.path, source: p.source } }); home.focus() }
  // The box of the page that is up: Command J goes to it, and words found nowhere are put in it
  function talk(text) { const b = view() === 'film' ? talkBox : home; if (!b || (view() === 'film' && !st.crew)) return false; if (text) b.type(text); else b.focus(); return true }
  $id('sideNew').onclick = () => begun()
  document.addEventListener('keydown', e => {
    if (view() !== 'film' || !st.film || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName) || (document.activeElement && document.activeElement.closest('.bsn'))) return
    const i = st.film.scenes.findIndex(s => s.id === st.at)
    if (e.key === ' ') { e.preventDefault(); toggle() }
    if (e.key === 'ArrowDown' && st.film.scenes[i + 1]) { e.preventDefault(); pick(st.film.scenes[i + 1].id, st.showing) }
    if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); pick(st.film.scenes[i - 1].id, st.showing) }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.metaKey) { const v = media(); if (v && v.duration) { e.preventDefault(); v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 5 : 1))) } }
    if (e.key === 'f' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); full() }
    if (e.key === 'm' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); quiet() }
    if (e.key === '>' || e.key === '<') { e.preventDefault(); faster(e.key === '>' ? 1 : -1) }
    const s = st.film.scenes[i], idle = !st.film.busy && !st.live
    if (e.key === 'Backspace' && s && idle && !document.fullscreenElement) { e.preventDefault(); takeOut(s.id) }
    if (e.key === 'd' && e.metaKey && s && idle) { e.preventDefault(); act('twin', s.id).then(n => n && pick(n)) }
    if (e.key === 'Enter' && e.metaKey && idle) { e.preventDefault(); next() }
    if (e.key === 'z' && e.metaKey) { e.preventDefault(); act(e.shiftKey ? 'redo' : 'undo') }
  })
  window.addEventListener('focus', () => { ipcRenderer.invoke('film-crew').then(c => { st.crew = c; paintCrewLine() }); if (st.id && view() === 'film') act('get').then(f => f && paint(f)) })
  window.films = { start: begun, talk, copy, open, refresh, state: st, onShow: v => { if (live.warming && !live.then) toStage({ wait: 700 }); if (v === 'films') refresh(); if (v === 'film' && !st.id) return show('films'); window.side.onShow(v) } }

  ipcRenderer.invoke('film-crew').then(c => { st.crew = c; paintHome(); refresh(); window.side.onShow(view()) })
})()
