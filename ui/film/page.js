// What runs inside the page on the set, in a world of its own so the page can neither see
// it nor be broken by it. Exported as source text: set.js puts it in each document.
//
// Finding is by what a person would call the thing. A step says "Sign up" and never a
// coordinate or a selector, which is what lets the same script run again after a redesign.

function install() {
  if (window.__fetchSet) return true
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim()
  const low = s => norm(s).toLowerCase()
  const ACTS = 'a[href],button,input,select,textarea,summary,label,[role=button],[role=link],[role=tab],[role=menuitem],[role=option],[role=checkbox],[role=radio],[role=switch],[role=combobox],[contenteditable=""],[contenteditable=true],[onclick],[tabindex]:not([tabindex="-1"])'
  const FIELDS = 'input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable=""],[contenteditable=true],[role=textbox],[role=combobox],[role=searchbox]'

  // every element, open shadow roots included, and pages of the same site set inside this one
  const inside = n => { if (n.tagName !== 'IFRAME') return null; try { const d = n.contentDocument; return d && d.body ? d : null } catch { return null } }
  function* all(root = document) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT)
    let n = w.nextNode()
    while (n) { yield n; if (n.shadowRoot) yield* all(n.shadowRoot); const d = inside(n); if (d) yield* all(d); n = w.nextNode() }
  }
  const everything = all
  const pages = (d = document) => [d, ...[...d.querySelectorAll('iframe')].map(inside).filter(Boolean).flatMap(pages)]
  const winOf = el => el.ownerDocument.defaultView || window
  // how far in from this page's own corner the page an element lives in begins
  const offset = el => { let x = 0, y = 0; for (let f = winOf(el).frameElement; f; f = winOf(f).frameElement) { const r = f.getBoundingClientRect(); x += r.x + f.clientLeft; y += r.y + f.clientTop } return { x, y } }
  const seen = el => {
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) return false
    return el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) : true
  }
  const labelOf = el => {
    const by = el.getAttribute('aria-labelledby')
    if (by) { const t = by.split(/\s+/).map(i => { const n = el.ownerDocument.getElementById(i); return n ? n.innerText : '' }).join(' '); if (norm(t)) return norm(t) }
    const own = el.getAttribute('aria-label'); if (own) return norm(own)
    if (el.labels && el.labels.length) return norm([...el.labels].map(l => l.innerText).join(' '))
    return ''
  }
  const nameOf = el => labelOf(el) || norm(el.innerText || '') || norm(el.placeholder) || norm(el.value && el.type !== 'password' ? el.value : '') ||
    norm(el.getAttribute('title')) || norm(el.getAttribute('alt')) || norm((el.querySelector && el.querySelector('img[alt],svg[aria-label],svg title') || {}).alt) || ''
  // every way a field might be spoken of: its label, its hint, its name
  const fieldNames = el => [labelOf(el), el.placeholder, el.getAttribute('title'), el.name, el.id, el.type].map(norm).filter(Boolean)

  function score(name, want) {
    const a = low(name), b = low(want)
    if (!a || !b) return 0
    if (a === b) return 100
    const bare = s => s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    if (bare(a) && bare(a) === bare(b)) return 96
    if (a.startsWith(b)) return 84 - Math.min(20, (a.length - b.length) / 8)
    if (a.includes(b)) return 70 - Math.min(30, (a.length - b.length) / 8)
    const words = bare(b).split(' ').filter(w => w.length > 2)
    if (words.length > 1) { const hit = words.filter(w => bare(a).includes(w)).length / words.length; if (hit >= 0.75) return 40 * hit }
    return 0
  }
  const boxOf = el => { const r = el.getBoundingClientRect(), o = offset(el); return { x: r.x + o.x, y: r.y + o.y, w: r.width, h: r.height } }
  const inView = r => r.y + r.h > 4 && r.y < innerHeight - 4 && r.x + r.w > 4 && r.x < innerWidth - 4
  // is this element what a click at its middle would really reach
  const reach = el => {
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2
    const w = winOf(el); if (x < 0 || y < 0 || x > w.innerWidth || y > w.innerHeight) return true
    let n = el.ownerDocument.elementFromPoint(x, y)
    while (n && n.shadowRoot) { const d = n.shadowRoot.elementFromPoint(x, y); if (!d || d === n) break; n = d }
    return !n || n === el || el.contains(n) || n.contains(el) || (n.closest && n.closest('label') && n.closest('label').control === el)
  }

  function find(want, mode) {
    if (/^css=/.test(want)) { try { for (const d of pages()) for (const el of d.querySelectorAll(want.slice(4))) if (seen(el)) return el; return null } catch { return null } }
    let best = null, top = 0
    const consider = (el, s) => {
      if (!s || !seen(el)) return
      const r = boxOf(el)
      s += inView(r) ? 4 : 0
      if (mode !== 'text') { s += reach(el) ? 3 : -12; if (el.disabled || el.getAttribute('aria-disabled') === 'true') s -= 25 }
      s -= Math.min(6, (r.w * r.h) / (innerWidth * innerHeight) * 8)          // the tighter of two is the one meant
      if (s > top + 0.01) { top = s; best = el }
    }
    if (mode === 'field') {
      for (const el of all()) if (el.matches(FIELDS)) consider(el, Math.max(0, ...fieldNames(el).map(n => score(n, want))))
      return top >= 30 ? best : null
    }
    if (mode === 'act') {
      for (const el of all()) if (el.matches(ACTS)) consider(el, Math.max(score(nameOf(el), want), el.matches(FIELDS) ? Math.max(0, ...fieldNames(el).map(n => score(n, want))) - 2 : 0))
      if (top >= 34) return best
    }
    // text: the smallest element whose own words are these
    for (const el of all()) {
      if (/^(SCRIPT|STYLE|NOSCRIPT|HTML|BODY|HEAD)$/.test(el.tagName)) continue
      const t = el.matches('input,textarea') ? el.value || el.placeholder : el.innerText
      if (!t || t.length > 4000 || !low(t).includes(low(want))) continue
      consider(el, score(t, want) || (low(t).includes(low(want)) ? 30 : 0))
    }
    return best
  }
  const frac = r => ({ x: r.x / innerWidth, y: r.y / innerHeight, w: r.w / innerWidth, h: r.h / innerHeight })
  const where = el => { const b = boxOf(el); return { px: b, box: frac(b), view: inView(b), name: nameOf(el).slice(0, 80), tag: el.tagName.toLowerCase(),
    href: (el.closest && el.closest('a[href]') || {}).href || null, type: el.type || null, writes: el.matches(FIELDS) && el.tagName !== 'SELECT' } }

  // The line of things this one stands in, five cards across a page, as one box: a gentle
  // zoom on the third of them should not cut the first and the fifth in half.
  const rowOf = el => {
    for (let n = el, i = 0; n && n.parentElement && n.tagName !== 'BODY' && i < 5; i++, n = n.parentElement) {
      const me = boxOf(n), mates = [...n.parentElement.children].filter(c => c !== n && seen(c)).map(boxOf)
        .filter(r => Math.abs(r.y - me.y) < me.h * 0.25 && Math.abs(r.h - me.h) < me.h * 0.5 && (r.x >= me.x + me.w - 2 || r.x + r.w <= me.x + 2))
      if (!mates.length) continue
      const all = [me, ...mates], x = Math.min(...all.map(r => r.x)), y = Math.min(...all.map(r => r.y))
      return frac({ x, y, w: Math.max(...all.map(r => r.x + r.w)) - x, h: Math.max(...all.map(r => r.y + r.h)) - y })
    }
    return null
  }

  const scrollerOf = el => { let n = el && el.parentElement
    while (n) { const s = getComputedStyle(n); if (/(auto|scroll|overlay)/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 8) return n; n = n.parentElement || (n.getRootNode && n.getRootNode().host) }
    const d = el ? el.ownerDocument : document; return d.scrollingElement || d.documentElement }
  const isRoot = s => { const d = s.ownerDocument; return s === d.scrollingElement || s === d.documentElement || s === d.body }
  // An eased scroll drawn by the page itself: leaves rest and settles, a length set by
  // how far it goes, so it reads as a hand on a trackpad and never as a jump.
  function glide(s, to) {
    const w = winOf(s), top = () => (isRoot(s) ? w.scrollY : s.scrollTop), from = top()
    const max = s.scrollHeight - (isRoot(s) ? w.innerHeight : s.clientHeight)
    to = Math.max(0, Math.min(max, to))
    const dist = to - from
    if (Math.abs(dist) < 3) return Promise.resolve(0)
    const ms = Math.min(1500, 480 + Math.abs(dist) * 0.55), t0 = performance.now()
    const put = y => (isRoot(s) ? w.scrollTo({ top: y, behavior: 'instant' }) : s.scrollTo({ top: y, behavior: 'instant' }))
    return new Promise(done => { const f = now => {
      const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
      put(from + dist * e); k < 1 ? requestAnimationFrame(f) : done(dist) }; requestAnimationFrame(f) })
  }

  const active = () => { let el = document.activeElement; for (let n; el && (n = (el.shadowRoot && el.shadowRoot.activeElement) || (inside(el) || {}).activeElement);) el = n; return el }
  // The element somebody means by a few words: a control for itself, or the card or form the
  // words belong to when that has an edge of its own. css= is exactly that element.
  function pick(want) {
    let el = find(want, 'act') || find(want, 'text')
    if (el && !/^css=/.test(want)) {
      const n = el.closest('button,a[href],input,select,textarea'); if (n) el = n
      else for (let c = el, i = 0; c && c !== c.ownerDocument.body && i < 5; i++, c = c.parentElement) { const r = boxOf(c), s = getComputedStyle(c); if (r.w > innerWidth * 0.94) break; if (parseFloat(s.borderTopWidth) > 0 || s.boxShadow !== 'none' || (parseFloat(s.borderTopLeftRadius) > 3 && !/, 0\)$|transparent/.test(s.backgroundColor))) { el = c; break } }
    }
    return el
  }

  window.__fetchSet = {
    find: (want, mode) => { const el = find(want, mode); return el ? where(el) : null },
    // What a scene is about is the card and not the three words on it: out from the words
    // to the nearest thing with an edge of its own, unless that is most of the page
    thing(want) {
      const el = find(want, 'text') || find(want, 'act')
      if (!el) return null
      let n = el
      for (let i = 0; n && n.tagName !== 'BODY' && i < 6; i++, n = n.parentElement) {
        const r = boxOf(n), s = getComputedStyle(n), area = r.w * r.h / (innerWidth * innerHeight)
        if (area > 0.42 || r.w > innerWidth * 0.94) break
        const edged = parseFloat(s.borderTopWidth) > 0 || s.boxShadow !== 'none' || (parseFloat(s.borderTopLeftRadius) > 3 && !/^(transparent|rgba\(\d+, \d+, \d+, 0\))$/.test(s.backgroundColor))
        if (edged && r.w > 40 && r.h > 24) return { ...where(n), card: true, row: rowOf(n) }
      }
      return { ...where(el), card: false, row: rowOf(el) }
    },
    // The element itself, for lifting off the page (motion/lift.js). `page` is all of it.
    async lift(want) {
      if (!want || want === 'page') return { ...window.__fetchLift(document.body, true), name: document.title }
      const el = pick(want)
      if (!el) return null
      // a page often waits for a thing to be looked at before it draws it
      el.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise(r => setTimeout(r, 900)); await window.__fetchSet.settled()
      const o = offset(el), it = window.__fetchLift(el); it.px = { ...it.px, x: it.px.x + o.x, y: it.px.y + o.y }
      return { ...it, name: nameOf(el).slice(0, 80) }
    },
    // Where a part sits and how it stands, for filming it at work without taking it off the page
    async spot(want) {
      if (!want || want === 'page') { const c = getComputedStyle(document.body).backgroundColor; return { x: 0, y: 0, w: innerWidth, h: innerHeight, radius: 0, ground: /, 0\)$|transparent/.test(c) ? null : c } }
      const el = pick(want); if (!el) return null
      const r = boxOf(el); if (r.y < 0 || r.y + r.h > innerHeight) { el.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise(r => setTimeout(r, 400)) }
      let ground = null; for (let n = el; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c && !/, 0\)$|transparent/.test(c)) { ground = c; break } }
      return { ...boxOf(el), radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, ground }
    },
    // The words showing inside a box, each where it sits and how tall it is set
    says(b) {
      const out = []
      for (const el of all()) {
        if (/^(SCRIPT|STYLE|NOSCRIPT|IFRAME)$/.test(el.tagName) || out.length >= 160) continue
        const t = el.matches('input,textarea') ? (el.type === 'password' ? '' : el.value || el.placeholder) : [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join(' ')
        if (!norm(t) || !seen(el)) continue
        let r = boxOf(el); if (!el.matches('input,textarea')) { const g = document.createRange ? el.ownerDocument.createRange() : null, k = [...el.childNodes].filter(n => n.nodeType === 3 && norm(n.data)); if (g && k.length) { g.setStart(k[0], 0); g.setEnd(k[k.length - 1], k[k.length - 1].data.length); const q = g.getBoundingClientRect(), o = offset(el); if (q.width) r = { x: q.x + o.x, y: q.y + o.y, w: q.width, h: q.height } } }
        if (r.x + r.w <= b.x + 1 || r.y + r.h <= b.y + 1 || r.x >= b.x + b.w - 1 || r.y >= b.y + b.h - 1) continue
        // scrolled out of the box it lives in is not showing
        let cut = false; const mid = { x: r.x + r.w / 2, y: r.y + r.h / 2 }; for (let p = el.parentElement; p && !cut; p = p.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowY)) { const q = boxOf(p); if (q.h > 0 && (mid.y < q.y || mid.y > q.y + q.h)) cut = true }
        if (!cut) out.push({ t: norm(t).slice(0, 200), x: r.x - b.x, y: r.y - b.y, w: r.w, h: r.h, z: parseFloat(getComputedStyle(el).fontSize) || 14, act: !!el.closest(ACTS) })
      }
      return out
    },
    async bring(want, mode, instant) {
      const el = find(want, mode)
      if (!el) return null
      const b = el.getBoundingClientRect(), r = { x: b.x, y: b.y, w: b.width, h: b.height }, s = scrollerOf(el), w = winOf(el), innerHeight = w.innerHeight
      const room = innerHeight * 0.14
      if (r.y < room || r.y + Math.min(r.h, innerHeight * 0.6) > innerHeight - room) {
        const base = isRoot(s) ? 0 : s.getBoundingClientRect().top, h = isRoot(s) ? innerHeight : s.clientHeight
        const now = isRoot(s) ? w.scrollY : s.scrollTop
        const to = now + (r.y - base) - Math.max(room, (h - r.h) * 0.42)
        if (instant) { isRoot(s) ? w.scrollTo({ top: to, behavior: 'instant' }) : s.scrollTo({ top: to, behavior: 'instant' }) } else await glide(s, to)
      }
      return where(el)
    },
    async by(px, instant) {
      let mid = document.elementFromPoint(innerWidth / 2, innerHeight / 2); for (let d; mid && (d = inside(mid));) mid = d.elementFromPoint(winOf(d.body).innerWidth / 2, winOf(d.body).innerHeight / 2)
      const s = scrollerOf(mid), w = winOf(s), now = isRoot(s) ? w.scrollY : s.scrollTop
      if (instant) { isRoot(s) ? w.scrollBy({ top: px, behavior: 'instant' }) : s.scrollBy({ top: px, behavior: 'instant' }); return px }
      return glide(s, now + px)
    },
    // Did the words arrive? By their letters, since a field may put its own marks between
    holds(text) {
      const el = active()
      if (!el || el === el.ownerDocument.body) return false
      if (el.type === 'password' || el.tagName === 'IFRAME') return true
      const bare = s => low(s).replace(/[^\p{L}\p{N}]+/gu, ''), v = bare('value' in el ? el.value : el.innerText), t = bare(text)
      return !t || v.includes(t.slice(0, 12))
    },
    clear() { const el = active(); if (el && 'value' in el && el.value) { el.select && el.select() } return !!el },
    async settled() {
      // scroll bars are quieted in the page itself by the set, and here in the pages inside it
      for (const d of pages().slice(1)) if (!d.__quiet) { d.__quiet = true; const s = d.createElement('style'); s.textContent = '::-webkit-scrollbar{display:none!important}*{scrollbar-width:none!important}'; d.documentElement.append(s) }
      try { await Promise.race([Promise.all(pages().map(d => d.fonts.ready)), new Promise(r => setTimeout(r, 2500))]) } catch {}
      const pics = pages().flatMap(d => [...d.images]).filter(i => !i.complete && inView(boxOf(i)))
      await Promise.race([Promise.all(pics.map(i => new Promise(r => { i.onload = i.onerror = r }))), new Promise(r => setTimeout(r, 2500))])
      return true
    },
    // The page as an agent reads it: what it says, what can be pressed, what can be filled
    outline() {
      const heads = [], acts = [], fields = [], took = new Set()
      for (const el of all()) {
        if (!seen(el)) continue
        const r = boxOf(el), at = inView(r) ? 'now' : 'scroll'
        if (/^H[1-4]$/.test(el.tagName) && heads.length < 40) { const t = norm(el.innerText).slice(0, 120); if (t) heads.push({ text: t, level: +el.tagName[1], at }) }
        else if (el.matches(FIELDS) && fields.length < 30) fields.push({ name: fieldNames(el)[0] || el.tagName.toLowerCase(), type: el.type || 'text', at })
        else if (el.matches('a[href],button,summary,[role=button],[role=tab],[role=menuitem],[role=switch],[role=checkbox]') && acts.length < 70) {
          const t = nameOf(el).slice(0, 70), k = t.toLowerCase()
          if (t && !took.has(k)) { took.add(k); acts.push({ name: t, kind: el.tagName === 'A' ? 'link' : (el.getAttribute('role') || 'button'), at,
            ...(el.tagName === 'A' && el.getAttribute('href') ? { to: el.getAttribute('href').slice(0, 100) } : {}) }) }
        }
      }
      return { title: document.title, url: location.href, headings: heads, actions: acts, fields,
        text: norm(pages().map(d => d.body.innerText).join(' . ')).slice(0, 3500), height: Math.round(document.documentElement.scrollHeight), view: [innerWidth, innerHeight] }
    },
    // The product's own ground, ink, accent and faces, as the page is really drawn
    // What it is like, as things that can be measured: a film's direction starts from these
    // and not from what products in general are like.
    character(h, palette, ground) {
      const px = v => parseFloat(v) || 0, mid = l => (l.length ? l.sort((a, b) => a - b)[Math.floor(l.length / 2)] : 0), say = []
      const all = [...everything()].filter(e => e.closest('body')).slice(0, 5000).filter(el => { const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.top < innerHeight * 3 }), cs = new Map(all.map(el => [el, getComputedStyle(el)]))
      const press = all.filter(el => /^(BUTTON|A|INPUT|SELECT)$/.test(el.tagName) && cs.get(el).backgroundColor !== 'rgba(0, 0, 0, 0)'), hs = cs.get(h) || getComputedStyle(h), size = px(hs.fontSize)
      if (press.length) { const r = mid(press.map(el => { const b = el.getBoundingClientRect(); return Math.min(1, px(cs.get(el).borderTopLeftRadius) / (Math.min(b.width, b.height) / 2)) })); say.push(r > 0.85 ? 'controls are pills, fully round' : r > 0.3 ? 'controls have soft corners' : r > 0.06 ? 'controls have small, tight corners' : 'controls have hard square corners') }
      const boxes = all.filter(el => el.children.length), edged = boxes.filter(el => px(cs.get(el).borderTopWidth) >= 1 || px(cs.get(el).borderBottomWidth) >= 1), thick = mid(edged.map(el => Math.max(px(cs.get(el).borderTopWidth), px(cs.get(el).borderBottomWidth)))), shade = boxes.filter(el => cs.get(el).boxShadow !== 'none'), hard = shade.filter(el => /\)\s-?[\d.]+px\s-?[\d.]+px\s0px/.test(cs.get(el).boxShadow))
      if (edged.length > 6) say.push(thick >= 2 ? 'heavy drawn outlines' : 'thin ruled lines between things'); if (shade.length > 3) say.push(hard.length > shade.length / 2 ? 'hard offset shadows, like something printed or cut out' : 'soft shadows, things float a little')
      const track = size ? px(hs.letterSpacing) / size : 0
      say.push(`main line set in ${(hs.fontFamily || '').split(',')[0].replace(/["']/g, '')}, ${Math.round(size)}px, weight ${hs.fontWeight}${hs.fontStyle === 'italic' ? ', italic' : ''}${hs.textTransform === 'uppercase' ? ', capitals' : ''}${track < -0.025 ? ', pulled tight' : track > 0.02 ? ', spaced out' : ''}, ${hs.textAlign === 'center' ? 'centred' : 'ranged left'}`)
      const faces = new Set(all.filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.data.trim())).map(el => cs.get(el).fontFamily.split(',')[0].replace(/["']/g, ''))); if (faces.size > 1) say.push(`typefaces in use: ${[...faces].slice(0, 5).join(', ')}`)
      const pics = all.filter(el => /^(IMG|VIDEO|CANVAS|PICTURE)$/.test(el.tagName) || /url\(/.test(cs.get(el).backgroundImage)), area = pics.reduce((n, el) => { const r = el.getBoundingClientRect(); return n + r.width * r.height }, 0) / (innerWidth * innerHeight * 3)
      say.push(area > 0.5 ? 'pictures carry the page' : area > 0.12 ? 'some pictures' : 'almost no pictures: type and interface do the work'); if (all.some(el => cs.get(el).imageRendering === 'pixelated')) say.push('pixel art, drawn on a coarse grid')
      const text = norm(pages().map(d => d.body.innerText).join(' . ')).slice(0, 6000), words = text.split(' ').length, sent = text.split(/[.!?]+\s/).filter(x => x.split(' ').length > 2), per = words / Math.max(1, document.body.scrollHeight / innerHeight)
      say.push(per > 170 ? 'dense: a lot on screen at once' : per > 70 ? 'moderately full pages' : 'very little on screen at once')
      if (sent.length > 4) say.push(`sentences run about ${Math.round(sent.reduce((n, x) => n + x.split(' ').length, 0) / sent.length)} words${/!/.test(text) ? ', some exclaimed' : ''}${(text.match(/\byou(r)?\b/gi) || []).length > words / 45 ? ', spoken straight to "you"' : ''}`)
      const rgb = k => k.match(/[0-9A-F]{2}/g).map(x => parseInt(x, 16)), sat = k => { const c = rgb(k), a = Math.max(...c), b = Math.min(...c); return a ? (a - b) / a : 0 }, loud = palette.filter(k => sat(k) > 0.45 && Math.max(...rgb(k)) > 70)
      say.push(`${rgb(ground).reduce((a, b) => a + b) / 3 < 90 ? 'dark' : 'light'} ground, ${loud.length > 3 ? 'many strong colours' : loud.length > 1 ? 'a few strong colours' : loud.length ? 'one strong colour' : 'almost no colour'}`)
      let runs = []; try { runs = document.getAnimations().filter(a => a.playState === 'running') } catch {} ; const steps = runs.some(a => { try { return /steps/.test(a.effect.getTiming().easing) || a.effect.getKeyframes().some(k => /steps/.test(k.easing)) } catch { return false } })
      const slow = mid(all.map(el => Math.max(...cs.get(el).transitionDuration.split(',').map(px))).filter(x => x > 0))
      say.push(runs.length ? `${runs.length > 8 ? 'a lot moves' : 'a little moves'} by itself${steps ? ', in steps like frames of a sprite' : ''}` : 'nothing moves by itself'); if (slow) say.push(slow < 0.16 ? 'quick, clipped changes' : slow > 0.38 ? 'slow, eased changes' : 'ordinary easing')
      return say
    },
    style() {
      const rgb = c => { const m = /rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?/.exec(c || ''); return m && (m[4] === undefined || +m[4] > 0.5) ? [+m[1], +m[2], +m[3]] : null }
      // any CSS colour space through a canvas, since a page may well be written in oklch
      const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true })
      const any = c => { if (!c || c === 'transparent') return null; const d = rgb(c); if (d) return d; if (/^rgba/.test(c)) return null
        cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const p = cx.getImageData(0, 0, 1, 1).data; return p[3] > 128 ? [p[0], p[1], p[2]] : null }
      const hex = c => c && '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
      const sat = c => { const a = Math.max(...c), b = Math.min(...c); return a ? (a - b) / a : 0 }
      let ground = null
      for (const el of [document.elementFromPoint(6, innerHeight / 2), document.body, document.documentElement]) {
        let n = el; while (n && !ground) { ground = any(getComputedStyle(n).backgroundColor); n = n.parentElement }
        if (ground) break
      }
      ground = ground || [255, 255, 255]
      const h = pages().flatMap(d => [...d.querySelectorAll('h1,h2')]).find(seen) || document.body
      const ink = any(getComputedStyle(h).color) || (ground[0] > 128 ? [20, 20, 20] : [245, 245, 245])
      const tally = new Map()
      for (const el of pages().flatMap(d => [...d.querySelectorAll('a,button,[role=button],input[type=submit]')])) {
        if (!seen(el)) continue
        const s = getComputedStyle(el), r = boxOf(el)
        for (const [c, w] of [[any(s.backgroundColor), Math.min(4, r.w * r.h / 4000) + 1], [any(s.color), 0.4]])
          if (c && sat(c) > 0.35 && Math.max(...c) > 60) tally.set(hex(c), (tally.get(hex(c)) || 0) + w)
      }
      const accent = [...tally].sort((a, b) => b[1] - a[1])[0]
      // everything else it paints with, most of it first, so a film can be lit in the product's own colours
      const area = new Map()
      for (const el of [...all()].slice(0, 4000)) { const r = el.getBoundingClientRect(); if (r.width < 8 || r.height < 8) continue; const cs = getComputedStyle(el), a = Math.sqrt(Math.min(r.width, innerWidth) * Math.min(r.height, innerHeight))
        for (const c of [any(cs.backgroundColor), ...((cs.backgroundImage.match(/rgba?\([^)]+\)/g) || []).slice(0, 4).map(any))]) if (c) { const k = hex(c); area.set(k, (area.get(k) || 0) + a * (1 + sat(c) * 5)) } }
      const palette = []; for (const [k] of [...area].sort((a, b) => b[1] - a[1])) { const p = k.match(/[0-9A-F]{2}/g).map(x => parseInt(x, 16)); if (palette.every(q => Math.hypot(...q.match(/[0-9A-F]{2}/g).map((x, i) => parseInt(x, 16) - p[i])) > 34)) palette.push(k); if (palette.length >= 9) break }
      const face = el => (getComputedStyle(el).fontFamily || '').split(',')[0].replace(/["']/g, '').trim()
      return { colours: { ground: hex(ground), ink: hex(ink), accent: accent ? accent[0] : null }, palette, font: face(h), body: face(document.body),
        character: this.character(h, palette, hex(ground)),
        name: norm((document.querySelector('meta[property="og:site_name"]') || {}).content || ''), about: norm((document.querySelector('meta[name=description]') || {}).content || '').slice(0, 300) }
    },
  }
  return true
}

// Things on a page that are not the product: scroll bars, and the badges a dev server
// draws over its own work. One pixel is kept moving so a still page still hands over
// frames, and a scene that holds on something quiet keeps its full length.
const QUIET = `::-webkit-scrollbar{display:none!important}*{scrollbar-width:none!important}
nextjs-portal,vite-error-overlay,#__next-build-watcher,[data-nextjs-toast],[data-next-badge-root],#webpack-dev-server-client-overlay{display:none!important}
@keyframes __fetch_tick{from{opacity:.001}to{opacity:.004}}
html::after{content:"";position:fixed;right:0;bottom:0;width:1px;height:1px;background:#808080;pointer-events:none;z-index:2147483647;animation:__fetch_tick .1s linear infinite alternate}`

module.exports = { source: `(${install.toString()})()`, install, QUIET }
