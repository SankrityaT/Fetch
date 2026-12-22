// Lifting a real part of a product off its page: the elements themselves with the styles
// they are drawn with, so a launch film shows the product and never a drawing of it, at any
// size, with every part of it free to move. The first half runs inside the page on the set
// (page.js finds the thing); the second half fetches the pictures and typefaces it needs.
// Main-process module.

function install() {
  if (window.__fetchLift) return true
  const SKIP = /^(-webkit-(locale|user-|tap|app-region|font-smoothing|rtl|print|mask-box|perspective|transform-origin)|animation|transition|cursor|will-change|perspective-origin|transform-origin|content-visibility|contain-intrinsic|view-|scroll|timeline|anchor|position-(anchor|area|try|visibility)|inline-size|block-size|(min|max)-(inline|block)-size|inset-|margin-(block|inline)|padding-(block|inline)|border-(block|inline|start|end)|overflow-(block|inline|anchor|clip)|overscroll|pointer-events|user-select|touch-action|interactivity|speak|page|orphans|widows|app-region|caret|resize|field-sizing|interpolate|reading|text-size-adjust|d$|content$|counter|will|math|ruby|buffered|baseline-source|dynamic-range|forced|color-interpolation|origin-trial|corner|zoom$)/
  const INHERIT = new Set(['border-collapse', 'border-spacing', 'caption-side', 'color', 'color-scheme', 'direction', 'empty-cells', 'font-family', 'font-feature-settings', 'font-kerning', 'font-optical-sizing', 'font-size', 'font-stretch', 'font-style', 'font-variant', 'font-variant-caps', 'font-variant-ligatures', 'font-variant-numeric', 'font-variant-east-asian', 'font-variant-alternates', 'font-variant-position', 'font-variation-settings', 'font-weight', 'font-synthesis-weight', 'font-synthesis-style', 'hyphens', 'letter-spacing', 'line-break', 'line-height', 'list-style-image', 'list-style-position', 'list-style-type', 'overflow-wrap', 'quotes', 'tab-size', 'text-align', 'text-align-last', 'text-indent', 'text-rendering', 'text-shadow', 'text-transform', 'text-underline-position', 'text-wrap-mode', 'text-wrap-style', 'visibility', 'white-space-collapse', 'word-break', 'word-spacing', 'writing-mode', '-webkit-text-fill-color', '-webkit-text-stroke-width', '-webkit-text-stroke-color', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity', 'fill-opacity', 'fill-rule'])
  const SVGNS = 'http://www.w3.org/2000/svg'
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
  const slug = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 36).replace(/-+$/, '')
  const px = v => parseFloat(v) || 0
  // Every address in a style value, handed to `to`. An address in quotes ends at its own
  // quote and nowhere sooner: a drawing written into the stylesheet has addresses of its own
  // inside it, and stopping at the first bracket cut the drawing to pieces. One like that
  // comes back with its quotes and brackets spelled out, so nothing after this can either.
  const URLS = /url\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|((?:[^"')\s\\]|\\.)*))\s*\)/g
  const SPELL = { '"': '%22', "'": '%27', '(': '%28', ')': '%29' }
  const addresses = window.__fetchAddresses = (v, to) => v.replace(URLS, (m, a, b, c) => {
    const u = (a ?? b ?? c).replace(/\\(["'()\\\s])/g, '$1')
    return /^data:/i.test(u) ? `url("${u.replace(/["'()]/g, q => SPELL[q])}")` : to(u)
  })

  window.__fetchLift = function lift(root, whole) {
    // a part may live in a page set inside this one: what is asked of the page is asked of its own
    const document = root.ownerDocument, { location, innerWidth, innerHeight } = document.defaultView
    // where it comes to rest, not half way through arriving
    for (const a of document.getAnimations()) { try { a.effect.getComputedTiming().iterations === Infinity ? a.pause() : a.finish() } catch {} }
    const plain = document.createElement('div'); plain.style.cssText = 'all:initial;display:block;position:absolute;left:-9999px'; document.documentElement.append(plain)
    const base = getComputedStyle(plain), names = [...base].filter(p => !SKIP.test(p)), rest = {}; for (const p of names) rest[p] = base.getPropertyValue(p)
    rest.position = 'static'; rest.left = rest.right = rest.top = rest.bottom = 'auto'
    const urls = [], fams = new Set(), chars = new Set(), tree = [], parts = [], took = new Map()
    let count = 0
    const url = u => { let i = urls.indexOf(u); if (i < 0) i = urls.push(u) - 1; return `fetch-lift:${i}:` }
    const inUrls = v => addresses(v, u => (/^#/.test(u) || (/#[\w-]+$/.test(u) && u.split('#')[0] === location.href.split('#')[0]) ? `url(#${u.split('#')[1]})` : `url('${url(u)}')`))
    const name = t => { const b = slug(t); if (!b) return null; const n = (took.get(b) || 0) + 1; took.set(b, n); return n > 1 ? `${b}-${n}` : b }

    function styleOf(cs, up, o = {}) {
      const g = p => cs.getPropertyValue(p), out = []
      const gone = { }
      for (const s of ['top', 'right', 'bottom', 'left']) if (px(g(`border-${s}-width`)) === 0) gone[`border-${s}-color`] = gone[`border-${s}-style`] = gone[`border-${s}-width`] = 1
      if (g('outline-style') === 'none') gone['outline-color'] = gone['outline-width'] = gone['outline-offset'] = 1
      if (g('text-decoration-line') === 'none') gone['text-decoration'] = gone['text-decoration-color'] = gone['text-decoration-style'] = 1
      if (g('column-rule-style') === 'none') gone['column-rule-color'] = gone['column-rule-width'] = 1
      if (g('-webkit-text-fill-color') === g('color')) gone['-webkit-text-fill-color'] = 1
      if (px(g('-webkit-text-stroke-width')) === 0) gone['-webkit-text-stroke-color'] = 1
      gone['text-emphasis-color'] = gone['-webkit-text-emphasis-color'] = gone['text-emphasis'] = 1
      const inline = g('display') === 'inline'
      for (const p of names) {
        if (gone[p] || (o.drop && o.drop.has(p))) continue
        if (inline && /^(width|height)$/.test(p)) continue
        const v = g(p)
        if (!v) continue
        if (INHERIT.has(p) ? (up ? v === up.getPropertyValue(p) : false) : v === rest[p]) continue
        out.push(`${p}:${/url\(/.test(v) ? inUrls(v) : v}`)
      }
      if (g('transform') !== 'none') out.push(`transform-origin:${g('transform-origin')}`)
      fams.add(`${g('font-family')}|${g('font-weight')}|${g('font-style')}`)
      return out.join(';')
    }
    const say = t => { for (const c of t) chars.add(c.codePointAt(0)); return esc(t) }

    function pseudo(el, which, up) {
      const cs = getComputedStyle(el, which), c = cs.content
      if (!c || c === 'none' || c === 'normal' || cs.display === 'none') return ''
      let pic = null; if (/^url\(/.test(c)) { const put = addresses(c, u => (pic = url(u))); pic = pic || (/^url\("([^"]*)"\)/.exec(put) || [])[1] || null }
      const text = pic ? '' : (c.match(/"((?:[^"\\]|\\.)*)"/g) || []).map(x => x.slice(1, -1).replace(/\\(.)/g, '$1')).join('')
      return `<div style="${esc(styleOf(cs, up))}">${pic ? `<img src="${esc(pic)}">` : say(text)}</div>`
    }
    function svg(el) {
      const c = el.cloneNode(true), a = [el, ...el.querySelectorAll('*')], b = [c, ...c.querySelectorAll('*')]
      a.forEach((x, i) => {
        const cs = getComputedStyle(x), keep = []
        for (const p of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'opacity', 'fill-opacity', 'stroke-opacity', 'color', 'fill-rule', 'display', 'transform', 'clip-path', 'mask', 'filter', 'stop-color', 'stop-opacity', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'dominant-baseline', 'letter-spacing']) { const v = cs.getPropertyValue(p); if (v && !(p !== 'fill' && p !== 'stroke' && p !== 'color' && v === rest[p])) keep.push(`${p}:${inUrls(v)}`) }
        b[i].removeAttribute('class'); for (const n of [...b[i].attributes]) if (/^on/i.test(n.name)) b[i].removeAttribute(n.name)
        b[i].setAttribute('style', keep.join(';'))
        // a symbol from elsewhere in the page comes along
        if (x.tagName === 'use') { const h = x.getAttribute('href') || x.getAttribute('xlink:href') || '', t = h[0] === '#' && document.getElementById(h.slice(1)); if (t) { const s = t.cloneNode(true), w = document.createElementNS(SVGNS, 'svg'); for (const v of ['viewBox', 'preserveAspectRatio']) if (t.getAttribute(v)) w.setAttribute(v, t.getAttribute(v)); w.append(...(t.tagName === 'symbol' ? s.childNodes : [s])); w.setAttribute('style', keep.join(';')); b[i].replaceWith(w) } }
      })
      c.querySelectorAll('script,foreignObject').forEach(n => n.remove())
      const cs = getComputedStyle(el); c.setAttribute('style', styleOf(cs, el.parentElement && getComputedStyle(el.parentElement)))
      return new XMLSerializer().serializeToString(c)
    }

    const at0 = root.getBoundingClientRect()
    function walk(el, up, top, deep = 0) {
      if (++count > 2600) return ''
      const cs = getComputedStyle(el), tag = el.tagName.toLowerCase()
      if (cs.display === 'none' || /^(script|style|noscript|template|link|meta|title|head|iframe|object|embed)$/.test(tag)) return ''
      if (tag === 'svg') return svg(el)
      const drop = new Set(top ? ['position', 'left', 'top', 'right', 'bottom', 'margin-top', 'margin-left', 'margin-right', 'margin-bottom', 'float', 'transform', 'translate', 'rotate', 'scale', 'grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end', 'align-self', 'justify-self', 'flex-grow', 'flex-shrink', 'flex-basis', 'order', ...(whole ? ['height', 'min-height', 'overflow-x', 'overflow-y'] : [])] : [])
      let style = styleOf(cs, up, { drop }), attr = '', inner = ''
      if (top) style += `;position:relative;margin:0${cs.display === 'inline' ? ';display:inline-block' : ''}`
      const own = [...el.childNodes].some(n => n.nodeType === 3 && n.data.trim()), press = el.matches('a[href],button,[role=button],[role=tab],summary,input[type=submit],input[type=button]'), field = el.matches('textarea,select,input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=submit]):not([type=button]):not([type=range]):not([type=color]):not([type=file])')
      const words = (el.getAttribute('aria-label') || el.innerText || el.placeholder || el.value || '').replace(/\s+/g, ' ').trim()
      const r = el.getBoundingClientRect()
      const add = (kind, extra) => { const n = name(words || kind); if (!n) return; attr += ` data-part="${n}"`; parts.push({ part: n, kind, ...(words && slug(words) !== n ? { says: words.slice(0, 60) } : {}), w: Math.round(r.width), h: Math.round(r.height), ...extra }) }
      // everything big enough to move has a number, so all of it can be reached
      if (r.width > 5 && r.height > 5 && tree.length < 260 && deep < 14) { const id = tree.length; attr += ` data-e="${id}"`; const own2 = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.data.trim()).join(' ').replace(/\s+/g, ' ').slice(0, 44); tree.push(`${' '.repeat(deep)}${id} ${Math.round(r.x - at0.x)},${Math.round(r.y - at0.y)} ${Math.round(r.width)}x${Math.round(r.height)}${own2 ? ` "${own2}"` : /^(img|svg|canvas|video)$/.test(tag) ? ` ${tag}` : ''}`) }
      // a line of like things: a grid of cards, the rows of a list
      const mates = el.parentElement && !top ? [...el.parentElement.children].filter(x => x.tagName === el.tagName && x.className === el.className) : []
      if (mates.length > 2 && r.width > 40 && r.height > 14) { const k = mates.indexOf(el); if (!k) { el.parentElement.__set = name('set') || 'set'; parts.push({ each: `[data-set="${el.parentElement.__set}"]`, count: mates.length, first: words.slice(0, 60), w: Math.round(r.width), h: Math.round(r.height) }) } attr += ` data-set="${el.parentElement.__set}" data-n="${k}"` }

      if (tag === 'img' || tag === 'canvas' || tag === 'video') {
        let src = ''
        try { if (tag === 'img') src = /^data:/.test(el.currentSrc || el.src) ? el.currentSrc || el.src : url(el.currentSrc || el.src); else if (tag === 'canvas') src = el.toDataURL(); else { const c = document.createElement('canvas'); c.width = el.videoWidth; c.height = el.videoHeight; c.getContext('2d').drawImage(el, 0, 0); src = c.toDataURL('image/jpeg', 0.92) } } catch {}
        add('picture'); return `<img${attr} src="${esc(src)}" style="${esc(style)}">`
      }
      if (field) {
        const sel = tag === 'select', v = el.type === 'password' ? '\u2022'.repeat(el.value.length) : sel ? (el.selectedOptions[0] || {}).text || '' : el.value, hint = el.placeholder, hs = hint && getComputedStyle(el, '::placeholder')
        add('field'); attr += ' data-field'
        style += tag === 'textarea' ? ';white-space:pre-wrap;overflow:hidden' : ';display:flex;align-items:center;white-space:pre;overflow:hidden'
        inner = `${!v && hint ? `<span data-hint style="color:${hs.color};opacity:${hs.opacity}">${say(hint)}</span>` : ''}${v ? `<span data-typed>${say(v)}</span>` : ''}`
      } else if (tag === 'input' && /^(checkbox|radio)$/.test(el.type)) {
        if (cs.appearance !== 'none') { const on = el.checked, a = cs.accentColor === 'auto' ? '#0b6cff' : cs.accentColor; style += `;border:${on ? 0 : 1}px solid #8a8f8c;border-radius:${el.type === 'radio' ? '50%' : '3px'};background:${on ? a : '#fff'};flex:none;align-self:center;width:${Math.min(px(cs.width), px(cs.height)) || 13}px;height:${Math.min(px(cs.width), px(cs.height)) || 13}px;display:inline-flex;align-items:center;justify-content:center`; inner = `<svg data-tick viewBox="0 0 12 12" style="width:78%;height:78%;opacity:${on ? 1 : 0}"><path d="M2.4 6.4 5 9 9.7 3.4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>` }
        attr += ' data-check'
      } else if (tag === 'input') { if (/submit|button/.test(el.type)) { add('button'); style += ';display:inline-flex;align-items:center;justify-content:center'; inner = say(el.value || 'Submit') } } else {
        if (press) { add('button'); if (tag === 'button' && !/flex|grid/.test(cs.display)) style += `;display:${cs.display === 'block' ? 'flex' : 'inline-flex'};align-items:center;justify-content:center` } else if (own) add('text')
        const kids = el.shadowRoot ? el.shadowRoot.childNodes : tag === 'slot' && el.assignedNodes().length ? el.assignedNodes() : el.childNodes
        inner = pseudo(el, '::before', cs)
        const bare = /flex|grid/.test(cs.display), keep = /pre/.test(cs.whiteSpace)
        for (const n of kids) { if (n.nodeType === 3) { if (n.data.trim() || (!bare && n.data)) inner += say(keep ? n.data : n.data.replace(/\s+/g, ' ')) } else if (n.nodeType === 1) inner += walk(n, cs, false, deep + 1) }
        inner += pseudo(el, '::after', cs)
        if (tag === 'br') return '<br>'
      }
      // what was scrolled stays scrolled
      if (el.scrollTop > 1 && !top) inner = `<div style="display:block;margin-top:${-el.scrollTop}px">${inner}</div>`
      const box = /^inline/.test(cs.display) && !top ? 'span' : 'div'
      return `<${box}${attr} style="${esc(style)}">${inner}</${box}>`
    }

    const r = root.getBoundingClientRect(), up = null
    const html = walk(root, up, true)
    plain.remove()
    // the typefaces it is set in, from every sheet that can be read, and the ones that cannot
    const faces = [], sheets = []
    // a page inside this one has its own classes, so a face is told by its kind and not by instanceof
    const read = (rules, href) => { for (const x of rules) { if (x.type === 5) faces.push({ css: x.cssText, base: href || location.href }); else if (x.cssRules) read(x.cssRules, href); else if (x.styleSheet) { try { read(x.styleSheet.cssRules, x.styleSheet.href) } catch { sheets.push(x.styleSheet.href) } } } }
    for (const s of [...document.styleSheets, ...document.adoptedStyleSheets]) { try { read(s.cssRules, s.href) } catch { if (s.href) sheets.push(s.href) } }
    let ground = null; for (let n = root; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c && !/, 0\)$|transparent/.test(c)) { ground = c; break } }
    const cs = getComputedStyle(root)
    return { html, w: Math.ceil(whole ? innerWidth : r.width), h: Math.ceil(whole ? Math.max(innerHeight, Math.min(document.documentElement.scrollHeight, innerHeight * 3)) : r.height), px: { x: r.x, y: r.y, w: r.width, h: r.height }, urls, faces, sheets, fams: [...fams], chars: [...chars], parts: parts.slice(0, 90), tree, ground, radius: cs.borderTopLeftRadius, count }
  }
  return true
}

// ── the pictures and typefaces ─────────────────────────────────────────────
const inRange = (range, chars) => !range || range.split(',').some(r => { const m = /U\+([0-9A-F?]+)(?:-([0-9A-F]+))?/i.exec(r.trim()); if (!m) return true; const a = parseInt(m[1].replace(/\?/g, '0'), 16), b = parseInt(m[2] || m[1].replace(/\?/g, 'F'), 16); return chars.some(c => c >= a && c <= b) })
const say = (css, k) => { const m = new RegExp(`(?:^|[;{\\s])${k}\\s*:\\s*([^;}]+)`, 'i').exec(css); return m ? m[1].trim() : '' }
const bare = f => f.replace(/["']/g, '').trim().toLowerCase()

/** Of all the faces a product declares, the ones this part is really set in. */
function facesFor(faces, fams, chars) {
  const want = fams.map(f => { const [family, weight, style] = f.split('|'); return { fams: family.split(',').map(bare), weight: +weight || 400, style } })
  const mine = faces.map(f => ({ ...f, family: bare(say(f.css, 'font-family')), weight: say(f.css, 'font-weight') || '400', style: say(f.css, 'font-style') || 'normal', range: say(f.css, 'unicode-range') })).filter(f => inRange(f.range, chars))
  const keep = new Set()
  for (const w of want) for (const fam of w.fams) {
    const of = mine.filter(f => f.family === fam); if (!of.length) continue
    const slanted = of.filter(f => /italic|oblique/.test(f.style) === /italic|oblique/.test(w.style)), pool = slanted.length ? slanted : of
    const off = f => { const [a, b] = f.weight.replace('normal', '400').replace('bold', '700').split(/\s+/).map(Number); return b ? (w.weight >= a && w.weight <= b ? 0 : Math.min(Math.abs(w.weight - a), Math.abs(w.weight - b))) : Math.abs(w.weight - a) }
    const best = Math.min(...pool.map(off)); pool.filter(f => off(f) === best).forEach(f => keep.add(f))
  }
  return [...keep]
}
const MIME = { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', avif: 'image/avif' }

/** Make a lifted part whole: nothing in it points anywhere outside itself. */
async function whole(raw, get, resize = (b, t) => [b, t]) {
  const data = async u => { try { const { body, type } = await get(u); const ext = (/\.(\w+)(?:[?#]|$)/.exec(u) || [])[1]; const [b, t] = resize(body, (type || '').split(';')[0] || MIME[(ext || '').toLowerCase()] || 'application/octet-stream'); return `data:${t};base64,${b.toString('base64')}` } catch { return 'data:,' } }
  let html = raw.html
  const got = await Promise.all(raw.urls.map(u => data(u)))
  html = html.replace(/fetch-lift:(\d+):/g, (m, i) => got[+i] || 'data:,')
  const faces = raw.faces.slice()
  for (const s of raw.sheets) { try { const { body } = await get(s); for (const m of body.toString('utf8').matchAll(/@font-face\s*\{[^}]*\}/g)) faces.push({ css: m[0], base: s }) } catch {} }
  const css = []
  for (const f of facesFor(faces, raw.fams, raw.chars)) {
    const src = say(f.css.replace(/url\((["']?)data:[^)]*\)/g, m => m.replace(/;/g, '\u0001')), 'src').replace(/\u0001/g, ';'), all = [...src.matchAll(/url\((["']?)([^)]*?)\1\)/g)].map(m => m[2])
    const pick = all.find(u => /woff2/.test(u)) || all[0]; if (!pick) continue
    const d = /^data:/.test(pick) ? pick : await data(new URL(pick, f.base).href)
    css.push(`@font-face{font-family:"${say(f.css, 'font-family').replace(/["']/g, '')}";font-weight:${f.weight};font-style:${f.style};${f.range ? `unicode-range:${f.range};` : ''}src:url(${d})}`)
  }
  return { html, fontCss: css.join('\n'), w: raw.w, h: raw.h, parts: raw.parts, tree: raw.tree, ground: raw.ground, radius: raw.radius }
}

module.exports = { source: `(${install.toString()})()`, install, whole, facesFor, inRange }
