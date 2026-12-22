// A card: a line of type on the film's own ground, for opening, closing and turning a
// corner. A page lays it out and each frame of its arrival is drawn in turn.
// Main-process module.

const path = require('path')
const { spawn } = require('child_process')
const { BrowserWindow, screen } = require('electron')
const proc = require('../../processor')
const Set_ = require('./set')
const { MESHES } = require('../look-schema')

const FPS = 60
const FRAME = { '16:9': [1920, 1080], '1:1': [1080, 1080], '9:16': [1080, 1920] }
const lum = h => { const c = h.match(/[0-9a-f]{2}/gi).map(x => parseInt(x, 16) / 255); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }

// The accent let down into the ground it comes from: a field of the product's colour that
// the product can still stand on
function wash(a, g) {
  const p = h => h.match(/[0-9a-f]{2}/gi).map(x => parseInt(x, 16)), x = p(a), y = p(g), k = lum(g) > 0.5 ? 0.24 : 0.3
  return '#' + x.map((v, i) => Math.round(v * k + y[i] * (1 - k)).toString(16).padStart(2, '0')).join('').toUpperCase()
}


// The same ground the scenes stand on, so a card is a quiet moment in the film and not a
// slide from somewhere else
function groundOf(film) {
  const c = film.product.colours
  if (film.look === 'paper') return { ground: '#EDE6DA', ink: '#2A241C' }
  if (film.look === 'clean' || film.look === 'film') return { ground: '#1A1714', ink: '#F6F1E9' }
  if (film.look === 'product' && c) { const g = wash(c.accent || c.ground, c.ground); return { ground: g, ink: Math.abs(lum(c.ink) - lum(g)) > 0.35 ? c.ink : lum(g) > 0.5 ? '#1A1714' : '#F8F3EA' } }
  if (film.look === 'bare' && c) return { ground: c.ground, ink: c.ink }
  const pts = MESHES.studio
  return { ink: '#F8F3EA', ground: pts.slice(0, -1).map(([x, y, r, col]) => `radial-gradient(${r * 190}% ${r * 230}% at ${x * 100}% ${y * 100}%, ${col}, transparent)`).join(',') + `,${pts[pts.length - 1][3]}` }
}

async function film_(film, scene, seconds, out) {
  const [W, H] = FRAME[film.aspect]
  const k = 1 / (screen.getPrimaryDisplay().scaleFactor || 2)
  const win = new BrowserWindow({ show: false, width: Math.round(W * k), height: Math.round(H * k), useContentSize: true, enableLargerThanScreen: true, frame: false,
    paintWhenInitiallyHidden: true, backgroundColor: '#121110', webPreferences: { sandbox: true, contextIsolation: false, backgroundThrottling: false } })
  let enc = null
  try {
    await win.loadFile(path.join(__dirname, 'card.html'))
    const js = c => win.webContents.executeJavaScript(c)
    await js(`lay(${JSON.stringify({ ...groundOf(film), ...scene.card, tall: film.aspect === '9:16', face: film.look === 'product' ? film.product.font : null })})`)
    const moving = Math.min(seconds, (await js('ready()')) / 1000), frames = Math.ceil(moving * FPS) + 1
    const shot = async ms => { await js(`seek(${ms})`); const i = await win.webContents.capturePage(undefined, { stayHidden: true, stayAwake: true }); return { ...i.getSize(), px: i.toBitmap(), k: i.getScaleFactors()[0] } }
    const first = await shot(0), w = Math.round(Math.sqrt(first.px.length / 4 * W / H)), h = first.px.length / 4 / w
    if (!Number.isInteger(h)) throw new Error('That card could not be drawn.')
    enc = spawn(proc.FFMPEG, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${w}x${h}`, '-r', String(FPS), '-i', '-',
      '-vf', `scale=${W}:${H}:flags=lanczos:out_color_matrix=bt709,tpad=stop_mode=clone:stop_duration=${Math.max(0, seconds - frames / FPS).toFixed(3)},format=yuv420p`,
      '-t', seconds.toFixed(3), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out])
    let err = ''
    enc.stderr.on('data', d => { err += d })
    enc.stdin.on('error', () => {})
    const over = new Promise((ok, no) => { enc.on('error', no); enc.on('close', c => (c ? no(new Error(err.trim().split('\n').pop() || 'That card could not be written.')) : ok())) })
    over.catch(() => {})
    for (let i = 0; i < frames && enc.exitCode === null; i++) {
      const f = i ? await shot(i * 1000 / FPS) : first
      if (!enc.stdin.write(f.px)) await Promise.race([new Promise(r => enc.stdin.once('drain', r)), over])
    }
    enc.stdin.end()
    await over
    return out
  } finally { try { win.destroy() } catch {} ; if (enc && enc.exitCode === null) enc.kill() }
}

module.exports = { film: (f, s, seconds, out) => Set_.alone(() => film_(f, s, seconds, out)), groundOf, wash, FRAME, lum }
