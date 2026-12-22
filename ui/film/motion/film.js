// A launch film, from its document to something that can be drawn, and from that to a file.
// Main-process module.

const fs = require('fs')
const path = require('path')
const Doc = require('../doc')
const proc = require('../../../processor')
const Render = require('./render')
const Sound = require('./sound')
const Served = require('./served')
const Voice = require('../voice')
const Teach = require('./teach')

const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** The words put where they go. *One word* in a line is the one that is set apart. */
const fill = (html, words) => html.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (m, k) => esc(words && words[k]).replace(/\*([^*]+)\*/g, '<em>$1</em>'))

const kept = new Map()
function piece(p) {
  const had = kept.get(p.file)
  if (had && had.at === p.at) return had.it
  try { const it = JSON.parse(fs.readFileSync(p.file, 'utf8')); kept.set(p.file, { at: p.at, it }); if (kept.size > 60) kept.delete(kept.keys().next().value); return it } catch { return null }
}

// what can be read on a colour
const over = h => { const n = parseInt(String(h).slice(1), 16); return ((n >> 16 & 255) * 0.299 + (n >> 8 & 255) * 0.587 + (n & 255) * 0.114) > 150 ? '#111111' : '#FFFFFF' }
/** Everything the stage needs, with nothing in it that points anywhere. */
function build(film) {
  const [w, h] = Render.FRAME[film.aspect], beat = 60 / film.bpm, c = film.product.colours || {}, fonts = new Set(), pieces = {}
  const body = film.scenes.map(s => (s.motion && s.motion.html) || '').join('\n')
  for (const p of film.pieces) { if (!body.includes(p.name)) continue; const it = piece(p); if (!it) continue; pieces[p.name] = { html: it.html, w: it.w, h: it.h, ...(it.roll ? { roll: { ...it.roll, dir: undefined, url: Served.reel(path.join(path.dirname(p.file), it.roll.dir)) } } : {}) }; for (const f of (it.fontCss || '').split('\n')) if (f) fonts.add(f) }
  // the product's own typeface, whether or not a part of it is set in it
  for (const p of film.pieces) { const it = piece(p); if (it) for (const f of (it.fontCss || '').split('\n')) if (f && film.product.font && f.includes(`"${film.product.font}"`)) fonts.add(f) }
  const own = film.product.font && !/^(-apple-system|system-ui|blinkmacsystemfont|ui-|sans-serif|serif)/i.test(film.product.font) ? `'${film.product.font}',` : ''
  const craft = (film.direction && film.direction.craft) || {}
  return { w, h, fps: Render.FPS, beat, ...(film.kind === 'demo' ? { teach: true, room: Doc.room(film) } : {}), ...(craft.frames === 24 ? { step: Render.FPS, rate: 24 } : { step: craft.frames || Render.FPS, rate: Render.FPS }), shutter: craft.shutter, ease: craft.lands, pointer: craft.pointer, caption: craft.caption, brand: { ground: c.ground || '#111111', ink: c.ink || '#FFFFFF', accent: c.accent || c.ink || '#FFFFFF', on: over(c.accent || c.ink || '#FFFFFF'), face: `${own}'Inter Tight',-apple-system,sans-serif` }, fontCss: [...fonts].join('\n'), pieces,
    shots: film.scenes.filter(s => s.motion).map(s => ({ id: s.id, seconds: Doc.secondsOf(s, film), ground: s.motion.ground, ink: s.motion.ink, html: fill(s.motion.html, s.motion.words), css: s.motion.css, js: s.motion.js, enter: s.motion.enter, ...(film.kind === 'demo' && film.captions && s.say ? { said: Voice.captions(s, Doc.lineTime(s), Doc.LINE_IN) } : {}) })) }
}

const grid = async (pics, cols, out, dir) => {
  const tmp = fs.mkdtempSync(path.join(dir, '.sheet-'))
  try {
    pics.forEach((p, i) => fs.writeFileSync(path.join(tmp, `${String(i).padStart(3, '0')}.jpg`), p.img.toJPEG(88)))
    await proc.run(proc.FFMPEG, ['-y', '-v', 'error', '-i', path.join(tmp, '%03d.jpg'), '-vf', `tile=${cols}x${Math.ceil(pics.length / cols)}:padding=6:color=0x808080`, '-frames:v', '1', '-q:v', '3', out])
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
  return out
}

// what is said in a demo's scene and what is done in it, on one clock, to be read together
function told(film, shot) {
  const s = film.kind === 'demo' && film.scenes.find(x => x.id === shot.id); if (!s) return {}
  const say = Voice.captions(s, Doc.lineTime(s), Doc.LINE_IN).map(c => ({ at: c.start, say: `says "${c.text}"` })), did = (shot.done || []).map(e => ({ at: e.at, say: `${e.does === 'see' ? 'shows' : e.does === 'click' ? 'presses' : e.does}${e.on ? ` "${String(e.on).slice(0, 48)}"` : ''}` }))
  return { told: [...say, ...did].sort((a, b) => a.at - b.at).map(x => `${x.at.toFixed(1)} ${x.say}`) }
}

/**
 * See it without making it: a sheet of moments, and what measuring found. `scenes` narrows
 * it to a few and then shows them closely; `joins` shows the way into each instead.
 */
async function sheet(film, dir, { scenes = null, joins = false } = {}) {
  const f = build(film), tall = film.aspect === '9:16', out = path.join(dir, 'motion', `sheet-${Date.now().toString(36)}.jpg`)
  fs.mkdirSync(path.dirname(out), { recursive: true })
  const want = p => (scenes && scenes.length ? p.shots.filter(s => scenes.includes(s.id)) : p.shots), per = joins ? 8 : scenes && scenes.length && scenes.length <= 2 ? 8 : tall ? 5 : 4
  let shown = []
  const times = p => { shown = want(p); return shown.flatMap(s => Array.from({ length: per }, (x, i) => (joins ? s.start - 0.06 + i * Math.max(0.09, (s.turn + 0.25) / per) : s.start + s.dur * (per === 8 ? 0.05 + i * 0.128 : [0.1, 0.36, 0.62, 0.92, 0.98][i])))) }
  const r = await Render.look(f, times, { width: tall ? 250 : 480 })
  await grid(r.pics, per, out, path.dirname(out))
  for (const x of fs.readdirSync(path.dirname(out))) if (/^sheet-.*\.jpg$/.test(x) && x !== path.basename(out) && Date.now() - fs.statSync(path.join(path.dirname(out), x)).mtimeMs > 600000) { try { fs.unlinkSync(path.join(path.dirname(out), x)) } catch {} }
  return { image: out, seconds: r.plan.seconds, rows: shown.map(s => ({ scene: s.id, starts: +s.start.toFixed(2), seconds: +s.dur.toFixed(2), enter: s.enter, ...told(film, s) })), per_row: per, notes: [...r.notes, ...Teach.notes(film, Object.fromEntries(r.plan.shots.map(s => [s.id, s.done]))), ...(film.kind === 'demo' && !joins ? murky(r.pics, shown, per) : [])] }
}

// A picture that is nearly all black loses its product on a phone. Read from the pictures just taken.
function murky(pics, shown, per) {
  const light = img => { const b = img.toBitmap(); let n = 0, sum = 0, lit = 0; for (let i = 0; i < b.length; i += 4 * 37) { const y = 0.0722 * b[i] + 0.7152 * b[i + 1] + 0.2126 * b[i + 2]; sum += y; n++; if (y > 40) lit++ } return { mean: sum / n, lit: lit / n } }
  return shown.flatMap((s, i) => { const l = pics.slice(i * per, (i + 1) * per).map(p => light(p.img)), dark = l.filter(x => x.mean < 26 && x.lit < 0.12).length
    return dark > per / 2 ? [{ shot: s.id, say: `Most of this scene is nearly black (${Math.round(l.reduce((a, x) => a + x.mean, 0) / l.length)} of 255).`, fix: 'Stand the product on a lighter ground, or give it light, and take away anything that dims it. Its own colours stay as they are.' }] : [] })
}

/**
 * The film as somebody who only reads would need to see it: four moments of every scene, one
 * scene to a row, four rows to a picture so that a face and a small word both survive.
 */
async function pages(film, dir) {
  const d = path.join(dir, 'motion'), PER = 4, tall = film.aspect === '9:16', shown = film.scenes.filter(s => s.motion)
  fs.mkdirSync(d, { recursive: true })
  for (const x of fs.readdirSync(d)) if (/^page-.*\.jpg$/.test(x)) { try { fs.unlinkSync(path.join(d, x)) } catch {} }
  const r = await Render.look(build(film), p => p.shots.flatMap(s => [0.2, 0.45, 0.7, 0.93].map(k => s.start + s.dur * k)), { width: tall ? 250 : 480, check: false }), out = []
  const rows = Math.max(4, Math.ceil(shown.length / 8))
  for (let i = 0; i < shown.length; i += rows) out.push({ scenes: shown.slice(i, i + rows).map(s => s.id), file: await grid(r.pics.slice(i * PER, (i + rows) * PER), PER, path.join(d, `page-${i}.jpg`), d) })
  return out
}

/** One still for each scene, at the moment it is most itself, for the page to show. */
async function stills(film, dir) {
  const d = path.join(dir, 'motion'); fs.mkdirSync(d, { recursive: true })
  const todo = film.scenes.filter(s => s.motion), file = s => path.join(d, `still-${s.id}-${Doc.motionKey(s, film)}.jpg`)
  if (todo.some(s => !fs.existsSync(file(s)))) {
    const r = await Render.look(build(film), p => p.shots.map(s => s.start + s.dur * 0.72), { width: film.aspect === '9:16' ? 360 : 640, check: false })
    todo.forEach((s, i) => { if (r.pics[i]) fs.writeFileSync(file(s), r.pics[i].img.toJPEG(86)) })
  }
  const keep = new Set(todo.map(s => path.basename(file(s))))
  for (const x of fs.readdirSync(d)) if (/^still-/.test(x) && !keep.has(x)) { try { fs.unlinkSync(path.join(d, x)) } catch {} }
  return Object.fromEntries(todo.map(s => [s.id, file(s)]))
}

const segment = (dir, s, film) => path.join(dir, 'motion', `${s.id}-${Doc.motionKey(s, film)}.mp4`)

/** Draw what has changed, write the music to the result, and put the two together. */
async function make(film, dir, out, { on = () => {}, alone = false } = {}) {
  const f = build(film), d = path.join(dir, 'motion'), list = film.scenes.filter(s => s.motion), keys = list.map(s => Doc.motionKey(s, film))
  const r = await Render.draw(f, d, keys, { on })
  const bad = [...new Map([...r.plan.notes, ...r.found, ...Teach.notes(film, Object.fromEntries(r.plan.shots.map(s => [s.id, s.done])))].filter(n => n.level === 'error' || n.phone).map(n => [n.say, n])).values()]
  on({ say: 'Writing the music' })
  const wav = path.join(d, 'score.wav')
  await Sound.write({ plan: r.plan, bpm: film.bpm, mood: film.mood, score: (film.direction && film.direction.score) || null, seed: parseInt(film.id.slice(0, 4), 16) || 0, shots: list.map(s => ({ energy: s.motion.energy, pieces: /<piece|data-piece/.test(s.motion.html) })) }, wav)
  // what is said goes over the music, and the music makes room for it
  const lines = film.kind === 'demo' ? list.map((s, i) => (s.voice && s.voice.file && fs.existsSync(s.voice.file) && (film.voice.kind !== 'none' || s.voice.kind === 'you') && s.voice.words === Doc.sayable(s.say) ? { file: s.voice.file, at: r.plan.shots[i].start + Doc.LINE_IN } : null)).filter(Boolean) : []
  if (lines.length) await Sound.over(wav, lines)
  on({ say: 'Putting it together' })
  await Sound.join(r.files, wav, out, { seconds: r.plan.seconds })
  // what no longer belongs to the film would only fill the disk
  const keep = new Set(r.files.map(x => path.basename(x)))
  if (!alone) for (const x of fs.readdirSync(d)) if (/^S\d+-.*\.mp4$/.test(x) && !keep.has(x)) { try { fs.unlinkSync(path.join(d, x)) } catch {} }
  return { file: out, seconds: r.plan.seconds, spans: r.plan.shots.map(s => ({ id: s.id, start: s.start, end: s.start + s.dur })), drew: r.drew, keys, notes: bad }
}

module.exports = { build, sheet, pages, stills, make, segment, fill, stop: Render.stop }
