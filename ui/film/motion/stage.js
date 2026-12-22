// The motion stage. Renderer, in a page with no Node and no network.
//
// A film here is a list of shots on one clock, and every frame is worked out from the
// time alone: seek(t) puts everything where it is at t, whatever came before. That is
// what lets a busy Mac draw it slowly and still have it move perfectly, lets one shot be
// drawn again without the rest, and lets a frame be drawn several times inside its own
// sixtieth of a second, which is a real shutter and not a blur filter.
//
// A shot is a piece of page (html, css) and a few lines saying what moves (js), written
// against the `s` below. Real parts of the product arrive as pieces: the elements
// themselves, lifted off the page with their styles, so they stay sharp at any size and
// each part of them can be moved.
;(() => {
  'use strict'
  const $ = id => document.getElementById(id)
  // V is where a scene is laid out and looked at. It is the whole frame, unless what is said is
  // set as captions: those have a strip of their own, and nothing of the product goes under it.
  let W = 1920, H = 1080, V = { x: 0, y: 0, w: 1920, h: 1080, own: false }, FPS = 60, film = null, shots = [], cues = [], notes = [], fxs = []

  // ── easing ───────────────────────────────────────────────────────────────
  function bez(x1, y1, x2, y2) {
    const f = (a, b, t) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t
    return x => { if (x <= 0) return 0; if (x >= 1) return 1
      let lo = 0, hi = 1, t = x
      for (let i = 0; i < 24; i++) { const v = f(x1, x2, t); if (Math.abs(v - x) < 1e-5) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2 }
      return f(y1, y2, t) }
  }
  // a spring said by its damping: 1 never passes its mark, .8 is a premium settle, .5 plays
  function spring(z) { const w = 6.4 / z
    if (z >= 1) return x => (x >= 1 ? 1 : 1 - Math.exp(-6.4 * x) * (1 + 6.4 * x) / 1)
    const d = w * Math.sqrt(1 - z * z)
    return x => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-z * w * x) * (Math.cos(d * x) + (z * w / d) * Math.sin(d * x))) }
  const EASE = {
    linear: x => x,
    arrive: bez(0.16, 1, 0.3, 1),       // lands on a long tail
    settle: bez(0.22, 0.8, 0.24, 1),
    move: bez(0.5, 0, 0.3, 1),          // a camera, or a colour: eases both ways
    glide: bez(0.42, 0, 0.3, 1),
    hand: x => x * x * x * (10 - 15 * x + 6 * x * x),   // how an arm really moves: never faster than it must
    leave: bez(0.6, 0, 0.9, 0.3),       // gone faster than it came
    whip: bez(0.86, 0, 0.1, 1),
    spring: spring(0.78), bounce: spring(0.52), snap: spring(0.92),
  }
  let HOUSE = 'arrive'                    // how things land in this film unless a move says otherwise
  const ease = e => (typeof e === 'function' ? e : EASE[e] || (Array.isArray(e) ? bez(...e) : typeof e === 'number' ? spring(e) : EASE[HOUSE] || EASE.arrive))
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
  const mix = (a, b, p) => a + (b - a) * p

  // ── values ───────────────────────────────────────────────────────────────
  const MOVE = { x: 0, y: 0, z: 0, rotate: 0, rotateX: 0, rotateY: 0, scale: 1, scaleX: 1, scaleY: 1, skewX: 0, press: 0 }
  const SOFT = { blur: 0, bright: 1, sat: 1 }
  const isColour = v => typeof v === 'string' && /^(#|rgb|hsl|oklch|oklab|color|transparent$|[a-z]+$)/i.test(v.trim()) && CSS.supports('color', v.trim())
  function between(a, b, p) {
    if (typeof a === 'number' && typeof b === 'number') return mix(a, b, p)
    // nothing is nothing in any unit: 115% to 0 is 115% to 0%
    const unit = v => (typeof v === 'string' ? (/^-?[\d.]+(px|%|em|rem|vw|vh|deg)$/.exec(v.trim()) || [])[1] : null)
    if (typeof b === 'number' && unit(a)) b += b ? 'px' : unit(a); else if (typeof a === 'number' && unit(b)) a += a ? 'px' : unit(b)
    if (unit(a) && unit(b) && unit(a) !== unit(b)) return p <= 0 ? a : p >= 1 ? b : `calc(${a} * ${1 - p} + ${b} * ${p})`
    if (p <= 0) return a; if (p >= 1 && a === b) return b
    if (isColour(a) && isColour(b)) return `color-mix(in oklab, ${b} ${(clamp(p) * 100).toFixed(2)}%, ${a})`
    // two strings of one shape: their numbers move and the rest stays
    const re = /-?\d*\.?\d+(?:e-?\d+)?/g, x = String(a).match(re), y = String(b).match(re)
    if (!x || !y || x.length !== y.length) return p < 0.5 ? a : b
    let i = 0
    return String(b).replace(re, () => { const v = mix(+x[i], +y[i], p); i++; return String(Math.round(v * 1000) / 1000) })
  }
  const kebab = k => (k.startsWith('--') ? k : k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()))
  function rest(el, k) {
    if (k in MOVE) return MOVE[k]; if (k in SOFT) return SOFT[k]
    const v = getComputedStyle(el).getPropertyValue(kebab(k)).trim()
    if (k === 'opacity') return +v
    if (k === 'clipPath' && v === 'none') return 'inset(0% 0% 0% 0%)'
    return v
  }

  // ── tracks: what moves, from what to what, and when ──────────────────────
  function track(shot, el, k) {
    let m = shot.tracks.get(el); if (!m) shot.tracks.set(el, m = new Map())
    let l = m.get(k); if (!l) m.set(k, l = { base: undefined, segs: [] })
    return l
  }
  const leaving = g => { const v = (1 - g.ease(0.98)) / 0.02; return v > 0.4 ? v / (g.t1 - g.t0) : 0 }
  function settle(shot) {
    operate(shot)
    for (const [el, m] of shot.tracks) {
      shot.own.set(el, el.style ? { transform: getComputedStyle(el).transform, filter: getComputedStyle(el).filter } : null)
      for (const [k, l] of m) {
        l.base = el === shot.cam ? shot.cam[k] : rest(el, k)
        l.segs.sort((a, b) => a.t0 - b.t0)
        l.segs.forEach((g, i) => {
          if (g.from === undefined) g.from = i ? at(l, g.t0, i - 1) : l.base
          if (g.to === undefined) g.to = l.base
          // px said as a number for a property that has a unit
          for (const w of ['from', 'to']) if (typeof g[w] === 'number' && typeof l.base === 'string' && /px$/.test(l.base)) g[w] += 'px'
          // still going when its scene is over: it goes on through the turn, and does not stop dead in view
          if (k in MOVE && typeof g.from === 'number' && typeof g.to === 'number' && g.t1 > g.t0 && g.t1 >= shot.dur - 0.03) g.on = leaving(g)
        })
      }
    }
  }
  function at(l, t, last = l.segs.length - 1) {
    let g = null
    for (let i = last; i >= 0; i--) if (l.segs[i].t0 <= t + 1e-9) { g = l.segs[i]; break }
    if (!g) { const f = l.segs[0]; return f && f.hold ? f.from : l.base }
    if (g.t1 <= g.t0 || t >= g.t1) return g.on && t > g.t1 ? mix(g.from, g.to, 1 + g.on * (t - g.t1)) : g.to
    return between(g.from, g.to, g.ease((t - g.t0) / (g.t1 - g.t0)))
  }
  function pose(shot, t) {
    for (const [el, m] of shot.tracks) {
      const v = {}; for (const [k, l] of m) v[k] = at(l, t)
      const own = shot.own.get(el), st = el.style
      let moved = false, soft = false
      for (const k in v) { if (k in MOVE) moved = true; else if (k in SOFT) soft = true; else st.setProperty(kebab(k), String(v[k])) }
      if (moved) {
        const g = (k, d) => (k in v ? (typeof v[k] === 'number' ? v[k] : v[k]) : d), len = q => (typeof q === 'number' ? q + 'px' : q), press = 1 - 0.055 * g('press', 0)
        el.__move = `translate3d(${len(g('x', 0))},${len(g('y', 0))},${len(g('z', 0))}) rotateX(${g('rotateX', 0)}deg) rotateY(${g('rotateY', 0)}deg) rotate(${g('rotate', 0)}deg) scale(${g('scale', 1) * g('scaleX', 1) * press},${g('scale', 1) * g('scaleY', 1) * press}) skewX(${g('skewX', 0)}deg)${own && own.transform !== 'none' ? ' ' + own.transform : ''}`
        st.transform = el.__move
      }
      if (soft) { const b = v.blur || 0; st.filter = `${own && own.filter !== 'none' ? own.filter + ' ' : ''}${b > 0.05 ? `blur(${b.toFixed(2)}px) ` : ''}${'bright' in v ? `brightness(${v.bright}) ` : ''}${'sat' in v ? `saturate(${v.sat})` : ''}`.trim() || 'none' }
    }
  }

  // ── the camera ───────────────────────────────────────────────────────────
  // Where it looks and how close. Closeness runs on a log scale and the pan follows it, so
  // a move that does both goes to its subject in a straight line, as a lens would.
  const STILL = () => ({ x: V.w / 2, y: V.h / 2, s: 1, r: 0, rx: 0, ry: 0 })
  function aimed(shot, t, last = shot.lens.length - 1) {
    const l = shot.lens
    let i = -1; while (i < last && l[i + 1].t0 <= t + 1e-9) i++
    if (i < 0) return l.length ? l[0].from : STILL()
    const g = l[i], a = g.from, b = g.to
    let p = g.t1 > g.t0 ? g.ease(clamp((t - g.t0) / (g.t1 - g.t0))) : 1
    if (g.on && t > g.t1) p = 1 + g.on * (t - g.t1)
    const s = Math.exp(mix(Math.log(a.s), Math.log(b.s), p)), q = Math.abs(a.s - b.s) < 1e-3 ? p : (1 / a.s - 1 / s) / (1 / a.s - 1 / b.s)
    return { x: mix(a.x, b.x, q), y: mix(a.y, b.y, q), s, r: mix(a.r, b.r, p), rx: mix(a.rx, b.rx, p), ry: mix(a.ry, b.ry, p) }
  }
  // A camera has weight. Where it is said to look is averaged over a moment either side, so a
  // drift that turns into a move, or a move cut short by the next one, is one path and not
  // two with a jerk between. A scene opens exactly where it was told to.
  const TAPS = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map(x => [x, 0.5 + 0.5 * Math.cos(Math.PI * x * 0.9)])
  function lens(shot, t) {
    // a move given its own start, later in a scene, is a cut and stays one
    let lo = 0, hi = Infinity; shot.lens.forEach((g, i) => { if (i && g.set) { if (g.t0 <= t + 1e-9) lo = g.t0; else hi = Math.min(hi, g.t0) } })
    const h = Math.min(shot.weight ?? 0.13, Math.max(0, t - lo), hi - t - 1e-6); if (shot.lens.length < 2 || h < 0.004) return aimed(shot, t)
    const c = { x: 0, y: 0, s: 0, r: 0, rx: 0, ry: 0 }; let n = 0
    for (const [x, w] of TAPS) { const o = aimed(shot, t + x * h); n += w; for (const k in c) c[k] += w * (k === 's' ? Math.log(o.s) : o[k]) }
    for (const k in c) c[k] /= n
    c.s = Math.exp(c.s); return c
  }
  // How far the picture goes between two aims, in pixels of the frame
  // the box a part is drawn in, whatever page it was lifted with, and where its contents begin
  const card = q => [q, ...q.querySelectorAll('*')].filter(n => n.offsetWidth && solidity(getComputedStyle(n).backgroundColor) > 0.8).sort((x, y) => y.offsetWidth * y.offsetHeight - x.offsetWidth * x.offsetHeight)[0] || q.querySelector('.piece') || q
  const within = n => { while (n.children.length === 1 && n.firstElementChild.children.length) n = n.firstElementChild; return n }

  const swing = (a, b) => { const z = Math.max(a.s, b.s); return Math.hypot((a.x - b.x) * z, (a.y - b.y) * z) + Math.abs(Math.log(a.s / b.s)) * W * 0.5 + (Math.abs(a.r - b.r) + Math.abs(a.rx - b.rx) + Math.abs(a.ry - b.ry)) * W * 0.006 }
  // What was asked of the camera and the hand, made into something a person could operate:
  // a move gets the time its distance needs. Only a whip is let off, since that is its point.
  const REACH = 2500, ARM = 2300
  function operate(shot) {
    const l = shot.lens, k = Math.max(W, H) / 1920
    l.sort((a, b) => a.t0 - b.t0)
    l.forEach((g, i) => {
      if (i && !g.set) g.from = aimed(shot, g.t0, i - 1)
      const need = swing(g.from, g.to) / (REACH * k) * (g.free ? 1 : 0), d = g.t1 - g.t0
      if (d > 0.05 && need > d) g.t1 = g.t0 + Math.min(need, d * 1.8)
      if (g.t1 >= shot.dur - 0.03) g.on = leaving(g)
    })
    if (l.some(g => g.whip)) shot.weight = 0.05
    // the hand arrives when it was told to, so it sets off sooner
    const h = shot.hand; h.sort((a, b) => a.t0 - b.t0)
    h.forEach((g, i) => { const from = i ? spot(h[i - 1]) : null, to = spot(g), far = Math.hypot(to.x - (from ? from.x : W * 0.86), to.y - (from ? from.y : H + 60)) / k
      const need = 0.24 + far / ARM, first = i ? h[i - 1].t1 + 0.04 : 0
      if (g.t1 - g.t0 < need) g.t0 = Math.min(g.t0, Math.max(first, g.t1 - need))
      // no room to come all the way: it is already on its way when we first see it
      if (!i) g.near = clamp((g.t1 - g.t0 - 0.24) * ARM / Math.max(1, far), 0.12, 1) })
  }
  const spot = g => { if (g.pt) return { x: V.x + g.pt[0] * V.w, y: V.y + g.pt[1] * V.h }; if (!g.el) return { x: V.x + V.w / 2, y: V.y + V.h }; const r = g.el.getBoundingClientRect(); return { x: r.x + r.width / 2 + g.dx, y: r.y + r.height / 2 + g.dy } }
  // an element's place in its shot's own space, before anything has moved it
  function place(shot, el) {
    let r = el.getBoundingClientRect(); const o = shot.world.getBoundingClientRect(), k = o.width / V.w || 1
    return { x: (r.x - o.x) / k, y: (r.y - o.y) / k, w: r.width / k, h: r.height / k }
  }

  // ── words ────────────────────────────────────────────────────────────────
  function split(el, by) {
    if (el.__split === by) return [...el.querySelectorAll('.fx-w')]
    el.__split = by
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), texts = []
    while (walk.nextNode()) texts.push(walk.currentNode)
    const seg = by === 'letters' && window.Intl && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null
    for (const n of texts) {
      if (!n.data.trim()) continue
      const f = document.createDocumentFragment()
      for (const w of n.data.split(/(\s+)/)) {
        if (!w) continue
        if (/^\s+$/.test(w)) { f.append(document.createTextNode(' ')); continue }
        if (by !== 'letters') { const e = document.createElement('span'); e.className = 'fx-w'; e.textContent = w; f.append(e); continue }
        // letters stay inside their word, so a line never breaks through one
        const word = document.createElement('span'); word.style.cssText = 'display:inline-block;white-space:pre'
        for (const c of seg ? [...seg.segment(w)].map(x => x.segment) : [...w]) { const e = document.createElement('span'); e.className = 'fx-w'; e.textContent = c; word.append(e) }
        f.append(word)
      }
      n.replaceWith(f)
    }
    return [...el.querySelectorAll('.fx-w')]
  }
  const WORDS = {
    blur: { gap: 0.055, dur: 0.5, from: { opacity: 0, blur: 14 } },
    rise: { gap: 0.05, dur: 0.75, mask: true, from: { y: '115%' } },
    lift: { gap: 0.05, dur: 0.7, from: { opacity: 0, y: 46, blur: 8 } },
    ink: { gap: 0.075, dur: 0.35, ease: 'linear', from: { opacity: 0.16 } },
    slam: { gap: 0.09, dur: 0.42, from: { opacity: 0, scale: 1.7, blur: 18 } },
    pop: { gap: 0.045, dur: 0.6, ease: 'spring', from: { opacity: 0, scale: 0.6, y: 18 } },
    cut: { gap: 0.14, dur: 0.001, ease: 'linear', from: { opacity: 0 } },
    wipe: { gap: 0.07, dur: 0.5, ease: 'move', from: { clipPath: 'inset(-30% 110% -30% -10%)' }, to: { clipPath: 'inset(-30% -10% -30% -10%)' } },
    grow: { gap: 0.05, dur: 0.6, foot: true, from: { scaleY: 0 } },
    stamp: { gap: 0.16, dur: 0.1, ease: 'linear', from: { opacity: 0, scale: 1.3, rotate: -2.5 } },
    tumble: { gap: 0.06, dur: 0.85, ease: 'bounce', from: { opacity: 0, y: -150, rotate: 24 } },
    slide: { gap: 0.04, dur: 0.6, from: { opacity: 0, x: 160, skewX: -14 } },
    swing: { gap: 0.05, dur: 0.8, mask: true, from: { y: '110%', rotate: 7 } },
  }
  const AWAY = {
    blur: { gap: 0.02, dur: 0.24, to: { opacity: 0, blur: 12 } },
    rise: { gap: 0.02, dur: 0.34, mask: true, to: { y: '-115%' } },
    lift: { gap: 0.02, dur: 0.3, to: { opacity: 0, y: -34, blur: 6 } },
    fade: { gap: 0, dur: 0.2, to: { opacity: 0 } },
    cut: { gap: 0, dur: 0.001, to: { opacity: 0 } },
    drop: { gap: 0.03, dur: 0.5, to: { opacity: 0, y: 420, rotate: 18 } },
  }

  // ── the product at work ──────────────────────────────────────────────────
  // Footage in a film that is worked out from the time alone is a picture for each instant
  // (roll.js). The one wanted is drawn if it has arrived; whoever is writing a file waits for
  // it, and whoever is watching live sees the last one there was while the next few load.
  const LIVE = window.parent !== window, AHEAD = LIVE ? 26 : 3, KEEP = LIVE ? 60 : 12
  let reels = new Map(), due = [], dry = false
  function pic(r, k) {
    let p = r.pics.get(k); if (p) { r.pics.delete(k); r.pics.set(k, p); return p }
    p = { map: null, wait: null }; r.pics.set(k, p)
    p.wait = new Promise(done => { const i = new Image(); i.onload = () => createImageBitmap(i).then(m => { if (r.pics.get(k) === p) p.map = m; else m.close(); done() }, done); i.onerror = () => { if (!r.lost) { r.lost = true; notes.push({ level: 'error', say: `Footage for "${r.name}" is missing. Film it again.` }) } done() }; i.src = `${r.url}${String(k).padStart(5, '0')}.jpg` })
    for (const [o, x] of r.pics) { if (r.pics.size <= KEEP) break; if (o === k) continue; if (x.map) x.map.close(); r.pics.delete(o) }
    return p
  }
  const shows = (r, t) => { const i = Math.max(0, Math.min(r.n - 1, Math.floor(t * r.fps + 1e-4))), m = r.marks; let a = 0, b = m.length - 1; while (a < b) { const c = (a + b + 1) >> 1; if (m[c][0] <= i) a = c; else b = c - 1 } return a }
  // where a placing of it has got to, at this moment of its scene
  function wound(v, t) { let g = v.plays[0]; for (const x of v.plays) if (x.t0 <= t + 1e-9) g = x
    return t <= g.t0 ? g.from : t >= g.t1 ? g.to : g.from + (t - g.t0) * g.speed }
  function put(v, p) { if (!p.map) return; for (const c of v.on) { if (c.width !== p.map.width) { c.width = p.map.width; c.height = p.map.height } c.getContext('2d').drawImage(p.map, 0, 0) } v.up = p }
  function wind(v, t) {
    const r = v.reel, u = wound(v, t), m = shows(r, u), k = r.marks[m][1]; v.now = u; v.want = k
    for (const w of v.words) w.el.style.visibility = (w.start ? u < v.first : u > r.seconds - 1.2) ? '' : 'hidden'
    if (dry) return
    const p = pic(r, k)
    if (p.map) { if (v.up !== p) put(v, p) } else due.push(p.wait.then(() => { if (v.want === k) put(v, p) }))
    for (let i = 1; i <= AHEAD && m + i < r.marks.length; i++) pic(r, r.marks[m + i][1])
  }

  // ── what a shot is written against ───────────────────────────────────────
  function kit(shot) {
    const T = shot.start
    const all = q => { const l = typeof q === 'string' ? [...shot.el.querySelectorAll(q)] : q instanceof Element ? [q] : q ? [...q] : []
      if (!l.length) notes.push({ shot: shot.id, say: `Nothing in this shot matches ${JSON.stringify(q)}, so what was asked of it does nothing.` })
      return l }
    const one = q => all(q)[0]
    const lay = (el, k, t0, dur, from, to, e, hold) => track(shot, el, k).segs.push({ t0, t1: t0 + dur, from, to, ease: ease(e), hold })
    const each = (q, o, fn) => { const l = all(q); l.forEach((el, i) => fn(el, (o.at || 0) + (o.order === 'last' ? l.length - 1 - i : o.order === 'middle' ? Math.abs(i - (l.length - 1) / 2) : i) * (o.each || 0), i)); return s }
    const s = {
      W: V.w, H: V.h, dur: shot.dur, beat: film.beat, brand: film.brand, all, one,
      /** Move to these values. at, dur, ease, each (gap between one and the next). */
      to: (q, p, o = {}) => each(q, o, (el, t) => { for (const k in p) lay(el, k, t, o.dur ?? 0.6, undefined, p[k], o.ease) }),
      /** Arrive from these values to how it is laid out. */
      from: (q, p, o = {}) => each(q, o, (el, t) => { for (const k in p) lay(el, k, t, o.dur ?? 0.7, p[k], undefined, k === 'opacity' && !o.ease && HOUSE !== 'linear' ? 'settle' : o.ease, true) }),
      set: (q, p, t = 0) => each(q, { at: t }, (el, a) => { for (const k in p) lay(el, k, a, 0, p[k], p[k], 'linear', t <= 0) }),
      /** One state of a part becoming the next: the box grows from the first to the second and what is in it crosses over. */
      turn: (qa, qb, o = {}) => { const a = one(qa), b = one(qb); if (!a || !b) return s
        const t0 = o.at || 0, d = o.dur ?? 0.55, e = ease(o.ease || 'glide'), za = +getComputedStyle(a).zIndex || 0
        const RIM = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'], round = n => RIM.map(k => parseFloat(getComputedStyle(n)[k]) || 0)
        const A = card(a), B = card(b), ra = round(A), rb = round(B)
        if (getComputedStyle(b).position === 'static') b.style.position = 'relative'
        b.style.zIndex = za; a.style.zIndex = za + 1; if (getComputedStyle(a).position === 'static') a.style.position = 'relative'
        // the second box is solid from the start and lies under; the first gives up its ground, so only what is in them crosses
        const A1 = within(A), B1 = within(B), shell = []; for (let n = A1; n && n !== a.parentElement; n = n.parentElement) shell.push(n)
        const was = shell.map(n => ['background-color', 'background-image', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color'].map(k => [k, n.style.getPropertyValue(k), n.style.getPropertyPriority(k)])), dim = l => [...l.children].map(n => [n, +getComputedStyle(n).opacity, n.style.opacity])
        const ina = dim(A1), inb = dim(B1), fade = (l, v) => { for (const [n, o, own] of l) n.style.opacity = v >= 1 ? own : o * v }
        const gone = (el, v) => { if (v) el.style.opacity = 0; else if (!(shot.tracks.get(el) || new Map()).has('opacity')) el.style.opacity = '' }
        const ground = on => shell.forEach((n, i) => was[i].forEach(([k, v, pr]) => (on ? (v ? n.style.setProperty(k, v, pr) : n.style.removeProperty(k)) : n.style.setProperty(k, k === 'background-image' ? 'none' : 'transparent', 'important'))))
        ;(shot.turns = shot.turns || []).push({ a, b, t0, t1: t0 + d })
        // the edge of the box as it is now, said in the element's own measure, with room for its shadow at either end
        const hold = (el, m, r, air) => { const w = el.getBoundingClientRect(), k = (el.offsetWidth && w.width / el.offsetWidth) || 1, z = v => (v / k).toFixed(2)
          el.style.clipPath = `inset(${z(m.t - w.top - air)}px ${z(w.right - m.r - air)}px ${z(w.bottom - m.b - air)}px ${z(m.l - w.left - air)}px round ${r.map(v => v.toFixed(1) + 'px').join(' ')})` }
        shot.fx.push(t => {
          const on = t >= t0 && t < t0 + d, u = (t - t0) / d
          gone(b, t < t0); gone(a, t >= t0 + d)
          ground(!on); fade(ina, on ? 1 - clamp(u / 0.4) : 1); fade(inb, on ? clamp((u - 0.3) / 0.55) : 1)
          if (!on) { a.style.clipPath = b.style.clipPath = ''; return }
          const p = e(clamp((t - t0) / d)), x = A.getBoundingClientRect(), y = B.getBoundingClientRect(), q = clamp(p)
          const m = { l: mix(x.left, y.left, p), r: mix(x.right, y.right, p), t: mix(x.top, y.top, p), b: mix(x.bottom, y.bottom, p) }, r = ra.map((v, i) => mix(v, rb[i], p))
          hold(a, m, r, 90 * Math.pow(1 - q, 12)); hold(b, m, r, 90 * Math.pow(q, 12)) })
        return s },
      /** A line arriving word by word: blur, rise, lift, ink, slam, pop, swing, cut, wipe, grow, stamp, tumble, slide. */
      words: (q, o = {}) => { const w = WORDS[o.style] || WORDS.blur
        for (const el of all(q)) { const l = split(el, o.by || 'words'); if (w.mask) for (const x of l) if (!x.parentNode.classList.contains('fx-mask')) { const m = document.createElement('span'); m.className = 'fx-mask'; x.replaceWith(m); m.append(x) }
          if (w.foot) for (const x of l) x.style.transformOrigin = '50% 82%'
          l.forEach((x, i) => { for (const k in w.from) lay(x, k, (o.at || 0) + i * (o.gap ?? (o.by === 'letters' ? w.gap * 0.45 : w.gap)), o.dur ?? w.dur, w.from[k], w.to && w.to[k], o.ease || w.ease, true) })
          shot.lines.push({ el, at: (o.at || 0) + l.length * (o.gap ?? w.gap) + 0.1 }) }
        return s },
      wordsOut: (q, o = {}) => { const w = AWAY[o.style] || AWAY.blur
        for (const el of all(q)) { split(el, el.__split || 'words').forEach((x, i) => { for (const k in w.to) lay(x, k, (o.at || 0) + i * (o.gap ?? w.gap), o.dur ?? w.dur, undefined, w.to[k], o.ease || 'leave') }); const L = shot.lines.find(n => n.el === el); if (L) L.out = o.at || 0 }
        return s },
      /** Words typed into an element, or into a lifted field. */
      type: (q, text, o = {}) => { const el = one(q); if (!el) return s
        const box = el.matches('[data-field]') ? el : el.querySelector('[data-field]') || el, hint = box.querySelector('[data-hint]'), chars = [...text], cps = o.cps || 20, t0 = o.at || 0
        const out = document.createElement('span'), caret = document.createElement('i'); caret.className = 'fx-caret'; if (!hint && box.dataset.field == null) box.textContent = ''; const was = box.querySelector('[data-typed]'); if (was) was.remove(); box.append(out, caret)
        // a hand's cadence: a little uneven, longer after a space
        let c = 0; const when = chars.map((ch, i) => { const a = c; c += (0.72 + ((i * 7919) % 11) / 18) / cps * (ch === ' ' ? 1.5 : 1); return a })
        shot.fx.push(t => { const n = when.filter(a => a <= t - t0).length; out.textContent = chars.slice(0, n).join(''); if (hint) hint.style.display = n ? 'none' : ''; const on = t >= t0 - 0.35 && t < t0 + c + (o.stay ?? 1.1); caret.style.display = on && (n < chars.length || Math.floor((t - t0 - c) / 0.5) % 2 === 0) ? '' : 'none' })
        if (o.sound !== false) when.forEach((a, i) => { if (chars[i] !== ' ') cues.push({ t: T + t0 + a, name: 'key', gain: 0.5, n: i }) })
        shot.typed = t0 + c; return s },
      count: (q, o) => { for (const el of all(q)) { const e = ease(o.ease || 'settle'), t0 = o.at || 0, d = o.dur ?? 1.3, f = o.format || (v => Math.round(v).toLocaleString('en-GB')); shot.fx.push(t => { el.textContent = f(mix(o.from || 0, o.to, e(clamp((t - t0) / d)))) }) } return s },
      /** Lines drawn on, for svg paths. */
      draw: (q, o = {}) => each(q, o, (el, t) => { const n = el.getTotalLength ? el.getTotalLength() || 1000 : 1000; el.style.strokeDasharray = `${n} ${n + 20}`; lay(el, 'strokeDashoffset', t, o.dur ?? 0.9, `${n + 10}px`, '0px', o.ease || 'move', true) }),
      /** Anything else, as a function of this shot's own time. */
      each: fn => { shot.fx.push(fn); return s },
      /** The camera: look at something ({to:'#x', fill:.6}) or somewhere ({x,y,scale}). */
      camera: (p, o = {}) => { const t0 = o.at || 0, prev = shot.lens.length ? shot.lens[shot.lens.length - 1].to : STILL()
        const aim = q => { const c = { ...prev }
          if (q.to) { const el = one(q.to); if (el) { const b = place(shot, el), f = q.fill || 0.62; c.s = q.scale || Math.min(f * V.w / b.w, f * V.h / b.h); c.x = b.x + b.w / 2 + (q.dx || 0) / c.s; c.y = b.y + b.h / 2 + (q.dy || 0) / c.s } } else { if (q.scale) c.s = q.scale; if (q.x != null) c.x = q.x; if (q.y != null) c.y = q.y }
          if (q.rotate != null) c.r = q.rotate; if (q.tiltX != null) c.rx = q.tiltX; if (q.tiltY != null) c.ry = q.tiltY; return c }
        const to = aim(p), from = p.from ? aim(p.from) : prev
        shot.lens.push({ t0, t1: t0 + (o.dur ?? 0.8), from, to, set: !!p.from, whip: o.ease === 'whip', free: o.ease !== 'whip', ease: ease(o.ease || 'move') }); return s },
      /** A hand: s.cursor('#button', {at, dur}), then s.click('#button', at). */
      cursor: (q, o = {}) => { shot.hand.push({ t0: o.at || 0, t1: (o.at || 0) + (o.dur ?? 0.7), el: typeof q === 'string' ? one(q) : null, pt: Array.isArray(q) ? q : null, ease: ease(o.ease && o.ease !== 'glide' ? o.ease : 'hand'), dx: o.dx || 0, dy: o.dy || 0 }); return s },
      cursorOut: (t = 0, dur = 0.2) => { shot.handOut = [t, dur]; return s },
      click: (q, t = 0, o = {}) => { const el = q ? one(q) : null; if (el) { lay(el, 'press', t - 0.07, 0.09, undefined, 1, 'settle'); lay(el, 'press', t + 0.05, 0.45, undefined, 0, 'spring') } shot.clicks.push(t); if (o.sound !== false) cues.push({ t: T + t, name: 'click', gain: o.gain ?? 1 }); return s },
      /** Footage: which stretch of it plays, when, and how fast. Calls follow one another; between them it holds. */
      play: (q, o = {}) => { for (const el of all(q)) {
        const v = shot.reels.find(x => el.contains(x.box) || x.box.contains(el)); if (!v) { notes.push({ shot: shot.id, level: 'error', say: `${JSON.stringify(q)} is not footage, so it cannot play. Film it first: film_lift with run.` }); continue }
        const r = v.reel, at = x => (typeof x === 'number' ? x : null), t0 = o.at || 0, from = clamp(at(o.from) ?? (v.plays.length ? v.plays[v.plays.length - 1].to : 0), 0, r.seconds), to = clamp(at(o.to) ?? r.seconds, from, r.seconds), speed = o.dur ? Math.max(0.05, (to - from) / o.dur) : o.speed || 1
        const g = { t0, t1: t0 + (to - from) / speed, from, to, speed }; v.plays.push(g); if (o.pointer === false) v.hand = false
        if (o.sound !== false) for (const p of r.points) if (p.click && p.t >= from && p.t < to) cues.push({ t: T + t0 + (p.t - from) / speed, name: 'click', gain: 0.8 })
        if (o.sound !== false && speed < 2.5) for (const e of r.steps) if (e.does === 'type') { const a = Math.max(from, e.at + 0.55), b = Math.min(to, e.done - 0.35); for (let i = 0, x = a; x < b; i++, x += 0.085 * speed * (0.8 + ((i * 7919) % 11) / 22)) cues.push({ t: T + t0 + (x - from) / speed, name: 'key', gain: 0.4, n: i }) }
      } return s },
      /** A light passing over something's surface. */
      shine: (q, o = {}) => { for (const el of all(q)) shot.after.push(() => shine(el, o, lay)); return s },
      /** The lens finds one thing and lets go of the rest of what is around it. */
      focus: (q, o = {}) => { const keep = all(q), t = o.at || 0, d = o.dur ?? 0.5, v = o.blur ?? 9
        const others = new Set(); for (const k of keep) for (let n = k; n && n !== shot.world && n !== shot.over; n = n.parentElement) for (const m of n.parentElement ? n.parentElement.children : []) if (m !== n && !keep.some(x => m.contains(x)) && !(m.className + '').startsWith('fx-')) others.add(m)
        for (const m of others) { lay(m, 'blur', t, d, undefined, v, 'move'); if (o.dim !== 1) lay(m, 'opacity', t, d, undefined, o.dim ?? 0.55, 'move'); if (o.until != null) { lay(m, 'blur', o.until, d, undefined, 0, 'move'); if (o.dim !== 1) lay(m, 'opacity', o.until, d, undefined, undefined, 'move') } }
        return s },
      /** Things in the air: a slow drift that never quite repeats. */
      float: (q, o = {}) => { all(q).forEach((el, i) => { const a = o.by ?? 12, k = 0.55 + (i % 3) * 0.13, ph = i * 1.9; el.__drift = 1; shot.fx.push(t => { el.style.translate = `${Math.sin(t * k + ph) * a * 0.6}px ${Math.cos(t * k * 1.2 + ph) * a}px` }) }); return s },
      /** The shock of a press, spreading from it in the colour given. */
      ring: (q, o = {}) => { const el = one(q); if (!el) return s; const b = place(shot, el), r = document.createElement('div'), z = o.size || 900; r.className = 'fx-ring'; r.style.cssText = `width:${z}px;height:${z}px;left:${b.x + b.w / 2 - z / 2}px;top:${b.y + b.h / 2 - z / 2}px;border-radius:50%;background:radial-gradient(closest-side,transparent 62%,${o.colour || 'rgba(255,255,255,.8)'} 88%,transparent)`; shot.world.append(r)
        lay(r, 'scale', o.at || 0, o.dur ?? 0.9, 0.05, 1, 'arrive', true); lay(r, 'opacity', o.at || 0, o.dur ?? 0.9, 0, 0, 'linear', true); lay(r, 'opacity', (o.at || 0) + 0.001, o.dur ?? 0.9, 0.9, 0, 'settle'); return s },
      /** A way in that belongs to this film: fn(p, was, now), p from 0 to 1, each with
       *  .frame, .world and .ground to style. enter must be { kind: 'own', dur }. */
      arrive: fn => { shot.turn = fn; return s },
      sound: (name, t = 0, o = {}) => { cues.push({ t: T + t, name, gain: o.gain ?? 1, pitch: o.pitch || 0 }); return s },
      /** Say a still stretch is meant. */
      hold: () => { shot.held = true; return s },
    }
    return s
  }

  // How solid a colour is, however it is written: rgba(), color(srgb ... / .9), oklab()
  const solidity = c => { if (!c || c === 'transparent') return 0; const m = /\/\s*([\d.]+)(%?)\s*\)$/.exec(c) || /^rgba\([^)]*,\s*([\d.]+)\)$/.exec(c); return m ? +m[1] / (m[2] ? 100 : 1) : 1 }
  // Light passing over a thing keeps to the shape of the thing. Over a card that is its box
  // with its own corners; over a mark, or letters, it is the drawing itself and never the
  // rectangle it happens to sit in.
  function shine(el, o, lay) {
    const at = o.at || 0, dur = o.dur ?? 1.1, e = o.ease || 'glide', R = el.getBoundingClientRect()
    let solid = null
    for (let n = el; n; n = n.children.length ? [...n.children].find(c => { const r = c.getBoundingClientRect(); return r.width > R.width * 0.96 && r.height > R.height * 0.96 }) : null) { const c = getComputedStyle(n); if (solidity(c.backgroundColor) > 0.9 || (n.tagName === 'CANVAS' && n.dataset.roll != null) || (/^(IMG|CANVAS)$/.test(n.tagName) && n.src && /jpe?g/.test(n.src.slice(0, 30)))) { solid = n; break } }
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative'
    const h = document.createElement('div'); h.className = 'fx-shine'
    if (solid) {
      const i = document.createElement('i'), k = (solid.getBoundingClientRect().width / (solid.offsetWidth || 1)) / (R.width / (el.offsetWidth || R.width))
      h.style.borderRadius = getComputedStyle(solid).borderRadius.replace(/([\d.]+)px/g, (m, v) => `${v * k}px`)
      h.append(i); el.append(h); lay(i, 'left', at, dur, '-60%', '130%', e, true); return
    }
    const c = el.cloneNode(true); for (const n of [c, ...c.querySelectorAll('*')]) { n.removeAttribute('id'); n.removeAttribute('data-carry') }
    c.style.cssText += ';position:absolute;left:0;top:0;right:auto;bottom:auto;margin:0;width:100%;height:100%;transform:none;opacity:1;filter:brightness(0) invert(1)'
    h.classList.add('drawn'); h.append(c); el.append(h)
    lay(h, 'maskPosition', at, dur, '-90% 0%', '190% 0%', e, true)
  }

  // ── from one shot into the next ──────────────────────────────────────────
  // Each has a cause on screen where it can: the thing pressed becomes the next world.
  const TURN = { cut: 0, blur: 0.45, carry: 0.75, push: 0.6, wipe: 0.7, iris: 0.65, become: 0.75, dive: 0.7, pull: 0.7, flare: 0.7, stack: 0.7, flip: 0.8, blinds: 0.6, flash: 0.28, dissolve: 0.6, tiles: 0.55, through: 0.85, own: 0.7 }
  const rectOf = el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } }
  const radius = el => { const v = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, k = el.getBoundingClientRect().width / (el.offsetWidth || 1); return v * k }
  const fillOf = el => { for (let n = el; n && n !== document.body; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c && !/, 0\)$|transparent/.test(c)) return c } return '#000' }

  function turn(a, b, t) {
    const e = b.enter, d = e.dur, p = clamp((t - b.start) / d), cover = $('cover')
    const A = a.el.style, B = b.el.style, src = e.from ? a.el.querySelector(e.from) : null
    const box = src ? rectOf(src) : { x: W / 2 - 10, y: H / 2 - 10, w: 20, h: 20 }, cx = box.x + box.w / 2, cy = box.y + box.h / 2
    const both = (s, o) => { Object.assign(s.worldWrap.style, o); Object.assign(s.over.style, o) }, away = (q, blur = 16) => both(a, { opacity: String(1 - q), filter: q > 0.01 && q < 1 ? `blur(${q * blur}px)` : 'none' })
    if (e.kind === 'push') {
      const q = ease(e.ease || 'whip')(p), v = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[e.dir || 'left']
      A.transform = `translate(${v[0] * W * q}px,${v[1] * H * q}px)`; B.transform = `translate(${-v[0] * W * (1 - q)}px,${-v[1] * H * (1 - q)}px)`
    } else if (e.kind === 'wipe') {
      const q = ease(e.ease || 'move')(p), r = (1 - q) * 100, k = e.dir || 'up'
      B.clipPath = { up: `inset(${r}% 0 0 0)`, down: `inset(0 0 ${r}% 0)`, left: `inset(0 0 0 ${r}%)`, right: `inset(0 ${r}% 0 0)` }[k]
      const v = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[k]
      A.transform = `translate(${v[0] * W * 0.18 * q}px,${v[1] * H * 0.18 * q}px)`; b.worldWrap.style.transform = `translate(${-v[0] * W * 0.14 * (1 - q)}px,${-v[1] * H * 0.14 * (1 - q)}px)`
    } else if (e.kind === 'iris') {
      const q = ease(e.ease || 'move')(p), far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy))
      B.clipPath = `circle(${mix(Math.min(box.w, box.h) / 2, far + 4, q)}px at ${cx}px ${cy}px)`; b.worldWrap.style.transform = `scale(${mix(0.9, 1, ease('arrive')(p))})`; b.worldWrap.style.transformOrigin = '50% 50%'
    } else if (e.kind === 'become') {
      // The thing pressed opens until it is the next place: its own colour first, then what
      // is inside it, already lit and already moving.
      const q = ease(e.ease || [0.76, 0, 0.16, 1])(p), r0 = src ? radius(src) : 10, round = Math.abs(box.w - box.h) < 3 && r0 > box.w * 0.4
      A.transformOrigin = `${cx}px ${cy}px`; A.transform = `scale(${Math.exp(Math.log(1.7) * q)})`; A.filter = q > 0.02 ? `blur(${(q * 16).toFixed(2)}px)` : 'none'
      let shape
      if (round) shape = `circle(${mix(box.w / 2, Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 6, q)}px at ${cx}px ${cy}px)`
      else { const l = mix(box.x, -6, q), t = mix(box.y, -6, q), r = mix(W - box.x - box.w, -6, q), m = mix(H - box.y - box.h, -6, q), big = Math.min(W - l - r, H - t - m), z = q < 0.5 ? mix(r0, Math.min(big * 0.16, 130), q * 2) : mix(Math.min(big * 0.16, 130), 0, (q - 0.5) * 2); shape = `inset(${t}px ${r}px ${m}px ${l}px round ${Math.max(0, z)}px)` }
      B.clipPath = shape
      Object.assign(cover.style, { display: 'block', left: 0, top: 0, width: W + 'px', height: H + 'px', borderRadius: 0, clipPath: shape, background: src ? fillOf(src) : b.groundColour, opacity: String(clamp(p / 0.04) * (1 - ease('move')(clamp((p - 0.16) / 0.5)))) }); B.opacity = String(clamp(p / 0.04))
      const n = clamp((p - 0.4) / 0.6); b.worldWrap.style.transform = b.over.style.transform = `scale(${mix(0.86, 1, ease('arrive')(n))})`; b.worldWrap.style.transformOrigin = b.over.style.transformOrigin = '50% 50%'; b.worldWrap.style.opacity = b.over.style.opacity = String(clamp(n / 0.3))
    } else if (e.kind === 'dive' || e.kind === 'pull') {
      // one long zoom shared by both: in through a thing on the first, and on into the second
      const q = ease(e.ease || [0.72, 0, 0.18, 1])(p), into = e.kind === 'dive', far = Math.log(into ? 9 : 5)
      const ka = Math.exp((into ? 1 : -1) * far * q), kb = into ? mix(1, 0.92, 1 - q) : mix(1, 2.4, 1 - q), v = clamp((q - (into ? 0.28 : 0.06)) / 0.3)
      A.willChange = 'transform'; A.transformOrigin = `${cx}px ${cy}px`; A.transform = `translate(${(W / 2 - cx) * clamp(q * 1.6)}px,${(H / 2 - cy) * clamp(q * 1.6)}px) scale(${ka})`; A.opacity = String(into ? 1 : 1 - clamp((q - 0.1) / 0.3)); A.filter = `blur(${(clamp(q * 1.8) * 9 / (into ? ka : 1)).toFixed(2)}px)`
      B.opacity = String(v); b.worldWrap.style.transform = b.over.style.transform = `scale(${kb})`; b.worldWrap.style.transformOrigin = b.over.style.transformOrigin = '50% 50%'; b.worldWrap.style.filter = q < 0.98 ? `blur(${((1 - q) * 14).toFixed(2)}px)` : 'none'
    } else if (e.kind === 'flare') {
      // the lens catches the light, and it is somewhere else when it lets go
      const f = Math.sin(Math.PI * clamp(p)), x = mix(-20, 120, ease('move')(p)), c = e.colour || '#ffe9c4'
      B.opacity = String(ease('move')(clamp((p - 0.3) / 0.4))); A.filter = `blur(${clamp(p * 2) * 16}px) brightness(${1 + p * 0.6})`; b.worldWrap.style.filter = p < 0.98 ? `blur(${(1 - p) * 14}px)` : 'none'
      Object.assign($('flare').style, { display: 'block', opacity: String(Math.pow(f, 0.8)), background: `radial-gradient(60% 130% at ${x}% 40%, #fff 0%, ${c} 22%, color-mix(in srgb, ${c} 45%, transparent) 46%, transparent 74%)` })
    } else if (e.kind === 'stack') {
      // the next one is laid on top, and the last sinks back a little under it
      const q = ease(e.ease)(p), v = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] }[e.dir || 'up']
      B.transform = `translate(${v[0] * W * (1 - q)}px,${v[1] * H * (1 - q)}px)`; A.transform = `scale(${1 - 0.07 * q})`; A.filter = `brightness(${1 - 0.45 * q})`
    } else if (e.kind === 'flip') {
      // a leaf turned over, hinged at its edge
      const q = ease(e.ease || 'move')(p), k = { left: ['100% 50%', 'Y', -1], right: ['0% 50%', 'Y', 1], up: ['50% 100%', 'X', 1], down: ['50% 0%', 'X', -1] }[e.dir || 'right']
      a.el.style.zIndex = 4; b.el.style.zIndex = 1; A.transformOrigin = k[0].replace(/^100%|^0%/, m => (m === '0%' ? '0%' : '100%')); A.transform = `perspective(${W * 1.6}px) rotate${k[1]}(${-k[2] * 100 * q}deg)`; A.opacity = q > 0.93 ? '0' : '1'; A.filter = `brightness(${1 - 0.4 * q})`; B.filter = `brightness(${0.55 + 0.45 * q})`
    } else if (e.kind === 'blinds') {
      const n = 7, across = e.dir === 'left' || e.dir === 'right', back = e.dir === 'left' || e.dir === 'up'; let d2 = ''
      for (let i = 0; i < n; i++) { const o = (back ? n - 1 - i : i) / n * 0.45, q = ease(e.ease || 'move')(clamp((p - o) / 0.55)), z = (across ? W : H) / n, x0 = i * z; d2 += across ? `M${x0} 0H${x0 + z * q + 1}V${H}H${x0}Z` : `M0 ${x0}H${W}V${x0 + z * q + 1}H0Z` }
      B.clipPath = `path("${d2}")`
    } else if (e.kind === 'tiles') {
      // square by square, in an order that is always the same
      const c = Math.round(Math.max(W, H) / 12), nx = Math.ceil(W / c), ny = Math.ceil(H / c); let d2 = 'M0 0Z'
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const r = ((x * 73856093) ^ (y * 19349663)) >>> 0; if ((r % 997) / 997 * 0.7 + 0.3 * x / nx <= p) d2 += `M${x * c} ${y * c}h${c + 0.5}v${c + 0.5}h${-c - 0.5}Z` }
      B.clipPath = p >= 0.999 ? 'none' : `path("${d2}")`
    } else if (e.kind === 'flash') {
      B.opacity = '1'; Object.assign(cover.style, { display: 'block', left: 0, top: 0, width: W + 'px', height: H + 'px', borderRadius: 0, clipPath: 'none', background: e.colour || film.brand.accent, opacity: String(p < 0.3 ? 1 : 1 - ease('settle')((p - 0.3) / 0.7)) })
    } else if (e.kind === 'dissolve') { B.opacity = String(ease('glide')(p))
    } else if (e.kind === 'through') {
      // the camera goes through the line itself: what is ahead is already there behind it
      const q = ease(e.ease || [0.7, 0, 0.25, 1])(p); a.el.style.zIndex = 4; b.el.style.zIndex = 1
      a.groundWrap.style.opacity = String(1 - clamp((p - 0.08) / 0.3)); A.transformOrigin = `${cx}px ${cy}px`; A.willChange = 'transform'; A.transform = `translate(${(W / 2 - cx) * q}px,${(H / 2 - cy) * q}px) scale(${Math.exp(Math.log(14) * q)})`; A.opacity = String(1 - clamp((q - 0.72) / 0.24)); b.worldWrap.style.transform = b.over.style.transform = `scale(${mix(0.8, 1, q)})`; b.worldWrap.style.transformOrigin = b.over.style.transformOrigin = '50% 50%'
    } else if (e.kind === 'own' && b.turn) {
      const side = s => ({ frame: s.el, world: s.worldWrap, ground: s.groundWrap }); try { b.turn(p, side(a), side(b)) } catch (x) { if (!b.broke) { b.broke = true; notes.push({ shot: b.id, level: 'error', say: `Its own way in stopped: ${x.message}` }) } }
    } else if (e.kind === 'blur' || e.kind === 'carry') {
      away(ease('settle')(clamp(p / 0.5)), e.kind === 'carry' ? 10 : 18)
      b.groundWrap.style.opacity = String(ease('move')(p))
      if (e.kind === 'blur') { const n = ease('settle')(clamp((p - 0.25) / 0.75)); both(b, { opacity: String(n), filter: n < 0.99 ? `blur(${(1 - n) * 16}px)` : 'none' }) }
      if (e.kind === 'carry') carry(a, b, p, ease(e.ease || 'glide')(p))
    }
  }
  // One thing in both shots goes from where it was to where it is now, as one object. Both
  // of it travel together while one hands over to the other.
  function carry(a, b, p, q) {
    for (const n of b.el.querySelectorAll('[data-carry]')) {
      const o = a.el.querySelector(`[data-carry="${CSS.escape(n.dataset.carry)}"]`)
      if (!o) continue
      const mine = o.__ghost || (o.__ghost = ghost(o)), r0 = rectOf(o), r1 = rectOf(n)
      if (r0.w < 1 || r1.w < 1) continue
      const c = { x: mix(r0.x + r0.w / 2, r1.x + r1.w / 2, q), y: mix(r0.y + r0.h / 2, r1.y + r1.h / 2, q), w: Math.exp(mix(Math.log(r0.w), Math.log(r1.w), q)), h: Math.exp(mix(Math.log(r0.h), Math.log(r1.h), q)) }
      const near = Math.abs(Math.log((r0.w / r0.h) / (r1.w / r1.h))) < 0.12
      const kb = b.scaleNow, sx = c.w / r1.w, sy = near ? sx : c.h / r1.h
      n.style.transform = `translate(${(c.x - r1.x - r1.w / 2) / kb}px,${(c.y - r1.y - r1.h / 2) / kb}px) scale(${sx},${sy}) ${n.__move || ''}`
      const over = clamp((p - 0.12) / 0.3); n.style.opacity = String((n.__rest ?? 1) * over)
      Object.assign(mine.style, { display: 'block', transform: `translate(${c.x - r0.w / 2}px,${c.y - r0.h / 2}px) scale(${c.w / r0.w},${near ? c.w / r0.w : c.h / r0.h})`, opacity: String(1 - clamp((p - 0.3) / 0.3)) })
      o.style.visibility = 'hidden'
    }
  }
  function ghost(o) {
    const r = rectOf(o), k = r.w / (o.offsetWidth || r.w), g = document.createElement('div'), c = o.cloneNode(true)
    c.removeAttribute('data-carry'); c.style.visibility = 'visible'; c.style.transform = `scale(${k})`; c.style.transformOrigin = '0 0'; c.style.margin = '0'; c.style.position = 'absolute'; c.style.left = c.style.top = '0'; c.style.width = o.offsetWidth + 'px'; c.style.height = o.offsetHeight + 'px'
    g.className = 'ghost'; g.style.cssText = `position:absolute;left:0;top:0;width:${r.w}px;height:${r.h}px;display:none;transform-origin:50% 50%`
    // its own styles were written for its shot, so the copy lives there, above everything
    const reel = [...o.querySelectorAll('canvas[data-roll]')]; [...c.querySelectorAll('canvas[data-roll]')].forEach((n, i) => { const v = reel[i] && reel[i].__reel; if (v) { v.on.push(n); v.up = null } })
    g.append(c); const host = o.closest('.shot'); (host.__ghosts || (host.__ghosts = (() => { const d = document.createElement('div'); d.className = 'over'; host.append(d); return d })())).append(g)
    return g
  }

  // ── putting it up ────────────────────────────────────────────────────────
  async function load(f) {
    await Grounds.prepare(f.shots.map(d => d.ground).filter(g => g && typeof g === 'object'))
    reels = new Map(); due = []; film = f; HOUSE = f.ease && EASE[f.ease] ? f.ease : 'arrive'; W = f.w; H = f.h; V = f.room || { x: 0, y: 0, w: W, h: H, own: false }; FPS = f.fps || 60; notes = []; cues = []; shots = []
    const cur = $('cursor'), P = f.pointer || 'arrow'; cur.__was = cur.__was || cur.innerHTML; cur.dataset.kind = P
    cur.innerHTML = P === 'dot' ? '<circle cx="4.5" cy="3.5" r="4.4" fill="#fff" stroke="rgba(0,0,0,.35)" stroke-width=".5"/>' : P === 'square' ? '<path shape-rendering="crispEdges" fill="#fff" stroke="#000" stroke-width="1.4" d="M4 2h2v2h2v2h2v2h2v2h2v2h2v2h2v2h-6v2h2v4h2v2h-4v-4h-2v-2h-2v2h-2z"/>' : P === 'none' ? '' : cur.__was
    const root = $('film'), host = $('shots'); root.style.width = W + 'px'; root.style.height = H + 'px'; $('tick').style.top = H + 'px'
    host.textContent = ''
    let css = f.fontCss || ''
    let t = 0
    for (const d of f.shots) {
      const el = document.createElement('section'); el.className = 'shot'; el.id = 'shot-' + d.id
      el.style.color = d.ink || f.brand.ink; el.style.fontFamily = f.brand.face
      const groundWrap = document.createElement('div'); groundWrap.className = 'ground'; const lit = d.ground && typeof d.ground === 'object' ? d.ground : null
      groundWrap.style.background = lit ? Grounds.hex(Grounds.four(lit.colours)[1]) : d.ground || f.brand.ground
      const worldWrap = document.createElement('div'); worldWrap.className = 'world'; worldWrap.style.transformOrigin = '50% 50%'
      const world = document.createElement('div'); world.className = 'world'; world.innerHTML = d.html || ''
      worldWrap.append(world); const over = document.createElement('div'); over.className = 'over'
      const air = document.createElement('div'); air.className = 'air'; air.style.cssText = `left:${V.x}px;top:${V.y}px;width:${V.w}px;height:${V.h}px`
      if (V.own) { const side = V.y > 0 ? 'bottom' : V.y + V.h < H ? 'top' : V.x > 0 ? 'right' : 'left'; air.style.overflow = 'hidden'; air.style.webkitMaskImage = air.style.maskImage = `linear-gradient(to ${side}, transparent 0, #000 ${Math.round(Math.min(W, H) * 0.03)}px)` }
      air.append(worldWrap, over); el.append(groundWrap, air); host.append(el)
      // what the camera does not move: a line that stays while the product goes by
      for (const n of [...world.querySelectorAll('[data-fixed]')]) over.append(n)
      const placed = []
      for (const p of el.querySelectorAll('piece,[data-piece]')) dress(p, f.pieces || {}, d.id, placed)
      for (const x of el.querySelectorAll('script,iframe,link,meta')) x.remove()
      css += `\n@scope (#shot-${d.id}) { ${(d.css || '').replace(/@import[^;]+;/g, '')} }`
      const kind = d.enter && TURN[d.enter.kind] != null ? d.enter.kind : 'cut'
      shots.push({ id: d.id, el, world, worldWrap, groundWrap, start: t, dur: Math.round(d.seconds * FPS) / FPS, js: d.js || '', enter: { ...(d.enter || {}), kind, dur: kind === 'cut' ? 0 : Math.min(d.enter.dur || TURN[kind], d.seconds * 0.8) },
        tracks: new Map(), own: new Map(), lens: [], fx: [], hand: [], clicks: [], lines: [], after: [], scaleNow: 1, groundColour: 'black', deep: 2200, paint: null, over, reels: placed, said: d.said || null, inked: d.ink || f.brand.ink, over_ink: f.brand.on || '#fff' })
      if (lit) { try { shots[shots.length - 1].paint = Grounds.make(groundWrap, lit, W, H) } catch (e) { notes.push({ shot: d.id, level: 'error', say: `Its ground could not be drawn: ${String(e.message || e).slice(0, 240)}` }) } }
      t = Math.round((t + d.seconds) * FPS) / FPS
    }
    const st = $('css') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'css' })); st.textContent = css
    film.seconds = t
    // laid out once, all of it, so every measurement is of the real thing
    for (const s of shots) { s.el.style.display = 'block'; s.el.style.visibility = 'hidden' }
    await document.fonts.ready
    await Promise.all([...document.fonts].map(x => x.load().catch(() => {})))
    await Promise.all([...document.images].map(i => (i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r }))))
    for (const s of shots) {
      s.groundColour = d2(s)
      const k = kit(s)
      try { new Function('s', s.js)(k); for (const v of s.reels) if (!v.plays.length) k.play(v.box); for (const f of s.after) f() } catch (e) { notes.push({ shot: s.id, level: 'error', say: `Its js stopped: ${e.message}` }) }
    }
    for (const s of shots) { settle(s); s.lens.sort((a, b) => a.t0 - b.t0); for (const l of s.lines) l.words = (l.el.innerText || '').trim().split(/\s+/).length }
    for (const s of shots) if (s.enter.kind !== 'cut' && s !== shots[0]) cues.push({ t: s.start, name: 'turn', kind: s.enter.kind, dur: s.enter.dur, gain: 1, auto: true })
    for (const s of shots) { s.el.style.display = 'none'; s.el.style.visibility = '' }
    seek(0)
    return { seconds: t, shots: shots.map(s => ({ id: s.id, start: s.start, dur: s.dur, enter: s.enter.kind, turn: s.enter.dur, ...(film.teach ? { done: done(s).map(({ at, does, on }) => ({ at, does, on })) } : {}) })), cues: cues.sort((a, b) => a.t - b.t), notes }
  }
  const d2 = s => { const c = getComputedStyle(s.groundWrap); return /, 0\)$|transparent/.test(c.backgroundColor) ? ((c.backgroundImage.match(/(#[0-9a-f]{3,8}|rgba?\([^)]+\)|okl[a-z]+\([^)]+\))/gi) || []).pop() || '#000') : c.backgroundColor }
  function dress(p, pieces, id, placed) {
    const name = p.dataset.piece || p.getAttribute('name'), it = pieces[name]
    if (!it) { notes.push({ shot: id, level: 'error', say: `There is no piece called "${name}". There are: ${Object.keys(pieces).join(', ') || 'none yet'}.` }); return }
    const box = document.createElement('div'); for (const a of p.attributes) if (a.name !== 'name') box.setAttribute(a.name, a.value)
    box.classList.add('piece'); box.dataset.piece = name
    // zoom, not a transform: the piece takes the room it is seen to take
    const k = +(p.getAttribute('scale') || 1) * (p.getAttribute('width') ? parseFloat(p.getAttribute('width')) / it.w : 1)
    const inner = document.createElement('div'); inner.className = 'piece-in'; inner.style.cssText = `width:${it.w}px;height:${it.h}px;zoom:${k};position:relative`
    inner.innerHTML = it.html
    box.append(inner); p.replaceWith(box)
    const c = it.roll && inner.querySelector('canvas[data-roll]'); if (!c) return
    if (!reels.has(name)) reels.set(name, { ...it.roll, name, pics: new Map() })
    const r = reels.get(name), moves = r.steps.length ? r.steps[0].at : r.seconds
    c.width = Math.round(it.w * r.sharp); c.height = Math.round(it.h * r.sharp); c.__reel = { reel: r, box, w: it.w, h: it.h, on: [c], plays: [], first: moves, hand: true, mark: inner.querySelector('[data-hand]'), words: [...inner.querySelectorAll('[data-when]')].map(el => ({ el, start: el.dataset.when === 'start' })) }
    placed.push(c.__reel)
  }

  function seek(t) {
    t = Math.max(0, Math.min(film.seconds - 1e-4, t))
    // A film can be drawn on twelves: what is drawn holds between one drawing and the next.
    // The camera, the hand and the way from scene to scene do not, or it only looks broken.
    const held = l => (film.step && film.step < FPS ? Math.floor(l * film.step + 1e-6) / film.step : l)
    let i = shots.length - 1; while (i > 0 && shots[i].start > t + 1e-9) i--
    const b = shots[i], a = i && t < b.start + b.enter.dur ? shots[i - 1] : null
    $('cover').style.display = 'none'; $('flare').style.display = 'none'
    for (const s of shots) {
      const on = s === b || s === a
      s.el.style.display = on ? 'block' : 'none'
      if (!on) continue
      Object.assign(s.el.style, { transform: 'none', clipPath: 'none', opacity: '1', filter: 'none', willChange: 'auto', zIndex: s === b ? 4 : 1 })
      Object.assign(s.groundWrap.style, { transform: 'none', filter: 'none', clipPath: 'none' }); Object.assign(s.worldWrap.style, { clipPath: 'none', transform: 'none', opacity: '1', filter: 'none' }); Object.assign(s.over.style, { transform: 'none', opacity: '1', filter: 'none' }); s.groundWrap.style.opacity = '1'
      for (const n of s.el.querySelectorAll('[data-carry]')) { n.style.visibility = ''; if (n.__touched) { n.style.transform = n.__css || ''; n.style.opacity = n.__op || '' } if (n.__ghost) n.__ghost.style.display = 'none' }
      const l = t - s.start
      const d = held(l)
      if (s.paint) s.paint(d)
      pose(s, d)
      for (const v of s.reels) wind(v, d)
      for (const f of s.fx) { try { f(d) } catch (e) { if (!s.broke) { s.broke = true; notes.push({ shot: s.id, level: 'error', say: `A function in its js stopped: ${e.message}` }) } } }
      const c = lens(s, l); s.scaleNow = c.s
      s.world.style.transform = `translate(${V.w / 2}px,${V.h / 2}px) ${s.deep ? `perspective(${s.deep}px) ` : ''}scale(${c.s}) rotateX(${c.rx}deg) rotateY(${c.ry}deg) rotate(${c.r}deg) translate(${-c.x}px,${-c.y}px)`
    }
    if (a) { for (const n of b.el.querySelectorAll('[data-carry]')) if (!n.__touched) { n.__touched = true; n.__css = n.__move ? '' : n.style.transform; n.__op = n.style.opacity } turn(a, b, t) }
    caption(b, t - b.start)
    hand(a && t < b.start + b.enter.dur * 0.35 && !b.hand.length ? a : b, t)
    return true
  }
  function hand(s, t) {
    const c = $('cursor'), l = t - s.start, h = s.hand
    $('press').style.display = 'none'
    if (!h.length) return handIn(s, l, c)
    if (l < h[0].t0 - 0.001 || (s.handOut && l > s.handOut[0] + s.handOut[1])) { c.style.display = 'none'; return }
    let i = h.length - 1; while (i > 0 && h[i].t0 > l) i--
    const to = spot(h[i]), near = h[0].near ?? 1, from = i ? spot(h[i - 1]) : { x: mix(to.x, W * 0.86, near), y: mix(to.y, H + 60, near) }, p = h[i].ease(clamp((l - h[i].t0) / Math.max(0.01, h[i].t1 - h[i].t0)))
    // a wrist, so the way there bows a little
    const bow = Math.sin(Math.PI * p) * Math.hypot(to.x - from.x, to.y - from.y) * 0.07, n = Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2
    let k = 1; for (const q of s.clicks) { const d = l - q; if (d > -0.09 && d < 0.3) k = d < 0 ? mix(1, 0.8, (d + 0.09) / 0.09) : mix(0.8, 1, EASE.spring(d / 0.3)) }
    const size = Math.min(W, H) / 1080
    Object.assign(c.style, { display: 'block', opacity: String(s.handOut ? 1 - clamp((l - s.handOut[0]) / s.handOut[1]) : 1), transform: `translate(${mix(from.x, to.x, p) + Math.cos(n) * bow - 18 * size}px,${mix(from.y, to.y, p) + Math.sin(n) * bow - 13 * size}px) scale(${k * size})` })
  }

  // The hand that was there when it was filmed, drawn as this film draws hands: in view on its
  // way to something and for a moment after, and gone while the product gets on with it.
  // A small control would be hidden by the hand that presses it, so the hand keeps to its corner,
  // and in a demo a line in the product's own colour goes round it: that one, there.
  // It has gone by the time the press does anything: what was pressed may not be there any more.
  const TINY = 96
  function pressed(v, p) {
    const b = v.box.getBoundingClientRect(), k = b.width / v.w, [x, y, w, h] = p.on
    return { x: b.left + x * k, y: b.top + y * k, w: w * k, h: h * k, small: Math.min(w, h) * k < TINY * Math.min(W, H) / 1080 }
  }
  function handIn(s, l, c) {
    c.style.display = 'none'; $('press').style.display = 'none'
    for (const v of s.reels) {
      const P = v.reel.points, u = v.now; if (!v.hand || u == null || !P.some(p => p.click)) continue
      const next = P.find(p => p.click && p.t >= u), was = [...P].reverse().find(p => p.click && p.t < u), typing = v.reel.steps.some(e => e.does === 'type' && u > e.at + 0.5 && u < e.done)
      const show = typing ? 0 : Math.max(next ? clamp((1.15 - (next.t - u)) / 0.2) : 0, was ? clamp((0.9 - (u - was.t)) / 0.25) : 0); if (show < 0.01) continue
      let i = P.length - 1; while (i > 0 && P[i].t > u) i--
      const a = P[i], b = P[i + 1] && P[i + 1].t - a.t < 0.12 ? P[i + 1] : a, k = b === a ? 0 : clamp((u - a.t) / (b.t - a.t))
      v.mark.style.left = mix(a.x, b.x, k) + 'px'; v.mark.style.top = mix(a.y, b.y, k) + 'px'
      const r = v.mark.getBoundingClientRect(); if (r.x < V.x - 40 || r.y < V.y - 40 || r.x > V.x + V.w || r.y > V.y + V.h) continue
      let z = 1; for (const p of P) if (p.click) { const d = (u - p.t); if (d > -0.09 && d < 0.3) z = d < 0 ? mix(1, 0.8, (d + 0.09) / 0.09) : mix(0.8, 1, EASE.spring(d / 0.3)) }
      const size = Math.min(W, H) / 1080, near = P.filter(p => p.click && p.on).sort((m, n) => Math.abs(m.t - u) - Math.abs(n.t - u))[0]; let dx = 0, dy = 0
      if (near) { const o = pressed(v, near), gap = Math.hypot(r.x - (o.x + o.w / 2), r.y - (o.y + o.h / 2)), k = 1 - clamp((gap - Math.max(o.w, o.h)) / (160 * size)), d = u - near.t
        if (o.small) { dx = Math.min(o.w * 0.4 + 4 * size, 110 * size) * k; dy = o.h * 0.42 * k
          const up = film.teach ? Math.min(clamp((d + 0.9) / 0.25), clamp((0.2 - d) / 0.14)) : 0
          if (up > 0.01) { const m = 7 * size + (1 - EASE.settle(clamp((d + 0.9) / 0.35))) * 22 * size, e = $('press'); Object.assign(e.style, { display: 'block', left: o.x - m + 'px', top: o.y - m + 'px', width: o.w + m * 2 + 'px', height: o.h + m * 2 + 'px', borderRadius: Math.min(o.h / 2 + m, 16 * size + m) + 'px', borderWidth: 3 * size + 'px', borderColor: film.brand.accent, opacity: String(up * show) }) } } }
      const by = V.own ? clamp(Math.min(V.x + V.w - r.x, V.y + V.h - r.y) / (50 * size)) : 1
      Object.assign(c.style, { display: 'block', opacity: String(show * by), transform: `translate(${r.x + dx - 18 * size}px,${r.y + dy - 13 * size}px) scale(${z * size})` }); return
    }
  }

  // When what was done to the product shows in this film, on the scene's own clock
  function done(s) {
    const out = []
    for (const v of s.reels) for (const g of v.plays) for (const e of v.reel.steps || []) if (e.does !== 'wait' && e.at >= g.from - 0.01 && e.at < g.to) {
      const p = v.reel.points.find(p => p.click && p.on && Math.abs(p.t - e.at) < 0.12)
      out.push({ at: +(g.t0 + (e.at - g.from) / g.speed).toFixed(2), does: e.does, on: e.on, ...(p ? { v, p } : {}) }) }
    return out.sort((a, b) => a.at - b.at)
  }

  // ── what is said ─────────────────────────────────────────────────────────
  // A demo's line, a phrase at a time while it is spoken, where this film keeps its captions
  // and in its own type. It belongs to the frame, so nothing the camera does moves it.
  function caption(s, l) {
    const el = $('said'), p = el.firstChild, k = (s.said || []).find(c => l >= c.start - 0.04 && l < c.end + 0.03); if (!k) { el.style.display = 'none'; return }
    const c = film.caption || {}, at = W > H || !/left|right/.test(c.at) ? c.at || 'low' : 'low', look = c.look || 'plain', u = Math.min(W, H) / 1080, z = (c.size || 42) * u * (H > W ? 1.12 : 1), side = at === 'left' || at === 'right', ink = look === 'box' ? s.over_ink : look === 'plate' ? film.brand.ink : s.inked, edge = Math.round(Math.min(W, H) * (H > W ? 0.13 : 0.055))
    const strip = !V.own ? null : side ? { left: (at === 'left' ? 0 : V.w) + edge * 0.7 + 'px', width: W - V.w - edge * 1.4 + 'px', top: '0', height: H + 'px' } : { left: '0', width: W + 'px', top: (at === 'high' ? 0 : V.h) + 'px', height: H - V.h - (H > W && at !== 'high' ? edge * 0.6 : 0) + 'px' }
    Object.assign(el.style, strip ? { display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: side ? 'flex-start' : 'center', right: 'auto', bottom: 'auto', transform: 'none', ...strip } : { display: 'block', left: side ? (at === 'left' ? edge + 'px' : 'auto') : '0', right: side ? (at === 'right' ? edge + 'px' : 'auto') : '0', top: at === 'high' ? edge + 'px' : side ? '50%' : 'auto', bottom: at === 'low' ? edge + 'px' : 'auto', transform: side ? 'translateY(-50%)' : 'none', width: side ? W * 0.24 + 'px' : 'auto', height: 'auto' }, { boxSizing: 'border-box', padding: side ? '0' : `0 ${W * 0.09}px`, textAlign: side ? 'left' : 'center', fontFamily: film.brand.face, fontSize: z + 'px', color: ink })
    Object.assign(p.style, look === 'plain' ? { background: 'none', padding: '0', borderRadius: '0', textShadow: `0 0 ${z * 0.5}px ${film.brand.ground}, 0 1px ${z * 0.12}px ${film.brand.ground}` }
      : { background: look === 'box' ? film.brand.accent : `color-mix(in srgb, ${film.brand.ground} 88%, transparent)`, padding: `${z * 0.3}px ${z * 0.62}px ${z * 0.34}px`, borderRadius: look === 'box' ? `${z * 0.14}px` : `${z * 0.5}px`, textShadow: 'none' })
    if (p.textContent !== k.text) p.textContent = k.text
    p.style.opacity = String(Math.min(clamp((l - k.start + 0.04) / 0.1), clamp((k.end + 0.03 - l) / 0.08)))
  }

  // ── the shutter ──────────────────────────────────────────────────────────
  // How far anything on screen goes while the shutter is open, so a still frame is drawn
  // once and a fast one as many times as it takes to be smooth.
  function travel(t, open) {
    const live = () => { const out = []; for (const s of shots) { if (s.el.style.display === 'none') continue; out.push(s.el, s.worldWrap, s.world); for (const el of s.tracks.keys()) if (el.getBoundingClientRect) out.push(el); for (const c of s.el.querySelectorAll('[data-carry]')) out.push(c) } if ($('cover').style.display !== 'none') out.push($('cover')); if ($('cursor').style.display !== 'none') out.push($('cursor')); return out }
    dry = true; try {
    seek(t); const l = live(), a = l.map(e => e.getBoundingClientRect())
    seek(t + open); let d = 0
    l.forEach((e, i) => { const p = a[i], q = e.getBoundingClientRect(); if (!p.width || !q.width) return
      const seen = r => r.right > 0 && r.bottom > 0 && r.left < W && r.top < H; if (!seen(p) && !seen(q)) return
      if (+getComputedStyle(e).opacity < 0.03) return
      const o = v => clamp(v, -W * 0.5, W * 1.5)
      d = Math.max(d, Math.abs(o(q.left) - o(p.left)), Math.abs(o(q.right) - o(p.right)), Math.abs(o(q.top) - o(p.top)), Math.abs(o(q.bottom) - o(p.bottom))) })
    return d } finally { dry = false }
  }
  // Every picture carries its number in a strip under the film, so the one taken is known to
  // be the one asked for and nothing has to wait and hope.
  const mark = n => { $('tick').style.background = `rgb(${n & 255},${(n >> 8) & 255},${(n * 7) & 255})` }

  // ── what can be measured about it ────────────────────────────────────────
  // Whether a line can be read at this moment: whole, in frame, in focus and still enough
  // neither faded nor out of focus
  function clear(el) {
    let dim = 1, blur = 0
    for (let n = el; n && n.id !== 'film'; n = n.parentElement) { const c = getComputedStyle(n); dim *= +c.opacity; const m = /blur\(([\d.]+)/.exec(c.filter); if (m) blur += +m[1] }
    return dim > 0.6 && blur < 4
  }
  function legible(l, scale) {
    const el = l.el, r = el.getBoundingClientRect(); if (!r.width || r.left < V.x - W * 0.005 || r.right > V.x + V.w + W * 0.005 || r.top < V.y - H * 0.005 || r.bottom > V.y + V.h + H * 0.005) return 0
    return clear(el) ? r.height : 0
  }
  // At rest, a part of the product is in the frame, out of it, or cut by it on purpose. What
  // is not on purpose is a control or a line nearly all there with its end missing, or a card
  // pressed flat against one edge as if it had slipped.
  // The product's own words are read too, and mostly on a phone, where a wide film is a hand
  // wide and what was sharp on a desk is a grey line. A screen may stand there to be seen and
  // not read, but the film has to go close enough to its telling words once, and stay a moment.
  // Seven points on a phone held upright, which is about as small as anybody reads.
  const SMALL = () => W * 7 / 390
  function framing(s, read) {
    const cut = new Map(), flat = new Map(), edge = Math.min(W, H) * 0.012, q = v => v.replace(/-/g, ' ')
    const all = [...s.world.querySelectorAll('*')].filter(n => !n.closest('.fx-shine,.fx-w,.fx-mask,.fx-ring') && !s.lines.some(l => l.el.contains(n)) && !(n.closest('svg') && n.tagName !== 'svg'))
    const bits = all.filter(n => /^(IMG|svg|CANVAS)$/.test(n.tagName) || (!n.children.length && n.textContent.trim()) || n.matches('[data-field]'))
    const cards = all.filter(n => { const c = getComputedStyle(n); return Math.max(...['borderBottomLeftRadius', 'borderTopLeftRadius'].map(k => parseFloat(c[k]) || 0)) > 0 && solidity(c.backgroundColor) > 0.8 })
    const named = n => { const p = n.closest('[data-part]'), t = (n.textContent || '').trim(); return t ? t.replace(/\s+/g, ' ') : (p ? p.dataset.part : 'a picture').replace(/-\d+$/, '') }
    // flush with an edge and square on that side: made to grow out of it, a drawer or a notch, not a card that slipped
    const welded = (n, side) => { const c = getComputedStyle(n), at = { top: ['TopLeft', 'TopRight'], bottom: ['BottomLeft', 'BottomRight'], left: ['TopLeft', 'BottomLeft'], right: ['TopRight', 'BottomRight'] }; return at[side].every(k => (parseFloat(c[`border${k}Radius`]) || 0) < 1) }
    const shown = n => { let o = 1; for (let e = n; e && e !== s.el; e = e.parentElement) { const c = getComputedStyle(e); if (c.visibility === 'hidden' || c.display === 'none') return false; o *= +c.opacity } return o > 0.5 }
    for (let t = s.enter.dur + 0.1; t < s.dur - 0.05; t += 0.2) {
      if (swing(lens(s, t), lens(s, Math.min(s.dur, t + 0.1))) > W * 0.018) continue
      seek(s.start + t)
      const c = lens(s, t); if (Math.abs(c.r) + Math.abs(c.rx) + Math.abs(c.ry) > 5) continue     // a wall of it going by is meant to run out of frame
      for (const n of bits) { if (n.children.length || !n.closest('.piece')) continue
        const k = n.textContent.replace(/\s+/g, ' ').trim(); if (!/\p{L}{2}/u.test(k)) continue
        const r = n.getBoundingClientRect(); if (!r.width || r.left < V.x - 2 || r.right > V.x + V.w + 2 || r.top < V.y - 2 || r.bottom > V.y + V.h + 2 || !shown(n)) continue
        const z = parseFloat(getComputedStyle(n).fontSize) * (n.offsetHeight ? r.height / n.offsetHeight : 1), m = read.get(k) || { big: 0, in: new Map() }
        if (z >= SMALL()) m.big += 0.2; const h = m.in.get(s.id) || { up: 0, best: 0 }; h.up += 0.2; if (z > h.best) h.best = z; m.in.set(s.id, h); read.set(k, m) }
      for (const n of bits) { const r = n.getBoundingClientRect(); if (r.height < H * 0.02 || r.width < 8 || r.width > W * 0.7 || r.height > H * 0.5) continue
        const vx = Math.min(V.x + V.w, r.right) - Math.max(V.x, r.left), vy = Math.min(V.y + V.h, r.bottom) - Math.max(V.y, r.top); if (vx <= 0 || vy <= 0) continue
        const a = vx / r.width, b = vy / r.height; if (a * b < 0.2 || a * b > 0.96 || !shown(n)) continue
        const side = b < a ? (r.top < V.y ? 'top' : 'bottom') : r.left < V.x ? 'left' : 'right', k = named(n); const m = cut.get(k) || { n: 0, side, t }; m.n++; cut.set(k, m) }
      for (const n of cards) { const r = n.getBoundingClientRect(); if (r.width < W * 0.2 || r.height < H * 0.12 || !shown(n)) continue
        const sides = { top: r.top - V.y, bottom: V.y + V.h - r.bottom, left: r.left - V.x, right: V.x + V.w - r.right }, near = Object.keys(sides).filter(k => sides[k] < edge); if (near.length !== 1) continue
        if (Math.abs(sides[near[0]]) < 2 && welded(n, near[0])) continue
        const over = -sides[near[0]] / (/top|bottom/.test(near[0]) ? r.height : r.width); if (over > 0.12) continue
        const k = named(n), m = flat.get(k) || { n: 0, side: near[0], t }; m.n++; flat.set(k, m) }
    }
    return [...[...cut].filter(([, m]) => m.n >= 3).slice(0, 3).map(([k, m]) => `"${q(k).slice(0, 40)}" is cut off by the ${m.side} edge at ${m.t.toFixed(1)}s while the frame is at rest. Bring it in, or go close enough that the cut is plainly meant.`),
      ...[...flat].filter(([, m]) => m.n >= 3).slice(0, 1).map(([k, m]) => `The card with "${k.slice(0, 40)}" sits hard against the ${m.side} edge at ${m.t.toFixed(1)}s. Give it air, or let the edge take a real share of it.`)]
  }
  // In a demo the product has to be read as it is used, and not only once
  const NEAR = () => W * 0.0146
  function distant(s) {
    let run = 0, long = 0, from = 0, size = 0
    for (let t = 0; t < s.dur; t += 0.2) { seek(s.start + t); let all = 0, ok = 0, best = 0
      for (const v of s.reels) for (const n of v.box.querySelectorAll('*')) { if (n.children.length) continue; const k = n.textContent.trim(); if (!/\p{L}{2}/u.test(k)) continue
        const r = n.getBoundingClientRect(); if (!r.width || r.right < V.x || r.left > V.x + V.w || r.bottom < V.y || r.top > V.y + V.h) continue
        const z = parseFloat(getComputedStyle(n).fontSize) * (n.offsetHeight ? r.height / n.offsetHeight : 1), c = k.split(/\s+/).length; all += c; if (z >= NEAR()) ok += c; best = Math.max(best, Math.min(z, NEAR())) }
      if (all > 2 && ok / all < 0.3) { run += 0.2; if (run > long) { long = run; from = t - run + 0.2; size = best } } else run = 0 }
    return { long, from: Math.max(0, from), size }
  }
  // a shade: wide, with nothing in it, and see-through or fading
  function veil(n) {
    if (n.closest('.piece') || n.querySelector('.piece') || n.textContent.trim() || (n.className + '').startsWith('fx-') || n.closest('.fx-shine')) return false
    if (n.offsetWidth < V.w * 0.5 || n.offsetHeight < V.h * 0.1) return false
    const c = getComputedStyle(n), dark = v => { const m = v.match(/[\d.]+/g); return m && (/oklab|oklch|color\(/.test(v) ? +m[0] < 0.35 : (+m[0] + +m[1] + +m[2]) / 3 < 70) && solidity(v) > 0.1 }
    return /gradient/.test(c.backgroundImage) ? (c.backgroundImage.match(/(rgba?|oklab|oklch|color)\([^)]*\)/g) || []).some(dark) : solidity(c.backgroundColor) < 0.98 && dark(c.backgroundColor)
  }
  // The product's own words at the size of a title, a name most of all, with an end cut off by
  // the frame for as long as the shot is at rest. Smaller words run out of a frame on purpose.
  function chopped(s) {
    let left = null
    for (const x of [0.6, 0.75, 0.9]) {
      seek(s.start + s.dur * x); const now = new Set()
      for (const p of s.el.querySelectorAll('.piece')) { const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
        for (let n; (n = w.nextNode());) { const t = n.data.trim(); if (t.length < 2 || t.split(/\s+/).length > 3 || (left && !left.has(t))) continue
          const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(); if (r.height < Math.min(W, H) * 0.09 || !n.parentElement.checkVisibility({ visibilityProperty: true })) continue
          const a = Math.max(r.left, 0), b = Math.min(r.right, W), in_ = (b - a) / r.width; if (in_ > 0.4 && in_ < 0.97 && r.top > 0 && r.bottom < H && clear(n.parentElement)) now.add(t) } }
      left = now; if (!left.size) return []
    }
    return [...left]
  }
  function phone(read) {
    const out = [], small = SMALL(), size = k => k.split(' ').length
    for (const s of shots) {
      const here = [...read].filter(([, m]) => m.in.has(s.id) && m.in.get(s.id).up >= 0.8); if (!here.length) continue
      const all = here.reduce((n, [k]) => n + size(k), 0), ok = here.filter(([, m]) => m.big > 0.5).reduce((n, [k]) => n + size(k), 0)
      if (all < 2 || (ok && ok / all >= 0.3)) continue
      const few = here.filter(([, m]) => m.big <= 0.5).sort((a, b) => b[1].in.get(s.id).best - a[1].in.get(s.id).best), lost = few.slice(0, 6).map(([k]) => k).join(', ').slice(0, 70)
      out.push({ shot: s.id, phone: true, say: `${ok ? 'Most of the' : 'The'} product's own words here are too small to read on a phone: "${lost}". They reach ${Math.floor(few[0][1].in.get(s.id).best)}px and need ${Math.ceil(small)} for half a second.`, fix: 'Go closer to the words that matter, or lift a smaller part and show it larger, for long enough to read them.' })
    }
    return out
  }
  function check() {
    const said = new Map(notes.map(n => [n.say, n])), read = new Map()
    // the product is shown by its own parts and never by a drawing of them
    for (const s of shots) { const fake = [...s.el.querySelectorAll('button,input,textarea,select,table,form,nav,[class*=btn],[class*=button],[class*=card],[class*=window],[class*=browser]')].filter(n => !n.closest('.piece') && !n.querySelector('.piece')); if (fake.length) said.set('fake' + s.id, { shot: s.id, level: 'error', say: `This draws interface that is not the product's (${[...new Set(fake.map(n => n.className || n.tagName.toLowerCase()))].slice(0, 3).join(', ')}). Lift the real part and use it as a piece.` }) }
    for (const s of shots) {
      const next = shots[shots.indexOf(s) + 1], end = s.dur + (next ? next.enter.dur * 0.3 : 0)
      const up = s.lines.map(() => 0)
      for (let t = 0; t < end; t += 0.1) { seek(s.start + t); s.lines.forEach((l, i) => { if (t >= l.at - 0.1 && (l.out == null || t < l.out) && legible(l)) up[i] += 0.1 }) }
      s.lines.forEach((l, i) => { const words = l.el.innerText.trim(), need = 0.35 + 0.22 * l.words, z = parseFloat(getComputedStyle(l.el).fontSize) * (l.el.getBoundingClientRect().height / (l.el.offsetHeight || 1) || 1)
        if (!l.words) return
        if (up[i] < 0.15) said.set(l, { shot: s.id, level: 'error', say: `"${words.slice(0, 48)}" can never be read whole: it is out of frame, out of focus or under something the whole time.` })
        else if (up[i] < need) said.set(l, { shot: s.id, say: `"${words.slice(0, 48)}" can be read for ${up[i].toFixed(1)}s and takes ${need.toFixed(1)}s.` })
        if (z < Math.min(W, H) * 0.026 && s.fxsize !== 0) said.set('z' + i + s.id, { shot: s.id, say: `"${words.slice(0, 40)}" is ${Math.round(z)}px tall, too small to read on a phone.` }) })
      for (const t of chopped(s)) said.set('cut' + s.id + t, { shot: s.id, level: 'error', say: `"${t.slice(0, 40)}" is cut off by the edge of the frame. Make it smaller or bring it in until all of it shows.` })
      for (const say of framing(s, read)) said.set(say, { shot: s.id, say })
      // a demo is watched to learn which control it was: it has to be in the picture, and of a size to see
      if (film.teach) for (const e of done(s)) { if (!e.p || e.v.hand === false) continue
        seek(s.start + Math.max(0, e.at - 0.05)); const o = pressed(e.v, e.p), n = `"${String(e.on || 'What').slice(0, 40)}"`, small = Math.min(o.w, o.h), need = Math.min(W, H) * 0.044
        if (o.x + o.w / 2 < V.x || o.y + o.h / 2 < V.y || o.x + o.w / 2 > V.x + V.w || o.y + o.h / 2 > V.y + V.h) said.set('off' + s.id + e.at, { shot: s.id, level: 'error', say: `${n} is pressed at ${e.at.toFixed(1)}s outside the frame. Bring the camera to it first.` })
        else if (small < need) said.set('tiny' + s.id + e.at, { shot: s.id, say: `${n} is ${Math.round(small)}px when it is pressed at ${e.at.toFixed(1)}s, too small to tell which control it was. Go closer until it is at least ${Math.ceil(need)}px, and be there before the press.` }) }
      if (film.teach && s.reels.length) { const w = distant(s); if (w.long > 1.7) said.set('far' + s.id, { shot: s.id, level: 'error', say: `From ${w.from.toFixed(1)}s the product is too far away to read for ${w.long.toFixed(1)}s: its words are ${Math.round(w.size)}px and need ${Math.ceil(NEAR())}. Show the whole of it for about a second, then be close.` }) }
      if (film.teach && s.el.querySelector('.piece')) { const n = [...s.world.querySelectorAll('*'), ...s.over.querySelectorAll('*')].find(n => veil(n) && (s.over.contains(n) || [...s.world.querySelectorAll('.piece')].some(p => p.compareDocumentPosition(n) & 4))); if (n) said.set('veil' + s.id, { shot: s.id, level: 'error', say: `Something dark is laid over the product here (${n.className || n.tagName.toLowerCase()}). ${V.own ? 'Captions have a strip of their own, so nothing needs to be dimmed for them. ' : ''}Take it away.` }) }
      // one state of the product swapped for the next between two frames, where everything else in the film glides
      if (HOUSE !== 'snap' && (!film.step || film.step >= FPS)) { const at1 = v => [...s.tracks].filter(([el, m]) => el.querySelector && el.querySelector('.piece') && m.has('opacity') && m.get('opacity').segs.some(g => g.t0 > 0.05 && g.t1 - g.t0 < 0.03 && +g.to === v)).map(([el, m]) => [el, m.get('opacity').segs.find(g => g.t0 > 0.05 && g.t1 - g.t0 < 0.03 && +g.to === v).t0]), off = at1(0)
        for (const [el, t] of at1(1)) { const was = off.find(([o, u]) => o !== el && Math.abs(u - t) < 0.06); if (!was) continue
          seek(s.start + t + 0.05); const big = n => card(n).getBoundingClientRect().height
          if (Math.abs(big(el) - big(was[0])) > H * 0.02) said.set('swap' + s.id + t, { shot: s.id, say: `The product jumps from one state to the next in a single frame at ${t.toFixed(1)}s. Let it grow: s.turn('the first', 'the second', { at }).` }) } }
      // a stretch where nothing at all happens
      let quiet = 0, worst = 0
      for (let t = 0; t < s.dur; t += 0.2) { quiet = travel(s.start + t, 0.1) < 0.4 && !s.fx.length ? quiet + 0.2 : 0; worst = Math.max(worst, quiet) }
      let fast = 0, when = 0; for (let t = 1 / FPS; t < s.dur; t += 1 / FPS) { if (s.lens.some((g, i) => i && g.set && Math.abs(g.t0 - t) < 1.5 / FPS)) continue; const v = swing(lens(s, t - 1 / FPS), lens(s, t)); if (v > fast) { fast = v; when = t } }
      if (fast > Math.max(W, H) * 0.032 && !s.lens.some(g => g.whip)) said.set('v' + s.id, { shot: s.id, say: `The camera crosses the frame too fast to follow at ${when.toFixed(1)}s. Give that move longer, or go less far.` })
      // the last thing anybody sees is a picture and not a freeze, however calm the film is
      if ((worst > 2.4 && !s.held) || (!next && worst > 1.3)) said.set('q' + s.id, { shot: s.id, level: next ? undefined : 'error', say: next ? `Nothing moves for ${worst.toFixed(1)}s.` : `The film stops moving ${worst.toFixed(1)}s before it ends. Let something carry on slowly under the last line.` })
    }
    for (const n of phone(read)) said.set('phone' + n.shot, n)
    seek(0)
    return [...said.values()]
  }
  const arrived = async () => { while (due.length) { const l = due; due = []; await Promise.all(l) } }
  window.stage = { load, seek: (t, n) => { due = []; seek(t); if (due.length && !LIVE) return arrived().then(() => { mark(n || 0); return true }); mark(n || 0); return true }, travel, check: () => { dry = true; try { return check() } finally { dry = false } }, now: () => ({ seconds: film.seconds, cues, notes }) }
})()
// Shown live inside the studio: the page there says what to play and hears where it is up
// to. It sits in a frame with an origin of its own, so nothing a shot does reaches the app.
if (window.parent !== window) (() => {
  let t = 0, on = false, last = 0, n = 0, len = 0, plan = null, rate = 1, warming = false, quiet = 0, hurry = false, quit = false
  // An effect is compiled by the graphics driver the first time it is drawn, which froze the
  // picture for half a second in the middle of the first showing. So before that showing,
  // while the page has a still over the frame, every scene is drawn at its joins and in its
  // middle, and then the film is put back where it was. It gives way to whoever is using the
  // page, and only stops being polite about it when they have asked to see the film.
  const warm = async ids => {
    if (warming || on || !plan) return
    warming = true; quit = false; const done = []
    const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))), rest = ms => new Promise(r => setTimeout(r, ms))
    const beat = async () => { await frame(); if (!hurry) await rest(24); while (!hurry && !quit && performance.now() < quiet) await rest(60) }
    await beat()
    for (const s of plan.shots) { if (!ids.includes(s.id)) continue
      if (quit) break
      const join = s.turn || 0.4
      for (const x of [0.02, join * 0.2, join * 0.4, join * 0.6, join * 0.8, join + 0.15, s.dur * 0.4, s.dur * 0.7, s.dur - 0.1]) { window.stage.seek(Math.min(len - 0.01, s.start + Math.max(0, x)), ++n % 60000); await beat(); if (quit) break }
      if (!quit) done.push(s.id) }
    warming = hurry = false; window.stage.seek(t, ++n % 60000); await frame(); tell({ warm: done })
  }
  const tell = m => window.parent.postMessage({ stage: true, ...m }, '*')
  const frame = now => { if (!on) return; t += Math.min(0.1, (now - last) / 1000) * rate; last = now; if (t >= len) { t = len - 0.001; on = false } window.stage.seek(t, ++n % 60000); tell({ t, on }); if (on) requestAnimationFrame(frame) }
  window.addEventListener('message', async e => {
    const m = e.data || {}; if (e.source !== window.parent) return
    if (m.film) { on = false; try { const p = await window.stage.load(m.film); plan = p; len = p.seconds; t = Math.min(m.t || 0, len - 0.01); window.stage.seek(t, 1); tell({ loaded: m.key, plan: { seconds: p.seconds, shots: p.shots }, t, on }) } catch (x) { tell({ failed: x.message }) } }
    if (m.warm) { hurry = !!m.hurry; return warm(m.warm) }
    if (m.hurry) hurry = true
    if (m.rate > 0) rate = Math.min(4, m.rate)
    if (m.wait) quiet = performance.now() + m.wait
    if (m.seek != null && len) { t = Math.max(0, Math.min(len - 0.001, m.seek)); quit = warming && !hurry; if (!warming) window.stage.seek(t, ++n % 60000); tell({ t, on }) }
    if (m.play && len) { if (t >= len - 0.05) t = 0; if (!on) { on = true; last = performance.now(); requestAnimationFrame(frame) } }
    if (m.pause) { on = false; tell({ t, on }) }
  })
  tell({ ready: true })
})()
