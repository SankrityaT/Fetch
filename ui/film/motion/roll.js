// A part of the product filmed at work, kept so that it can be shown at any moment exactly.
//
// A launch film is drawn frame by frame from the time alone, so footage in it cannot be a
// video that plays: it has to be a picture for each instant. What was filmed is therefore
// laid out as numbered pictures beside the part, one for each that differs, with a list
// saying which is showing at each sixtieth of a second. With them goes what a film needs to
// know about it: when each step happened, where the hand was, when nothing was changing, and
// the words on the screen where they sit, so a shot can look at them, press them and be
// checked for reading exactly as it would with a part lifted whole.
// Main-process module.

const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')
const proc = require('../../../processor')

const FPS = 60
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const slug = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 36).replace(/-+$/, '')

/**
 * Which picture shows at each tick, as [first tick, picture] whenever it changes. Every frame
 * is given small and grey and compared with the last one kept, not with the one before it, so
 * a slow fade still counts and the encoder's own shimmer over a still page does not.
 */
function changes(small, size, least = 4) {
  const n = Math.floor(small.length / size), out = []
  let kept = -1
  for (let i = 0; i < n; i++) {
    let far = kept < 0 ? 255 : 0
    if (kept >= 0) for (let a = i * size, b = kept * size, e = a + size; a < e; a++, b++) { const d = Math.abs(small[a] - small[b]); if (d > far) { far = d; if (far > least) break } }
    if (far > least) { kept = i; out.push([i, i]) }
  }
  return out
}
const grey = (args, max = 1.5e9) => new Promise((done, no) => {
  const p = spawn(proc.FFMPEG, args, { stdio: ['ignore', 'pipe', 'pipe'] }), l = []; let n = 0, err = ''
  p.stdout.on('data', b => { n += b.length; if (n > max) p.kill(); else l.push(b) }); p.stderr.on('data', b => { err += b })
  p.on('error', no); p.on('close', c => (c ? no(new Error(err.slice(-300) || 'The footage could not be read.')) : done(Buffer.concat(l, n))))
})
/** Numbers in a row, as [first, last]. */
const runs = l => l.reduce((o, v) => { const e = o[o.length - 1]; if (e && v === e[1] + 1) e[1] = v; else o.push([v, v]); return o }, [])
// "is it one of these", asked in halves: said as one long sum, a take with many changes was
// deeper than the filter would read
const among = l => (l.length === 1 ? (l[0][0] === l[0][1] ? `eq(n,${l[0][0]})` : `between(n,${l[0][0]},${l[0][1]})`) : `(${among(l.slice(0, l.length >> 1))}+${among(l.slice(l.length >> 1))})`)
/** Stretches of at least `least` seconds where the picture hardly changes, for a shot to pass over quickly. */
function lulls(marks, n, least = 0.9) {
  const out = []
  for (let i = 0; i <= marks.length; i++) { const a = i ? marks[i - 1][0] : 0, b = i < marks.length ? marks[i][0] : n; if ((b - a) / FPS >= least) out.push([+(a / FPS).toFixed(2), +(b / FPS).toFixed(2)]) }
  return out
}

/** The part as a shot places it: a picture that moves, with what it says lying over it unseen. */
function html({ w, h, after, before, heard, radius }) {
  const took = new Map(), name = t => { const b = slug(t); if (!b) return ''; const n = (took.get(b) || 0) + 1; took.set(b, n); return n > 1 ? `${b}-${n}` : b }, parts = []
  const word = (t, when) => { const id = name(t.t); if (id && parts.length < 60) parts.push(id)
    return `<span${id ? ` data-part="${esc(id)}"` : ''} data-when="${when}" style="position:absolute;left:${t.x.toFixed(1)}px;top:${t.y.toFixed(1)}px;width:${t.w.toFixed(1)}px;height:${t.h.toFixed(1)}px;font-size:${t.z}px;line-height:1.2;color:transparent;overflow:hidden">${esc(t.t)}</span>` }
  const now = new Set(after.map(t => t.t)), gone = before.filter(t => !now.has(t.t)), shown = new Set([...now, ...gone.map(t => t.t)])
  return { parts, html: `<div data-reel style="position:relative;width:${w}px;height:${h}px;overflow:hidden;border-radius:${radius || 0}px"><canvas data-roll style="display:block;width:${w}px;height:${h}px"></canvas>${after.map(t => word(t, 'end')).join('')}${gone.map(t => word(t, 'start')).join('')}<i data-hand style="position:absolute;width:1px;height:1px"></i></div><div hidden>${heard.filter(t => !shown.has(t)).slice(0, 120).map(t => `<span>${esc(t)}</span>`).join(' ')}</div>` }
}

async function keep({ file, dir, name, box, view, sharp, points, events, before, after, heard, ran, radius, ground, what }) {
  const at = Date.now(), stem = `${name}-${at.toString(36)}.roll`, tmp = path.join(dir, `.${stem}`), out = path.join(dir, stem), meta = await proc.probeMeta(file)
  const kx = meta.width / view.w, ky = meta.height / view.h, even = v => 2 * Math.round(v / 2), W = even(box.w * kx), H = even(box.h * ky)
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true })
  // Kept no larger than a frame of film could ever show it
  const most = Math.min(1, 2880 / W, 2400 / H)
  const seen = `fps=${FPS},crop=${W}:${H}:${Math.floor(box.x * kx)}:${Math.floor(box.y * ky)}`, sw = Math.min(400, Math.ceil(box.w / 3)), sh = Math.max(2, Math.round(sw * box.h / box.w))
  const small = await grey(['-v', 'error', '-i', file, '-vf', `${seen},scale=${sw}:${sh}:flags=area,format=gray`, '-f', 'rawvideo', '-']), n = Math.floor(small.length / (sw * sh)), marks = changes(small, sw * sh)
  if (n < FPS * 0.3) { fs.rmSync(tmp, { recursive: true, force: true }); throw new Error('Nothing was filmed. Try it again.') }
  // only the pictures that differ are worth writing out, each under the tick it first shows at
  await proc.run(proc.FFMPEG, ['-y', '-v', 'error', '-i', file, '-vf', `${seen},select='${among(runs(marks.map(m => m[1])))}'${most < 1 ? `,scale=${even(W * most)}:${even(H * most)}:flags=lanczos` : ''},scale=in_color_matrix=bt709:out_color_matrix=bt601:out_range=pc,format=yuvj${most < 1 ? 444 : 420}p`, '-fps_mode', 'passthrough', '-q:v', '2', '-start_number', '0', path.join(tmp, 'p%05d.jpg')])
  const pics = fs.readdirSync(tmp).filter(x => x.endsWith('.jpg')).sort()
  if (pics.length !== marks.length) { fs.rmSync(tmp, { recursive: true, force: true }); throw new Error('The footage could not be laid out. Film it again.') }
  pics.forEach((x, i) => fs.renameSync(path.join(tmp, x), path.join(tmp, `${String(marks[i][1]).padStart(5, '0')}.jpg`)))
  fs.renameSync(tmp, out)
  // the last filming of this part is no longer what the film shows
  for (const x of fs.readdirSync(dir)) if (x !== stem && x.startsWith(`${name}-`) && /^[a-z0-9]+\.roll$/.test(x.slice(name.length + 1))) fs.rmSync(path.join(dir, x), { recursive: true, force: true })
  const page = html({ w: box.w, h: box.h, before, after, heard, radius }), seconds = +(n / FPS).toFixed(2)
  const steps = events.filter(e => e.do !== 'open').map((e, i) => ({ step: i + 1, does: e.do, on: e.name || e.seen || undefined, at: +(e.click ?? e.t0).toFixed(2), done: +e.t1.toFixed(2) }))
  const it = { name, what, at, w: box.w, h: box.h, html: page.html, parts: page.parts, radius: radius || 0, ground, fontCss: '',
    roll: { dir: stem, fps: FPS, n, marks, seconds, sharp: +(W * most / box.w).toFixed(2), points, steps, still: lulls(marks, n), short: ran - seconds > 0.6 ? +(ran - seconds).toFixed(2) : 0 } }
  it.pic = path.join(dir, `${name}.jpg`)
  await strip(it, dir, it.pic)
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(it))
  return it
}
const pictureAt = (roll, t) => { const i = Math.max(0, Math.min(roll.n - 1, Math.round(t * roll.fps))); let k = roll.marks[0][1]; for (const [a, p] of roll.marks) { if (a > i) break; k = p } return k }

/** Six moments of it in a row, for whoever has to decide which to use. */
async function strip(it, dir, out) {
  const r = it.roll, when = moments(r), tall = it.h > it.w * 1.2, w = 2 * Math.round((tall ? 260 : 420) / 2), h = 2 * Math.round(w * it.h / it.w / 2)
  await proc.run(proc.FFMPEG, ['-y', '-v', 'error', ...when.flatMap(t => ['-i', path.join(dir, r.dir, `${String(pictureAt(r, t)).padStart(5, '0')}.jpg`)]), '-filter_complex', `${when.map((t, i) => `[${i}:v]scale=${w}:${h},setsar=1,pad=${w + 8}:${h + 8}:4:4:color=0x808080[v${i}]`).join(';')};${when.map((t, i) => `[v${i}]`).join('')}xstack=inputs=${when.length}:layout=${when.map((t, i) => `${(i % 3) * (w + 8)}_${Math.floor(i / 3) * (h + 8)}`).join('|')}`, '-frames:v', '1', '-q:v', '3', out])
}
const moments = r => [0, 1, 2, 3, 4, 5].map(i => +(r.seconds * i / 5 - (i === 5 ? 0.02 : 0)).toFixed(2))

module.exports = { keep, changes, runs, among, lulls, html, moments, pictureAt, FPS }
