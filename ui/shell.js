// The sidebar. Renderer, after app.js.
//
// It answers two things at a glance: where you are, and what every film is doing. A film's
// mark is its own picture; a line runs round it while an agent works, and the words under
// its name are the same words the film's own page says. What waits for the person lies at
// the foot and is answered there.
;(function () {
  'use strict'
  const { ipcRenderer } = require('electron')
  const { pathToFileURL } = require('url')
  const root = document.documentElement, side = document.getElementById('side'), $id = i => document.getElementById(i)
  const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const icon = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`
  const clock = s => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`
  const kept = { get: k => { try { return localStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch {} } }

  // ── what a film is doing, in a few plain words ───────────────────────────
  const DOING = { shoot: 'Filming it', lift: 'Taking the real parts', mend: 'Finding another way', write: 'Writing it' }
  const NEXT = { write: 'Nothing in it yet', direct: 'Choose what it shows', shoot: 'Ready to film', record: 'One scene is yours to film', cut: 'Ready to make', export: 'Finished' }
  const at = new Map()                       // film id -> { live, busy }
  function says(f) {
    const x = at.get(f.id) || {}, b = x.busy || (typeof f.busy === 'object' && f.busy) || null
    if (b) return { hot: true, p: b.of > 1 ? b.done / b.of : null, words: b.doing === 'cut' ? `Making it${b.of === 100 ? `, ${b.done}%` : ''}` : b.of > 1 && b.of < 100 ? `${DOING[b.doing] || 'Working on it'}, ${Math.min(b.of, b.done + 1)} of ${b.of}` : DOING[b.doing] || 'Working on it' }
    if (x.live) return { hot: true, p: null, words: f.scenes && (f.scenes.length || f.scenes > 0) ? 'Changing it' : f.kind === 'demo' && f.next && f.next.do === 'write' ? 'Finding its features' : f.kind !== 'walk' ? 'Directing it' : 'Writing it' }
    return { hot: false, words: NEXT[f.next.do] || '' }
  }

  // ── the films ────────────────────────────────────────────────────────────
  const SHAPE = { '1:1': ', square', '9:16': ', tall' }
  let list = [], open = null
  const news = new Set()                     // finished while the person was elsewhere
  const here = id => id === open && root.dataset.view === 'film'
  const pic = f => (f.poster ? `style="background-image:url('${pathToFileURL(f.poster).href.replace(/'/g, '%27')}?v=${f.updated}')"` : '')
  function row(f) {
    const s = says(f)
    return { sig: JSON.stringify([f.name, f.poster, s.words, s.p, f.seconds, here(f.id), news.has(f.id)]), hot: s.hot, html:
      `<span class="side-mark">${s.hot ? `<i class="side-heat" ${s.p == null ? '' : `data-of style="--p:${s.p}"`}></i>` : ''}<i class="side-pic" ${pic(f)}>${f.poster ? '' : icon('film-strip')}</i>${news.has(f.id) ? '<i class="side-dot"></i>' : ''}</span>
       <span class="side-words"><b>${esc(f.name.replace(/, (square|tall)$/, ''))}</b><small>${esc(s.words)}${SHAPE[f.aspect] || ''}</small></span><span class="side-end">${f.scenes ? clock(f.seconds) : ''}</span>` }
  }
  // Rows are kept and only what changed is drawn again: a list rebuilt on every word an
  // agent says loses the pointer, the scroll and the running line
  function films(next) {
    // the list says who is being worked on too, since a page that was just opened heard nothing before
    if (next) { list = next; for (const f of next) if (f.live != null) at.set(f.id, { ...(at.get(f.id) || {}), live: !!f.live }) }
    const el = $id('sideFilms'), had = new Map([...el.children].map(n => [n.dataset.film, n]))
    list.slice(0, 60).forEach((f, i) => {
      let n = had.get(f.id); had.delete(f.id)
      if (!n) { n = document.createElement('button'); n.className = 'side-line side-film'; n.dataset.film = f.id; n.dataset.follow = '' }
      const r = row(f)
      if (n.sig !== r.sig) { n.sig = r.sig; n.innerHTML = r.html; n.dataset.hot = String(r.hot); n.setAttribute('aria-current', String(here(f.id))); n.setAttribute('aria-label', `${f.name}. ${says(f).words}`) }
      n.dataset.say = f.name
      if (el.children[i] !== n) el.insertBefore(n, el.children[i] || null)
    })
    for (const n of had.values()) n.remove()
    $id('sideFilmsHead').hidden = !list.length
    turn(); face()
  }
  ipcRenderer.on('film', (e, f) => {
    const was = at.get(f.id) || {}, busy = f.busy || null
    if (was.busy && was.busy.doing === 'cut' && !busy && f.fresh && !here(f.id)) news.add(f.id)
    at.set(f.id, { ...was, busy }); const x = list.find(y => y.id === f.id); if (x) { x.next = f.next; x.seconds = f.seconds; x.name = f.name; films() }
  })
  ipcRenderer.on('film-talk', (e, t) => { const was = at.get(t.id) || {}; if (!!was.live !== !!t.live) { at.set(t.id, { ...was, live: !!t.live }); films() } })

  // Biscuit's face is the state of the whole app
  function face() {
    const img = $id('sideFace'), hot = list.some(f => says(f).hot), pose = hot ? 'focused' : news.size ? 'excited' : 'idle', src = `./assets/mascot/${pose}.png`
    if (img.getAttribute('src') !== src) { img.src = src; img.classList.remove('face-swap'); void img.offsetWidth; img.classList.add('face-swap') }
  }

  // ── whose turn it is ─────────────────────────────────────────────────────
  const later = new Set(JSON.parse(kept.get('side-later') || '[]')), key = f => `${f.id}:${f.next.do}`
  const WAITS = {
    export: ['It is finished', 'Watch it'], cut: ['Ready to make', 'Make it'], record: ['One scene is yours', 'Film it'],
  }
  function turn() {
    const el = $id('sideTurn'), week = Date.now() - 7 * 864e5
    const waits = list.filter(f => !here(f.id) && !says(f).hot && !later.has(key(f)) && (f.next.do === 'export' ? news.has(f.id) : WAITS[f.next.do] && f.updated > week)), f = waits[0]
    const sig = f ? JSON.stringify([key(f), f.name, waits.length]) : ''
    if (el.sig === sig) return
    el.sig = sig; el.hidden = !f
    if (!f) { el.innerHTML = ''; return }
    const [what, yes] = WAITS[f.next.do]
    el.dataset.behind = waits.length > 1 ? '1' : '0'
    el.innerHTML = `<div class="side-turn-card"><button class="side-turn-top" data-turn="open" aria-label="${esc(`${what}: ${f.name}. Open it`)}"><i class="side-mark"><i class="side-pic" ${pic(f)}>${f.poster ? '' : icon('film-strip')}</i></i><span><b>${what}</b><small>${esc(f.name)}</small></span></button>
      <div class="side-turn-acts"><button class="btn btn-sm btn-ghost" data-turn="later">Later</button><button class="btn btn-sm" data-turn="yes">${yes}</button></div></div>`
    el.onclick = e => {
      const b = e.target.closest('[data-turn]'); if (!b) return
      if (b.dataset.turn === 'later') { later.add(key(f)); news.delete(f.id); kept.set('side-later', JSON.stringify([...later].slice(-80))); return films() }
      if (b.dataset.turn === 'yes' && f.next.do === 'cut') { ipcRenderer.invoke('film-do', f.id, 'go'); at.set(f.id, { ...(at.get(f.id) || {}), busy: { doing: 'cut', done: 0, of: 100 } }); return films() }
      window.films.open(f.id)
    }
  }

  // ── one tile goes with the pointer ───────────────────────────────────────
  const tile = side.querySelector('.side-tile'), inside = side.querySelector('.side-in')
  let last = null
  const hide = () => { last = null; tile.style.opacity = '0' }
  side.addEventListener('pointermove', e => {
    const el = e.target.closest('[data-follow]')
    if (el === last) return
    if (!el || el.disabled || el.matches('[aria-selected="true"],[aria-current="true"]')) return hide()
    const o = inside.getBoundingClientRect(), r = el.getBoundingClientRect()
    tile.style.transitionProperty = last ? '' : 'opacity'          // the first is simply there; only from line to line does it travel
    Object.assign(tile.style, { opacity: '1', width: `${r.width}px`, height: `${r.height}px`, transform: `translate(${r.left - o.left}px, ${r.top - o.top}px)` })
    last = el
  })
  side.addEventListener('pointerleave', hide); side.addEventListener('scroll', hide, true); side.addEventListener('click', () => setTimeout(hide, 0))

  // ── folding ──────────────────────────────────────────────────────────────
  // The card closes over its words while the page slides once to its new place. The page is
  // laid out one time, not on every frame of the way.
  const want = { rest: kept.get('side-folded') === '1', editor: true }
  const where = () => (root.dataset.view === 'editor' ? 'editor' : 'rest')
  function fold(on, how) {
    const now = root.dataset.side === 'folded'
    if (now === on) return
    const slide = how !== 'still' && !matchMedia('(prefers-reduced-motion: reduce)').matches, page = $id('stage'), from = slide && page.getBoundingClientRect().left
    root.dataset.side = on ? 'folded' : 'open'
    side.querySelectorAll('[data-say]').forEach(n => { on ? n.setAttribute('data-tip', n.dataset.say) : n.removeAttribute('data-tip') })
    $id('sideFold').setAttribute('data-tip', on ? 'Show the names' : 'Fold the sidebar')
    hide()
    if (slide) page.animate([{ transform: `translateX(${from - page.getBoundingClientRect().left}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' })
  }
  const toggle = () => { const on = root.dataset.side !== 'folded'; want[where()] = on; if (where() === 'rest') kept.set('side-folded', on ? '1' : '0'); fold(on) }
  $id('sideFold').onclick = toggle
  document.addEventListener('keydown', e => { if (e.key === '\\' && e.metaKey) { e.preventDefault(); toggle() } })
  $id('sideBrand').onclick = () => show('films')

  // ── a segment slides to where it was pressed ─────────────────────────────
  document.addEventListener('click', e => {
    const b = e.target.closest('.pick-set button'); if (!b || b.disabled) return
    const set = b.parentNode, was = set.querySelector('[aria-pressed="true"]'); if (!was || was === b) return
    const a = was.getBoundingClientRect(), t0 = performance.now(), v = b.dataset.v || b.dataset.bar, name = set.dataset.k || set.dataset.set || set.dataset.pick || ''
    const look = () => {
      // the control may have been drawn again by the answer to the press
      const n = b.isConnected ? b : [...document.querySelectorAll('.pick-set')].filter(s => (s.dataset.k || s.dataset.set || s.dataset.pick || '') === name).flatMap(s => [...s.children]).find(x => (x.dataset.v || x.dataset.bar) === v)
      if (n && n.getAttribute('aria-pressed') === 'true') { const r = n.getBoundingClientRect(); n.animate([{ transform: `translateX(${a.left - r.left}px)`, width: `${a.width}px` }, { transform: 'none', width: `${r.width}px` }], { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)', pseudoElement: '::before' }); return }
      if (performance.now() - t0 < 700) requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  }, true)

  window.side = {
    films, says,
    onShow(v) { $id('sideNew').setAttribute('aria-current', String(v === 'films')); if (v === 'film') news.delete(open); fold(want[v === 'editor' ? 'editor' : 'rest'], v === 'editor' || root.dataset.was === 'editor' ? 'still' : ''); root.dataset.was = v; films() },
    opened(id) { open = id; news.delete(id); films() },
  }
  fold(want.rest, 'still')
})()
