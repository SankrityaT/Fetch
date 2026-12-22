// Drawing a motion film: a hidden page asked for one moment at a time, each picture checked
// for the number it carries, a fast frame drawn several times over its open shutter.
// Main-process module.

const fs = require('fs')
const path = require('path')
const { pathToFileURL } = require('url')
const { Worker } = require('worker_threads')
const { BrowserWindow, screen, session, nativeImage } = require('electron')
const proc = require('../../../processor')
const Served = require('./served')

const FPS = 60, FOOT = 8, SHUTTER = 0.55, MOST = 28
const FRAME = { '16:9': [1920, 1080], '1:1': [1080, 1080], '9:16': [1080, 1920] }
const HOME = pathToFileURL(path.join(__dirname, '../../..') + '/').href
let lock = Promise.resolve()
const alone = fn => { const p = lock.then(fn, fn); lock = p.catch(() => {}); return p }
let stopping = false

// What draws a film is written by an agent, so it is given a page with nothing in it to
// reach: no Node, no network, no files but the stage's own and the app's typefaces.
function room() {
  const ses = session.fromPartition('fetch-stage')
  if (!ses.__fetchShut) {
    ses.__fetchShut = true
    Served.open(ses.protocol)
    ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !(/^(data|blob):/.test(d.url) || d.url.startsWith(`${Served.SCHEME}://stage/reel/`) || d.url.startsWith(HOME + 'ui/film/motion/') || d.url.startsWith(HOME + 'assets/')) }))
    ses.setPermissionRequestHandler((wc, p, cb) => cb(false))
  }
  return ses
}
const within = (p, ms, say) => { let t; return Promise.race([p, new Promise((r, no) => { t = setTimeout(() => no(new Error(say)), ms) })]).finally(() => clearTimeout(t)) }

async function open(film) {
  const { w: W, h: H } = film, k = 1 / (screen.getPrimaryDisplay().scaleFactor || 2)
  const win = new BrowserWindow({ show: false, width: Math.round(W * k), height: Math.round((H + FOOT) * k), useContentSize: true, enableLargerThanScreen: true, frame: false,
    paintWhenInitiallyHidden: true, webPreferences: { session: room(), offscreen: true, sandbox: true, contextIsolation: false, nodeIntegration: false, backgroundThrottling: false, zoomFactor: k, spellcheck: false } })
  const wc = win.webContents
  wc.setAudioMuted(true)
  wc.setWindowOpenHandler(() => ({ action: 'deny' })); wc.on('will-navigate', e => e.preventDefault())
  let seen = 0, wake = null, last = null
  wc.on('paint', (e, r, i) => { last = i; seen++; if (wake) wake() })
  const js = (c, ms = 20000) => within(wc.executeJavaScript(c), ms, 'A shot took too long to work out. Something in its js never ends.')
  const st = { win, js, W, H, no: 0 }
  try {
    await wc.loadFile(path.join(__dirname, 'stage.html'))
    wc.setZoomFactor(k); wc.setFrameRate(120)
    st.plan = await js(`stage.load(${JSON.stringify(film).replace(/</g, '\\u003c')})`, 30000)
  } catch (e) { win.destroy(); throw e }
  // the picture of one moment, and no other
  st.at = async t => {
    const n = st.no = (st.no % 65000) + 1
    await js(`stage.seek(${t},${n})`)
    const t0 = Date.now()
    for (;;) {
      if (last) {
        const px = last.toBitmap(), z = last.getSize()
        if (z.width === W && z.height === H + FOOT) { const o = (W * (H + 4) + 60) * 4; if ((px[o + 2] | px[o + 1] << 8) === n) return px }
        last = null
      }
      if (Date.now() - t0 > 15000) throw new Error('The stage stopped drawing.')
      await new Promise(r => { const x = setTimeout(() => { wc.invalidate(); r() }, 250); wake = () => { clearTimeout(x); wake = null; r() } })
    }
  }
  st.close = () => { try { win.destroy() } catch {} }
  return st
}
const cut = (px, W, H) => nativeImage.createFromBitmap(px.subarray(0, W * H * 4), { width: W, height: H })

/** Moments of a film as pictures, and everything that can be said about it by measuring. */
const look = (film, times, { check = true, width = 640 } = {}) => alone(async () => {
  const s = await open(film)
  try {
    const pics = []
    for (const t of typeof times === 'function' ? times(s.plan) : times) { const i = cut(await s.at(t), s.W, s.H); pics.push({ t, img: width < s.W ? i.resize({ width, quality: 'best' }) : i }) }
    return { plan: s.plan, pics, notes: check ? await s.js('stage.check()', 60000) : s.plan.notes }
  } finally { s.close() }
})

const VIDEO = (W, H) => ['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'h264_videotoolbox', '-b:v', '45M', '-maxrate', '60M', '-profile:v', 'high', '-allow_sw', '1', '-g', '120', '-bf', '0', '-video_track_timescale', '60000', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart']

// How long the shutter is open is the film's to say: open for a sweep, shut for a cutout.
const shutter = f => (f.step && f.step < FPS ? 0 : f.shutter == null ? SHUTTER : f.shutter)
// Twenty four is a camera's rate and is written as one, with a camera's shutter. Held inside a
// file of sixty it lands two frames, then three, and everything that moves limps.
async function segment(s, from, to, out, on, SHUT = SHUTTER, RATE = FPS) {
  const { W, H } = s, a = Math.round(from * RATE), b = Math.round(to * RATE), tmp = out.replace(/\.mp4$/, '.part.mp4')
  const w = new Worker(path.join(__dirname, 'encoder.js'), { workerData: { ffmpeg: proc.FFMPEG, w: W, h: H, args: ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${W}x${H}`, '-r', String(RATE), '-i', '-', ...VIDEO(W, H), tmp] } })
  let room = 5, wake = null, over, no
  const done = new Promise((r, x) => { over = r; no = x }); done.catch(() => {})
  let bad = null
  const fail = e => { bad = bad || e; no(e); if (wake) wake() }
  w.on('message', m => { if (m.took) { room++; if (wake) wake() } else if (m.fail) fail(new Error(m.fail)); else over() }); w.on('error', fail)
  const send = async m => { while (room <= 0 && !bad) await new Promise(r => { wake = () => { wake = null; r() } }); if (bad) throw bad; room--; w.postMessage(m) }
  const part = px => new Uint8Array(px.buffer, px.byteOffset, W * H * 4)
  let drawn = 0
  try {
    for (let f = a; f < b; f++) {
      if (stopping) throw Object.assign(new Error('stopped'), { stopped: true })
      const t = f / RATE, far = SHUT < 0.02 ? 0 : await s.js(`stage.travel(${t},${SHUT / RATE})`)
      // Exposures closer together than a letter's own stroke run into one streak. Any
      // further and large type goes by as a row of copies, which is what eight did.
      const n = far < 1.6 ? 1 : Math.min(MOST, Math.max(2, Math.ceil(far / 3)))
      for (let i = 0; i < n; i++) { await send({ px: part(await s.at(t + (n > 1 ? (i / n) * SHUT / RATE : 0))), of: n }); drawn++ }
      if (on) on(f - a + 1, b - a)
    }
    w.postMessage({ end: true }); await done
    fs.renameSync(tmp, out)
    return { file: out, frames: b - a, drawn }
  } catch (e) { w.postMessage({ kill: true }); try { fs.unlinkSync(tmp) } catch {} ; throw e } finally { setTimeout(() => w.terminate(), 400) }
}

/**
 * Draw the shots that need it. `keys` says what each was drawn from, so changing one line
 * draws that shot, and the one after it when the two meet in the middle, and no more.
 */
const draw = (film, dir, keys, { on = () => {} } = {}) => alone(async () => {
  stopping = false
  fs.mkdirSync(dir, { recursive: true })
  const file = i => path.join(dir, `${film.shots[i].id}-${keys[i]}.mp4`), need = film.shots.map((x, i) => i).filter(i => !fs.existsSync(file(i)))
  let plan = null, drawn = 0, found = []
  const s = await open(film)
  try {
    plan = s.plan
    const total = need.reduce((n, i) => n + plan.shots[i].dur, 0); let gone = 0
    for (const i of need) { const p = plan.shots[i]; const r = await segment(s, p.start, p.start + p.dur, file(i), (f, n) => on({ shot: p.id, done: (gone + p.dur * f / n) / total }), shutter(film), film.rate || FPS); gone += p.dur; drawn += r.drawn }
    // measured once more as it was made, so what is still wrong with it is said beside it
    on({ say: 'Looking it over' }); found = await s.js('stage.check()', 90000).catch(() => [])
  } finally { s.close() }
  return { plan, files: film.shots.map((x, i) => file(i)), drew: need.length, exposures: drawn, found }
})

module.exports = { look, draw, stop: () => { stopping = true }, FPS, FRAME, alone }
