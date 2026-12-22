// The set: a browser nobody sees, that performs a scene's steps and films itself.
// Main-process module.
//
// Three things follow from filming inside Fetch rather than filming the screen:
//   - nothing else on the Mac can be in the picture, so no screen permission is needed
//     and the person keeps working while it shoots
//   - localhost, a staging box and a page behind a sign-in are all just pages
//   - every click is known rather than guessed at afterwards: when it landed, on what,
//     and where that thing sat, which is what the cut frames (cut.js)
//
// What it may touch is narrow. It opens the film's own product and nowhere else, it
// keeps its own cookies apart from every browser on the Mac, and a step that would
// delete, buy, send or sign out stops and asks.

const fs = require('fs')
const path = require('path')
const { app, BrowserWindow, session, screen, nativeImage } = require('electron')
const Page = require('./page')
const Lift = require('./motion/lift')
const Roll = require('./motion/roll')
const Doc = require('./doc')
const proc = require('../../processor')

const PARTITION = 'persist:fetch-set'
const WORLD = 7311
const PATIENCE = 9000            // how long a step waits for its thing to turn up
const IDLE_MS = 4 * 60 * 1000

// The page's own size in CSS pixels for each shape of film, and how much sharper than
// that it is filmed. A tall film is shot on a phone-sized page, so it is the product's
// real small layout rather than a desktop page with its sides cut off. Every side comes
// out a multiple of 16: the Mac's own encoder turns other sizes away, and the software
// one that takes them falls seconds behind the page.
const VIEWS = {
  '16:9': { w: 1280, h: 720, sharp: 2 },
  '1:1': { w: 896, h: 864, sharp: 2 },
  '9:16': { w: 432, h: 768, sharp: 3, phone: true },
}
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'

const wait = ms => new Promise(r => setTimeout(r, Math.max(0, ms)))
const RISKY = /\b(delete|remove|erase|destroy|pay|buy|purchase|place order|order now|check ?out|subscribe|unsubscribe|transfer|withdraw|send|publish|post|tweet|deploy|merge|invite|cancel (?:plan|subscription|account)|close account|log ?out|sign ?out)\b/i
// A name the person has said yes to, in this film, is not asked about again
const plain = t => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const cleared = (s, step, name) => step.allowed || (s.yes || []).some(y => plain(y) === plain(step.on) || plain(y) === plain(name))
const risky = step => step.do === 'click' && RISKY.test(step.on || '')

let stage = null            // { win, film, view, k, at, idle, allowed }
let recorder = null
let lock = Promise.resolve()
let stopping = false
let starting = false          // the recorder is asking for the page right now
const alone = fn => { const p = lock.then(fn, fn); lock = p.catch(() => {}); return p }

/** The address a film shoots, made whole, or a sentence saying why it cannot be. */
function address(url, base) {
  let t = String(url || '').trim()
  if (!t) return null
  if (/^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0|[\w-]+\.local)(:\d+)?(\/|$)/i.test(t)) t = 'http://' + t
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(t) && !base) t = 'https://' + t
  let u
  try { u = base ? new URL(t, base) : new URL(t) } catch { throw new Error(`"${url}" is not an address`) }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Fetch only opens web addresses here')
  if (u.username || u.password) throw new Error('Leave the user name and password out of the address. Sign in on the set instead.')
  return u.href
}
// The same site, whatever its www or its subdomain, and exactly the same port on this Mac
function sameSite(a, b) {
  try {
    const x = new URL(a), y = new URL(b), local = h => /^(localhost|127\.|\[|0\.0\.0\.0)/.test(h) || /^[\d.]+$/.test(h)
    if (local(x.hostname) || local(y.hostname)) return x.host === y.host
    // Whole host or one is a subdomain of the other. Never "same last two labels": two
    // people's sites on one host (a.vercel.app, b.vercel.app) are not one product.
    const bare = h => h.replace(/^www\./, ''), p = bare(x.hostname), q = bare(y.hostname)
    return p === q || p.endsWith('.' + q) || q.endsWith('.' + p)
  } catch { return false }
}

async function closeStage() {
  const s = stage; stage = null
  if (s) { clearTimeout(s.idle); try { s.win.destroy() } catch {} }
  const r = recorder; recorder = null
  if (r) try { r.destroy() } catch {}
}
function restless() {
  if (!stage) return
  clearTimeout(stage.idle)
  stage.idle = setTimeout(() => { if (stage && !stage.win.isVisible()) closeStage() }, IDLE_MS)
  if (stage.idle.unref) stage.idle.unref()
}

// A page laid out at a size of its own: a side panel at the width it lives at, filmed as
// sharp as the encoder takes. Sides are kept to sixteens for the encoder's sake.
const sized = new Map()
function viewOf(film, size) {
  const own = VIEWS[film.aspect] || VIEWS['16:9']
  if (!Array.isArray(size) || !(size[0] > 0) || !(size[1] > 0)) return own
  const w = 16 * Math.round(Math.max(320, Math.min(1920, size[0])) / 16), h = 16 * Math.round(Math.max(320, Math.min(1280, size[1])) / 16), k = `${w}x${h}`
  if (!sized.has(k)) sized.set(k, { w, h, sharp: [3, 2, 1].find(n => w * n <= 4096 && h * n <= 2304), ...(w < 500 ? { phone: true } : {}) })
  return sized.get(k)
}
async function open(film, size) {
  const view = viewOf(film, size)
  if (stage && stage.film === film.id && stage.view === view && !stage.win.isDestroyed()) { restless(); stage.yes = (film.brief && film.brief.yes) || []; return stage }
  if (stage) { const s = stage; stage = null; clearTimeout(s.idle); try { s.win.destroy() } catch {} }
  // zoom, so the page is laid out at its own size and drawn at the sharpness asked for
  // whatever display this Mac has
  const k = view.sharp / (screen.getPrimaryDisplay().scaleFactor || 2)
  const ses = session.fromPartition(PARTITION)
  // A page on the set gets no camera, no microphone and no notifications. Filming the page
  // is asked for through the same door, so it opens for that one request and shuts again.
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media' && starting))
  if (!ses.__fetchQuiet) { ses.__fetchQuiet = true; ses.on('will-download', e => e.preventDefault()) }
  const win = new BrowserWindow({
    show: false, width: Math.round(view.w * k), height: Math.round(view.h * k), useContentSize: true, enableLargerThanScreen: true,
    title: 'Fetch set', backgroundColor: '#ffffff', paintWhenInitiallyHidden: true, resizable: false, fullscreenable: false,
    webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, zoomFactor: k, spellcheck: false },
  })
  win.webContents.setAudioMuted(true)
  const s = stage = { win, wc: win.webContents, film: film.id, yes: (film.brief && film.brief.yes) || [], view, k, at: { x: view.w * 0.62, y: view.h * 0.66 }, done: null, home: null, free: false, strayed: null }
  // a person closing the sign-in window is done with it, not asking for the set to go
  win.on('close', e => { if (stage === s && win.isVisible()) { e.preventDefault(); win.hide(); s.free = false } })
  win.on('closed', () => { if (stage === s) stage = null })
  if (view.phone) s.wc.setUserAgent(PHONE_UA)
  s.wc.setWindowOpenHandler(({ url }) => { if (s.free || (s.home && sameSite(url, s.home))) s.wc.loadURL(url).catch(() => {}); else s.strayed = url; return { action: 'deny' } })
  s.wc.on('will-navigate', (e, url) => { if (!s.free && s.home && !sameSite(url, s.home)) { e.preventDefault(); s.strayed = url } })
  s.wc.on('will-prevent-unload', e => e.preventDefault())
  s.wc.on('did-navigate', () => { s.wc.setZoomFactor(k) })
  const dress = () => { s.wc.insertCSS(Page.QUIET, { cssOrigin: 'user' }).catch(() => {}); s.wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: Page.source }]).catch(() => {}) }
  s.wc.on('dom-ready', dress)
  // the debugger answers nothing until there is a document behind it
  await s.wc.loadURL('about:blank')
  s.wc.debugger.attach('1.3')
  s.wc.debugger.on('message', (e, method) => { if (method === 'Page.javascriptDialogOpening') s.wc.debugger.sendCommand('Page.handleJavaScriptDialog', { accept: false }).catch(() => {}) })
  await s.wc.debugger.sendCommand('Page.enable')
  // the page believes it is in front, so carets blink and focus rings draw, and no
  // window ever takes the keyboard from the person
  await s.wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true })
  if (view.phone) await s.wc.debugger.sendCommand('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }).catch(() => {})
  restless()
  return s
}

const page = (s, expr) => s.wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: `${Page.source}; window.__fetchSet.${expr}` }])
const q = v => JSON.stringify(v == null ? null : v)

async function idleNow(s, max = 12000) {
  const t0 = Date.now()
  await wait(60)
  while (s.wc.isLoadingMainFrame() && Date.now() - t0 < max) await wait(60)
  await page(s, 'settled()').catch(() => {})
  await wait(160)
}

async function go(s, url) {
  s.strayed = null
  try { await s.wc.loadURL(url) } catch (e) {
    // a redirect that takes over from the load it interrupts is not a failure
    if (!/ERR_ABORTED/.test(e.message)) {
      const local = /localhost|127\.0\.0\.1/.test(url)
      throw new Error(/REFUSED/.test(e.message) && local ? `Nothing is running at ${url}. Start it, then shoot again.` : `${url} did not open (${(/ERR_[A-Z_]+/.exec(e.message) || ['no answer'])[0]}).`)
    }
  }
  await idleNow(s)
}

// ── hands ──────────────────────────────────────────────────────────────────
// in the page's own pixels: the debugger does the zoom itself
const mouse = (s, type, x, y, extra = {}) => s.wc.debugger.sendCommand('Input.dispatchMouseEvent', { type, x, y, ...extra })
const ease = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)

// The real pointer moves along the way, so hover states light up as they would under a
// hand. The one that is drawn is Fetch's own, laid over the finished frame (cut.js).
async function glide(s, to, quick) {
  const from = { ...s.at }, dist = Math.hypot(to.x - from.x, to.y - from.y)
  if (!quick && dist > 2) {
    const ms = Math.min(820, 300 + dist * 0.55), t0 = Date.now()
    for (let k = 0; k < 1;) {
      k = Math.min(1, (Date.now() - t0) / ms)
      const p = { x: from.x + (to.x - from.x) * ease(k), y: from.y + (to.y - from.y) * ease(k) }
      await mouse(s, 'mouseMoved', p.x, p.y); if (s.trace) s.trace(p)
      await wait(12)
    }
  }
  await mouse(s, 'mouseMoved', to.x, to.y)
  s.at = { ...to }
}
const KEYS = { enter: ['Enter', 13, '\r'], return: ['Enter', 13, '\r'], tab: ['Tab', 9], escape: ['Escape', 27], esc: ['Escape', 27], space: [' ', 32, ' '], backspace: ['Backspace', 8],
  up: ['ArrowUp', 38], down: ['ArrowDown', 40], left: ['ArrowLeft', 37], right: ['ArrowRight', 39] }
async function key(s, name) {
  const parts = String(name).toLowerCase().split('+').map(x => x.trim()), last = parts.pop()
  const mod = parts.reduce((n, m) => n | ({ alt: 1, option: 1, ctrl: 2, control: 2, cmd: 4, meta: 4, command: 4, shift: 8 }[m] || 0), 0)
  const [k, code, text] = KEYS[last] || [last, last.toUpperCase().charCodeAt(0), mod & 6 ? undefined : last]
  const ev = { key: k, windowsVirtualKeyCode: code, modifiers: mod, ...(text ? { text } : {}) }
  await s.wc.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', ...ev })
  await s.wc.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', ...ev, text: undefined })
}

// ── a scene's steps ────────────────────────────────────────────────────────
async function until(s, fn, ms = PATIENCE) {
  const t0 = Date.now()
  for (;;) {
    if (stopping) throw Object.assign(new Error('stopped'), { stopped: true })
    let r = null
    try { r = await fn() } catch {}              // the page may be between documents
    if (r) return r
    if (Date.now() - t0 > ms) return null
    await wait(110)
  }
}
async function nearby(s) {
  try { const o = await page(s, 'outline()'); return { page: o.title, url: o.url, can_press: o.actions.slice(0, 24).map(a => a.name), can_fill: o.fields.map(f => f.name).slice(0, 12) } } catch { return null }
}

// quick runs a step for its effect alone: getting the page to where a retake begins
async function act(s, step, log, { quick = false, home }) {
  const now = log.clock, ev = { do: step.do, t0: now() }
  const note = o => Object.assign(ev, o)
  const strayed = () => { if (s.strayed) { const u = s.strayed; s.strayed = null; throw new Error(`That leads away from the product, to ${new URL(u).host}. Fetch stayed where it was.`) } }
  switch (step.do) {
    case 'open': {
      const url = address(step.url || home, home)
      if (!sameSite(url, home)) throw new Error(`${new URL(url).host} is not this film's product. Fetch only opens ${new URL(home).host} here.`)
      await go(s, url); note({ dead: [ev.t0, now()] })
      break
    }
    case 'click': case 'hover': {
      if (risky(step) && !cleared(s, step)) throw Object.assign(new Error(`"${step.on}" could change something real, so it needs your yes.`), { ask: true, on: step.on })
      const t = now()
      const hit = await until(s, () => page(s, `bring(${q(step.on)}, "act", ${quick})`))
      if (!hit) throw new Error(`Nothing called "${step.on}" is on the page.`)
      // measured again once any scroll has come to rest
      const at = await page(s, `find(${q(step.on)}, "act")`) || hit
      if (at.view === false) throw new Error(`"${step.on}" is on the page but cannot be brought into view.`)
      if (now() - t > 1.6) note({ dead: [t, now() - 0.3] })
      const p = { x: at.px.x + Math.min(at.px.w / 2, at.px.w - 6), y: at.px.y + at.px.h / 2 }
      await glide(s, p, quick)
      log.point(p, false)
      note({ box: at.box, name: at.name })
      if (!quick) await wait(140)
      if (step.do === 'click') {
        // A name can be changed under a script: what is under the pointer now is judged too
        // Putting the caret in a field changes nothing, whatever its hint talks about.
        if (!at.writes && RISKY.test(at.name || '') && !cleared(s, step, at.name)) throw Object.assign(new Error(`"${at.name}" could change something real, so it needs your yes.`), { ask: true, on: at.name })
        s.strayed = null
        note({ click: now() }); log.point(p, true, at.px)
        await mouse(s, 'mousePressed', p.x, p.y, { button: 'left', clickCount: 1 }); await wait(quick ? 10 : 70)
        await mouse(s, 'mouseReleased', p.x, p.y, { button: 'left', clickCount: 1 })
        await wait(130)
        if (s.wc.isLoadingMainFrame()) { const a = now(); await idleNow(s); note({ dead: [a + 0.15, now()] }) }
        strayed()
      }
      if (!quick) await wait(420)
      break
    }
    case 'type': {
      if (step.into) {
        const hit = await until(s, () => page(s, `bring(${q(step.into)}, "field", ${quick})`))
        if (!hit) throw new Error(`There is no field called "${step.into}" to type into.`)
        const at = await page(s, `find(${q(step.into)}, "field")`) || hit
        const p = { x: at.px.x + Math.min(at.px.w * 0.3, 90), y: at.px.y + Math.min(at.px.h / 2, 24) }
        await glide(s, p, quick); log.point(p, true, at.px); note({ box: at.box, name: at.name })
        await mouse(s, 'mousePressed', p.x, p.y, { button: 'left', clickCount: 1 }); await wait(30)
        await mouse(s, 'mouseReleased', p.x, p.y, { button: 'left', clickCount: 1 })
        await wait(quick ? 20 : 220)
        await page(s, 'clear()')
      }
      if (quick) await s.wc.debugger.sendCommand('Input.insertText', { text: step.text })
      else {
        // a person's cadence, quicker for a long line so nobody watches a paragraph go in
        const chars = [...step.text], each = Math.max(14, Math.min(68, 2400 / chars.length))
        for (let i = 0; i < chars.length; i++) {
          if (stopping) break
          const c = chars[i]
          if (c === '\n') await key(s, 'enter')
          else await s.wc.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', key: c, text: c }).then(() => s.wc.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', key: c }))
          await wait(each * (0.7 + ((i * 7919) % 10) / 16) + (c === ' ' ? each * 0.4 : 0))
        }
      }
      // Typing lands nowhere when nothing took the focus, and says nothing about it
      if (step.into && !(await page(s, `holds(${q(step.text)})`).catch(() => true))) throw new Error(`"${step.into}" did not take the words.`)
      if (!quick) await wait(320)
      break
    }
    case 'press': {
      s.strayed = null
      await key(s, step.key); await wait(130)
      if (s.wc.isLoadingMainFrame()) { const a = now(); await idleNow(s); note({ dead: [a + 0.15, now()] }) }
      strayed()
      if (!quick) await wait(380)
      break
    }
    case 'scroll': {
      if (step.to) {
        const hit = await until(s, () => page(s, `bring(${q(step.to)}, "text", ${quick})`))
        if (!hit) throw new Error(`"${step.to}" is not on the page to scroll to.`)
        note({ box: hit.box })
      } else await page(s, `by(${+step.by || 600}, ${quick})`)
      if (!quick) await wait(350)
      break
    }
    case 'see': {
      const t = now()
      const hit = await until(s, () => page(s, `find(${q(step.text)}, "text")`), PATIENCE + 3000)
      if (!hit) throw new Error(`"${step.text}" never appeared.`)
      const at = hit.view ? hit : await page(s, `bring(${q(step.text)}, "text", ${quick})`)
      if (now() - t > 0.9) note({ dead: [t + 0.25, now() - 0.25] })
      note({ box: at.box, seen: step.text })
      if (!quick) await wait(260)
      break
    }
    case 'wait': if (!quick) await wait(step.seconds * 1000); break
  }
  ev.t1 = now()
  log.events.push(ev)
}

// ── filming ────────────────────────────────────────────────────────────────
async function rolling(s, file, W, H) {
  if (!recorder || recorder.isDestroyed()) {
    recorder = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false } })
    await recorder.loadFile(path.join(__dirname, 'recorder.html'))
  }
  const source = s.wc.getMediaSourceId(recorder.webContents)
  const bits = Math.min(60e6, Math.round(W * H * 9))
  starting = true
  let r
  try { r = await recorder.webContents.executeJavaScript(`begin(${JSON.stringify({ source, width: W, height: H, file, bits })})`, true) } finally { starting = false }
  return { at: r.at, stop: () => recorder.webContents.executeJavaScript('end()', true) }
}

/** What was filmed, in a container every other part of Fetch reads. */
async function finish(raw, out) {
  try { await proc.run(proc.FFMPEG, ['-y', '-i', raw, '-map', '0:v:0', '-c', 'copy', '-movflags', '+faststart', out]) } finally { try { fs.unlinkSync(raw) } catch {} }
  const meta = await proc.probeMeta(out)
  if (!meta.width || !(meta.duration > 0.3)) throw new Error('Nothing was filmed. Try the scene again.')
  return meta
}

async function still(s, file) {
  const img = await s.wc.capturePage(undefined, { stayHidden: true, stayAwake: true })
  fs.writeFileSync(file, img.resize({ width: Math.min(1280, img.getSize().width), quality: 'best' }).toJPEG(84))
  return file
}

// Which scenes have to have happened for this one to begin where it should: back to the
// last one that opened a page. A scene that opens one itself needs nothing before it.
function runUp(film, i) {
  const mine = film.scenes[i]
  if (mine.steps[0] && mine.steps[0].do === 'open') return []
  const before = []
  for (let j = i - 1; j >= 0; j--) {
    const s = film.scenes[j]
    if (s.kind !== 'screen' || s.by !== 'fetch') continue
    before.unshift(s)
    if (s.steps[0] && s.steps[0].do === 'open') break
  }
  return before
}

/**
 * Shoot one scene. Resolves with a take whether or not it worked: a failed scene is a
 * fact about the script (which step, why, what was on the page instead), not an error.
 */
async function shoot(film, id, o = {}) {
  let take = await roll1(film, id, o)
  // A Mac with everything it has going elsewhere can lose the end of a take, and the
  // scene would then be framed on a page the footage never reached. Once more, then say so.
  if (take.short) take = await roll1(film, id, o)
  return take
}
function roll1(film, id, { dir, seconds = 0, onStep = () => {} } = {}) {
  return alone(async () => {
    stopping = false
    const i = film.scenes.findIndex(x => x.id === id), scene = film.scenes[i]
    if (!scene) throw new Error(`There is no scene ${id}.`)
    const home = address(film.product.url)
    if (!home) throw new Error('Say where the product lives first: an address, or localhost and its port.')
    const s = await open(film)
    s.home = home; s.free = false
    if (s.win.isVisible()) s.win.hide()
    const stem = `${id}-${Date.now().toString(36)}`, takes = path.join(dir, 'takes')
    fs.mkdirSync(takes, { recursive: true })
    const file = path.join(takes, `${stem}.mp4`), raw = path.join(takes, `.${stem}.mkv`), pic = path.join(takes, `${stem}.jpg`)
    const key = Doc.shootKey(scene, film), view = s.view
    const fail = async (e, step, where) => {
      if (e.stopped) throw e
      await still(s, pic).catch(() => {})
      s.done = null
      return { file: null, failed: { step, why: e.message, ...(e.ask ? { ask: true, on: e.on } : {}), ...(where ? { where } : {}) }, near: await nearby(s), still: fs.existsSync(pic) ? pic : null, at: Date.now(), key, aspect: film.aspect }
    }

    // to the mark: the page this scene begins on
    const prior = film.scenes.slice(0, i).filter(x => x.kind === 'screen' && x.by === 'fetch').pop()
    const quiet = { clock: () => 0, events: [], point() {} }
    let steps = scene.steps.slice(), first = 0
    if (steps[0] && steps[0].do === 'open') {
      try { await act(s, steps[0], quiet, { quick: true, home }) } catch (e) { return fail(e, 0) }
      s.at = { x: view.w * 0.62, y: view.h * 0.7 }
      steps = steps.slice(1); first = 1
    } else if (!(s.done && prior && s.done === `${prior.id}:${Doc.shootKey(prior, film)}`)) {
      const up = runUp(film, i)
      try {
        if (!up.length || !(up[0].steps[0] && up[0].steps[0].do === 'open')) await act(s, { do: 'open' }, quiet, { quick: true, home })
        for (const u of up) for (const st of u.steps) { try { await act(s, st, quiet, { quick: true, home }) } catch (e) { e.message = `Getting there, in ${u.id}: ${e.message}`; throw e } }
      } catch (e) { return fail(e, -1, 'before') }
    }
    await mouse(s, 'mouseMoved', s.at.x, s.at.y)

    const W = 2 * Math.round(view.w * view.sharp / 2), H = 2 * Math.round(view.h * view.sharp / 2)
    const roll = await rolling(s, raw, W, H)
    const clock = () => Math.max(0, (Date.now() - roll.at) / 1000)
    const points = [], log = { clock, events: [], point: (p, click) => points.push({ t: +clock().toFixed(3), x: +(p.x / view.w).toFixed(4), y: +(p.y / view.h).toFixed(4), ...(click ? { click: true } : {}) }) }
    log.point(s.at, false)
    let bad = null, ran = 0
    try {
      // room before the first move, more of it when the line is much longer than the work
      const work = steps.reduce((n, x) => n + ({ click: 1.5, type: 2.4, scroll: 1.3, see: 0.5, press: 0.6, hover: 1, open: 1, wait: x.seconds || 0 }[x.do] || 0), 0)
      await wait(1000 * Math.min(1.6, 0.45 + Math.max(0, seconds - work - scene.hold) * 0.22))
      for (let n = 0; n < steps.length; n++) {
        onStep({ scene: id, step: n + first, say: Doc.sayStep(steps[n]) })
        try { await act(s, steps[n], log, { home }) } catch (e) { bad = [e, n + first]; break }
      }
      if (!bad) {
        const slack = seconds - clock()
        await wait(1000 * Math.max(scene.hold || 0.8, slack))
      }
    } finally { ran = clock(); await roll.stop().catch(() => {}) }
    if (bad) { try { fs.unlinkSync(raw) } catch {} ; return fail(bad[0], bad[1]) }

    // The thing the scene is about, where it ended up. Named by the script, or else the
    // last thing it touched or checked for.
    let focus = null
    if (scene.focus) { const hit = await page(s, `thing(${q(scene.focus)})`).catch(() => null); if (hit && hit.view) focus = { box: hit.box, name: scene.focus, card: hit.card, ...(hit.row ? { row: hit.row } : {}) } }
    const lastBox = log.events.filter(e => e.box).pop()
    if (!focus && lastBox) focus = { box: lastBox.box, name: lastBox.name || lastBox.seen || '' }
    await still(s, pic).catch(() => {})
    const meta = await finish(raw, file)
    fs.writeFileSync(proc.sidecarOut(file, '.pointer.json'), JSON.stringify({ v: 1, points }))
    s.done = `${id}:${key}`
    restless()
    return { file, seconds: +meta.duration.toFixed(2), width: meta.width, height: meta.height, at: Date.now(), key, aspect: film.aspect, still: fs.existsSync(pic) ? pic : null,
      events: log.events.map(e => ({ ...e, t0: +e.t0.toFixed(2), t1: +e.t1.toFixed(2) })), focus, ...(ran - meta.duration > 0.45 ? { short: +(ran - meta.duration).toFixed(2) } : {}), missed: scene.focus && (!focus || focus.name !== scene.focus) ? scene.focus : null, view: { w: view.w, h: view.h } }
  })
}

/** Look at the product without filming: what an agent reads before it writes a scene. */
function scout(film, url, { file } = {}) {
  return alone(async () => {
    stopping = false
    const home = address(film.product.url || url)
    if (!home) throw new Error('There is no address to look at yet.')
    const s = await open(film)
    s.home = home; s.free = false; s.done = null
    const to = url ? address(url, home) : home
    if (!sameSite(to, home)) throw new Error(`${new URL(to).host} is not this film's product. Fetch only opens ${new URL(home).host} here.`)
    await go(s, to)
    const [outline, style] = [await page(s, 'outline()'), await page(s, 'style()')]
    if (file) await still(s, file)
    restless()
    return { ...outline, style, picture: file || null }
  })
}

/** Try steps without filming, to find out whether they work and what the page says after. */
function rehearse(film, steps, { file, from = null } = {}) {
  return alone(async () => {
    stopping = false
    const home = address(film.product.url), s = await open(film)
    s.home = home; s.free = false; s.done = null
    const quiet = { clock: () => 0, events: [], point() {} }
    const list = from ? runUp({ scenes: [...film.scenes.slice(0, film.scenes.findIndex(x => x.id === from)), { steps }] }, film.scenes.findIndex(x => x.id === from)).flatMap(x => x.steps).concat(steps) : steps
    if (!list[0] || list[0].do !== 'open') list.unshift({ do: 'open' })
    const done = []
    for (const st of list) {
      try { await act(s, st, quiet, { quick: true, home }); done.push({ step: Doc.sayStep(st), ok: true }) } catch (e) {
        if (e.stopped) throw e
        done.push({ step: Doc.sayStep(st), ok: false, why: e.message }); break
      }
    }
    await wait(300)
    if (file) await still(s, file).catch(() => {})
    const o = await page(s, 'outline()').catch(() => ({}))
    restless()
    return { ok: done.every(d => d.ok), steps: done, ...o, picture: file || null }
  })
}

/**
 * Lift parts of the product as it stands once some steps have run. Each comes back whole:
 * its own elements, styles, pictures and typefaces, and what can be moved inside it.
 */
function lift(film, wants, { steps = [], dir, view } = {}) {
  return alone(async () => {
    stopping = false
    const home = address(film.product.url), s = await open(film, view)
    s.home = home; s.free = false; s.done = null
    const quiet = { clock: () => 0, events: [], point() {} }, list = steps.slice()
    if (!list[0] || list[0].do !== 'open') list.unshift({ do: 'open' })
    for (const st of list) await act(s, st, quiet, { quick: true, home })
    await wait(500)
    await page(s, 'settled()').catch(() => {})
    const get = async u => { if (/^blob:/.test(u)) { const d = await s.wc.executeJavaScript(`fetch(${q(u)}).then(r => r.blob()).then(b => new Promise(k => { const f = new FileReader(); f.onload = () => k(f.result); f.readAsDataURL(b) }))`); const m = /^data:([^;,]*)[^,]*,(.*)$/s.exec(d); return { body: Buffer.from(m[2], 'base64'), type: m[1] } }
      const r = await s.wc.session.fetch(u); if (!r.ok) throw new Error(String(r.status)); return { body: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') } }
    // a photograph far bigger than a film's frame only slows every frame of it down
    const small = (b, t) => { if (b.length < 900000 || !/png|jpe?g/.test(t)) return [b, t]; const i = nativeImage.createFromBuffer(b); return i.isEmpty() || i.getSize().width < 2200 ? [b, t] : [i.resize({ width: 2200, quality: 'best' }).toJPEG(90), 'image/jpeg'] }
    const out = []
    for (const w of wants) {
      const raw = await s.wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: `${Page.source}; ${Lift.source}; window.__fetchSet.lift(${q(w.what)})` }])
      if (!raw) { out.push({ name: w.name, missing: w.what }); continue }
      const it = { ...(await Lift.whole(raw, get, small)), name: w.name, what: w.what, at: Date.now() }
      if (dir) {
        fs.mkdirSync(dir, { recursive: true }); it.pic = path.join(dir, `${w.name}.jpg`)
        const p = raw.px, v = s.view, i = await s.wc.capturePage(undefined, { stayHidden: true, stayAwake: true }), z = i.getSize().width / v.w
        const x = Math.max(0, p.x), y = Math.max(0, p.y), r = { x: Math.round(x * z), y: Math.round(y * z), width: Math.round(Math.min(v.w - x, p.w) * z), height: Math.round(Math.min(v.h - y, p.h) * z) }
        if (r.width > 4 && r.height > 4) fs.writeFileSync(it.pic, i.crop(r).toJPEG(88)); else it.pic = null
        fs.writeFileSync(path.join(dir, `${w.name}.json`), JSON.stringify(it))
      }
      out.push(it)
    }
    restless()
    return out
  })
}

/**
 * A part of the product filmed while it works: the steps that lead to it done quickly and
 * unseen, then the ones worth watching done at a person's pace with the camera running.
 * What comes back is a part like any other, with moving pictures in it (motion/roll.js).
 */
function reel(film, want, { dir, onStep = () => {} } = {}) {
  return alone(async () => {
    stopping = false
    const home = address(film.product.url), s = await open(film, want.view)
    s.home = home; s.free = false; s.done = null
    if (s.win.isVisible()) s.win.hide()
    const quiet = { clock: () => 0, events: [], point() {} }, list = (want.steps || []).slice()
    if (!list[0] || list[0].do !== 'open') list.unshift({ do: 'open' })
    for (const st of list) await act(s, st, quiet, { quick: true, home })
    await wait(500); await page(s, 'settled()').catch(() => {})
    const spot = await page(s, `spot(${q(want.what)})`)
    if (!spot) return { name: want.name, missing: want.what }
    const v = s.view, z = v.sharp, x = Math.max(0, Math.floor(spot.x)), y = Math.max(0, Math.floor(spot.y))
    const w = 2 * Math.floor((Math.min(v.w, spot.x + spot.w) - x) / 2), h = 2 * Math.floor((Math.min(v.h, spot.y + spot.h) - y) / 2), box = { x, y, w, h }
    if (w < 24 || h < 16) throw new Error(`"${want.what}" is too small, or out of view, to film.`)
    s.at = { x: Math.min(v.w - 8, x + w * 0.7), y: Math.min(v.h - 8, y + h * 0.85) }
    await mouse(s, 'mouseMoved', s.at.x, s.at.y)
    const before = await page(s, `says(${q(box)})`).catch(() => []), heard = new Set(before.map(t => t.t)), raw = path.join(dir, `.${want.name}-${Date.now().toString(36)}.mkv`), file = raw.replace(/\.mkv$/, '.mp4')
    fs.mkdirSync(dir, { recursive: true })
    const roll = await rolling(s, raw, 2 * Math.round(v.w * z / 2), 2 * Math.round(v.h * z / 2)), clock = () => Math.max(0, (Date.now() - roll.at) / 1000)
    // what was pressed is kept with where, so a film can show which control it was
    const points = [], log = { clock, events: [], point: (p, click, on) => points.push({ t: +clock().toFixed(3), x: +(p.x - x).toFixed(1), y: +(p.y - y).toFixed(1), ...(click ? { click: true } : {}), ...(click && on ? { on: [on.x - x, on.y - y, on.w, on.h].map(n => +n.toFixed(1)) } : {}) }) }
    log.point(s.at, false); s.trace = p => log.point(p, false)
    let ran = 0, listening = true
    // everything it says on the way is evidence for what the film may claim
    const ear = (async () => { while (listening) { for (const t of await page(s, `says(${q(box)})`).catch(() => [])) heard.add(t.t); await wait(900) } })()
    try {
      await wait(500)
      for (let n = 0; n < want.run.length; n++) { onStep(Doc.sayStep(want.run[n])); await act(s, want.run[n], log, { home }) }
      await wait(1000 * Math.max(0.6, Math.min(12, want.hold || 1.2)))
    } catch (e) { listening = false; s.trace = null; await roll.stop().catch(() => {}); try { fs.unlinkSync(raw) } catch {} ; if (!e.stopped) e.near = await nearby(s); throw e }
    const after = await page(s, `says(${q(box)})`).catch(() => [])
    listening = false; s.trace = null; await ear; ran = clock(); await roll.stop().catch(() => {})
    await finish(raw, file); restless()
    try { return await Roll.keep({ file, dir, name: want.name, box, view: v, sharp: z, points, events: log.events, before, after, heard: [...heard], ran, radius: want.what && want.what !== 'page' ? spot.radius : 0, ground: spot.ground, what: want.what }) } finally { try { fs.unlinkSync(file) } catch {} }
  })
}

/** The set, in the open: the person signs in to their product, and the set stays signed in. */
function signIn(film) {
  return alone(async () => {
    const home = address(film.product.url)
    if (!home) throw new Error('Say where the product lives first.')
    const s = await open(film)
    s.home = home; s.free = true; s.done = null
    s.win.setTitle(`${new URL(home).host}: sign in here, then close this window`)
    s.win.on('page-title-updated', e => { if (s.win.isVisible()) e.preventDefault() })
    if (!s.wc.getURL() || !sameSite(s.wc.getURL(), home)) await go(s, home)
    s.win.center(); s.win.show()
    return true
  })
}
const forgetSignIns = () => session.fromPartition(PARTITION).clearStorageData()

// A small look at the page as it stands, for the studio. One at a time, and nothing at all
// while the set is shut.
let looking = false
async function peek() {
  if (!stage || looking || stage.win.isDestroyed()) return null
  looking = true
  try { const i = await stage.wc.capturePage(undefined, { stayHidden: true, stayAwake: true }); return i.isEmpty() ? null : 'data:image/jpeg;base64,' + i.resize({ width: 960, quality: 'good' }).toJPEG(70).toString('base64') } finally { looking = false }
}

const stop = () => { stopping = true }

module.exports = { address, sameSite, risky: s => risky(s) && !s.allowed, shoot, reel, scout, rehearse, lift, signIn, forgetSignIns, stop, peek, closeStage, rolling, finish, alone, VIEWS, runUp }
