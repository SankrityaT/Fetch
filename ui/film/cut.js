// The cut: each scene made into finished picture, then joined with its sound.
// Main-process module.
//
// A scene's edit is worked out from what the scene is for and what happened in it, both of
// which are known: the script said why it exists, and the set wrote down when each click
// landed and on what. So the frame closes on the thing itself, waiting is hurried through,
// and nothing is guessed from pixels.
//
// Every scene is finished on its own and kept (parts/). Changing one line draws one scene
// again; the join is made afresh each time and costs seconds.

const fs = require('fs')
const path = require('path')
const Doc = require('./doc')
const Voice = require('./voice')
const Cards = require('./cards')
const Fetchdoc = require('../fetchdoc')
const Look = require('../look')
const Targets = require('../targets')
const proc = require('../../processor')

const FPS = 60
const LEAD = 0.25            // a scene is on screen for a moment before its line begins
const DISSOLVE = 0.4
const r3 = n => Math.round(n * 1000) / 1000

/** The whole look for a film: its preset, its shape, and the product's own colours. */
function lookOf(film) {
  const L = film.look, c = film.product.colours
  let patch = {}
  if (L === 'product' && c) patch = { background: { kind: 'solid', color: Cards.wash(c.accent || c.ground, c.ground) }, frame: { padding: 0.07, radius: 16, shadow: 0.45 } }
  else if (L === 'bare') patch = { background: { kind: 'solid', color: c ? c.ground : '#1A1714' }, frame: { padding: 0.02, radius: 0, shadow: 0 } }
  else { const p = Look.findPreset(L === 'product' ? 'studio' : L); patch = p ? p.look : {} }
  const tall = film.aspect === '9:16'
  return Look.merge(Look.defaults(), { ...patch, frame: { ...(patch.frame || {}), padding: Math.min(0.05, (patch.frame || {}).padding || 0.05), aspect: film.aspect, ...(tall ? { radius: 40, padding: 0.06 } : {}) },
    motion: { reveal: 'none', fadeIn: 0, fadeOut: 0, zoomEase: 'smooth' },
    captions: { show: !!film.captions, highlight: 'none', scale: tall ? 0.9 : 1 }, focus: { dim: 0.26 }, cursor: { style: tall ? 'touch' : 'arrow', badge: false } }).look
}

/** The take as clips: the part that is kept, with every wait hurried through. */
function clipsOf(scene, want) {
  const t = scene.take, a = scene.trim ? scene.trim.start : 0, b = Math.min(t.seconds, scene.trim ? scene.trim.end : t.seconds)
  const dead = (t.events || []).map(e => e.dead).filter(d => d && d[1] - d[0] > 0.7).map(d => [Math.max(a, d[0]), Math.min(b, d[1])]).filter(d => d[1] - d[0] > 0.7)
  const clips = [], speed = scene.speed || 1
  let at = a
  const add = (s, e, rate) => { if (e - s > 0.04) clips.push({ start: r3(s), end: r3(e), rate: r3(rate) }) }
  for (const [s, e] of dead) { add(at, s, speed); add(s, e, Math.max(speed, Math.min(12, (e - s) / 0.4))); at = e }
  add(at, b, speed)
  const long = () => clips.reduce((n, c) => n + (c.end - c.start) / c.rate, 0)
  // A line longer than its picture: the quiet end of the take is held for the rest of it
  const last = clips[clips.length - 1], short = want - long()
  if (last && short > 0.05) {
    const busy = Math.max(last.start, ...(t.events || []).map(e => e.t1 || 0).filter(x => x < last.end - 0.35))
    if (busy > last.start + 0.04) { const end = last.end; last.end = r3(busy); clips.push({ start: r3(busy), end, rate: last.rate }) }
    const tail = clips[clips.length - 1], len = tail.end - tail.start
    tail.rate = r3(Math.max(0.1, len / (len / tail.rate + short)))
  }
  return clips
}
// a moment in the finished scene, back on the take's clock
function toSource(clips, t) {
  for (const c of clips) { const d = (c.end - c.start) / c.rate; if (t <= d) return c.start + t * c.rate; t -= d }
  return clips.length ? clips[clips.length - 1].end : 0
}
const length = clips => clips.reduce((n, c) => n + (c.end - c.start) / c.rate, 0)

/** Where the frame goes and when, from what the scene is for. */
function framing(scene, clips, flows = false) {
  const ev = scene.take.events || [], focus = scene.take.focus && Targets.cleanBox(scene.take.focus.box)
  const a = clips[0].start, b = clips[clips.length - 1].end
  if (scene.shot === 'wide') return { zooms: [], marks: [] }
  // Close, and never so close that what the thing sits next to is sliced through
  const fit = (box, most) => Math.max(1, Math.min(most, 0.66 / Math.max(box.w, 0.05), 0.72 / Math.max(box.h, 0.05)))
  const zooms = []
  // Typing is only worth watching from close enough to read
  if (scene.shot === 'close' || scene.shot === 'proof') for (const e of ev) {
    if (e.do !== 'type' || !e.box || e.t1 - e.t0 < 1.2) continue
    if (fit(e.box, 1.9) >= 1.15) zooms.push({ start: r3(Math.max(a, e.t0 + 0.25)), end: r3(Math.min(b, e.t1 + 0.15)), ...Targets.boxZoom(e.box, { scale: fit(e.box, 1.9) }) })
  }
  if (focus) {
    // The page has to have stopped moving before the frame starts
    const moved = ev.filter(e => e.do === 'scroll' || e.do === 'open' || e.dead || (e.do !== 'see' && e.click)).map(e => (e.do === 'scroll' ? e.t1 - 0.3 : (e.dead ? e.dead[1] : (e.click || e.t1) + 0.25)))
    const touch = ev.filter(e => e.box && e.click).pop()
    const isTouch = touch && Math.abs(touch.box.x - focus.x) < 0.01 && Math.abs(touch.box.y - focus.y) < 0.01
    let start = isTouch ? Math.max(a + 0.2, touch.t0 - 0.1) : Math.max(a + 0.35, ...moved)
    const prev = zooms[zooms.length - 1]
    if (prev && start < prev.end + 0.05) start = prev.end + 0.05
    const cap = scene.shot === 'push' ? 1.32 : scene.shot === 'proof' ? 1.65 : 2.1
    // something that already fills the frame is its own close-up
    const z = Targets.boxZoom(focus)
    let scale = z ? Math.min(fit(focus, cap), z.scale) : 0, on = focus
    // One of a row: a real close-up may leave the others behind, but a gentle one that
    // would slice through them takes in the whole row, or does not move at all
    const row = Targets.cleanBox(scene.take.focus.row)
    if (row && scale < 1.7 && row.w * scale > 0.98) { scale = Math.min(scale, 0.95 / row.w); on = { ...focus, x: row.x, w: row.w } }
    if (b - start > 1.1 && scale >= 1.12) zooms.push({ start: r3(start), end: r3(b), ...Targets.boxZoom(on, { scale }) })
  }
  // The next scene starts on this same page, so the frame is back out before the cut and
  // the two run together. Otherwise it stays in, and the cut is the way out.
  const z = zooms[zooms.length - 1]
  if (flows && z && b - z.start > 2) z.end = r3(b - 0.1)
  const marks = [], z1 = z ? z.end : b
  if (scene.shot === 'proof' && focus && focus.w * focus.h < 0.3) {
    const s = zooms.length ? zooms[zooms.length - 1].start + 0.55 : a + 0.6
    if (z1 - s > 0.9) marks.push({ kind: scene.take.focus.card ? 'lift' : 'spotlight', start: r3(s), end: r3(z1), x: focus.x, y: focus.y, w: focus.w, h: focus.h })
  }
  return { zooms, marks }
}

/** A scene as an ordinary Fetch edit, so it opens in the full editor like any other. */
function editOf(film, scene) {
  const t = scene.take, v = film.voice.kind === 'none' ? null : scene.voice
  const lead = v ? LEAD : 0.1, spoken = v ? v.seconds : film.captions ? Doc.speakTime(scene.say) : 0
  const clips = clipsOf(scene, spoken ? lead + spoken + 0.3 : 0)
  const { zooms, marks } = framing(scene, clips, Doc.flows(film, scene))
  // A person's own take says its line in the take, on the take's clock
  const own = scene.by === 'you' && t.spoken
  const cues = !film.captions ? [] : own ? (t.cues || []) : Voice.captions(scene, spoken, lead).map(c => ({ start: r3(toSource(clips, c.start)), end: r3(toSource(clips, c.end)), text: c.text }))
  const doc = Fetchdoc.normalize({ v: 2, clips, zooms, marks, cues, look: lookOf(film), autoZoom: scene.by === 'you' && scene.shot !== 'wide',
    audio: { loudnorm: true, denoise: !!own, speedAudio: 'mute' } }, t.file, t.seconds)
  return { doc, lead, seconds: length(clips) }
}

const partOf = (film, scene, dir) => path.join(dir, 'parts', `${scene.id}-${Doc.pictureKey(scene, film)}.mp4`)

/** One scene, finished. Answers at once where it has been drawn already. */
async function part(film, scene, dir, { onProgress, jobId } = {}) {
  const out = partOf(film, scene, dir)
  if (fs.existsSync(out)) return { file: out, fresh: false }
  fs.mkdirSync(path.dirname(out), { recursive: true })
  const tmp = path.join(path.dirname(out), `.${path.basename(out)}.${process.pid}.mp4`)
  try {
    if (scene.kind === 'card') await Cards.film(film, scene, Doc.secondsOf(scene), tmp)
    else {
      if (!scene.take || !scene.take.file) throw new Error(`${scene.id} has not been filmed yet.`)
      if (!fs.existsSync(scene.take.file)) throw new Error(`The footage for ${scene.id} is gone from disk. Shoot it again.`)
      // A scene someone finished by hand in the full editor is theirs: drawn as they left it
      const doc = scene.hand ? Fetchdoc.mergeDoc ? proc.readDoc(scene.take.file, scene.take.seconds) : null : editOf(film, scene).doc
      if (scene.hand) doc.look = Look.merge(doc.look, { frame: { aspect: film.aspect } }).look
      await require('../render-host').exportEdit(scene.take.file, Fetchdoc.toExportOpts(doc, { dest: tmp, scale: 1080, quality: 'high', fps: FPS }), onProgress, jobId)
    }
    fs.renameSync(tmp, out)
  } finally { try { fs.unlinkSync(tmp) } catch {} }
  // the scene's older pictures are no use to anyone
  for (const f of fs.readdirSync(path.dirname(out))) if (f.startsWith(scene.id + '-') && f !== path.basename(out) && f.endsWith('.mp4')) try { fs.unlinkSync(path.join(path.dirname(out), f)) } catch {}
  return { file: out, fresh: true }
}

/** Every scene joined, with its voice, into one file. Returns { file, seconds, spans }. */
async function join(film, parts, out, { jobId, onProgress } = {}) {
  const [W, H] = Cards.FRAME[film.aspect]
  const metas = []
  for (const p of parts) metas.push(await proc.probeMeta(p.file))
  const spans = []
  let at = 0
  parts.forEach((p, i) => {
    const d = metas[i].duration, over = i && p.scene.join === 'dissolve' ? Math.min(DISSOLVE, d / 3, metas[i - 1].duration / 3) : 0
    at -= over
    spans.push({ id: p.scene.id, start: r3(at), end: r3(at + d), over: r3(over) })
    at += d
  })
  const total = at, inputs = parts.flatMap(p => ['-i', p.file]), g = [], heard = []
  parts.forEach((p, i) => g.push(`[${i}:v]fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${W}:${H}:-1:-1,setsar=1,format=yuv420p,trim=0:${metas[i].duration.toFixed(3)},setpts=PTS-STARTPTS,settb=1/${FPS}[v${i}]`))
  // hard cuts run together as one piece; a dissolve is where two pieces overlap
  let runs = [[0]]
  for (let i = 1; i < parts.length; i++) spans[i].over ? runs.push([i]) : runs[runs.length - 1].push(i)
  runs.forEach((r, k) => g.push(r.length > 1 ? `${r.map(i => `[v${i}]`).join('')}concat=n=${r.length}:v=1:a=0,settb=1/${FPS}[r${k}]` : `[v${r[0]}]null[r${k}]`))
  let last = 'r0'
  for (let k = 1; k < runs.length; k++) { const s = spans[runs[k][0]]; g.push(`[${last}][r${k}]xfade=transition=fade:duration=${s.over}:offset=${s.start.toFixed(3)}[x${k}]`); last = `x${k}` }
  let n = parts.length
  parts.forEach((p, i) => {
    const ms = Math.round(spans[i].start * 1000)
    if (metas[i].hasAudio) { g.push(`[${i}:a]aformat=sample_rates=48000:channel_layouts=stereo,adelay=${ms}:all=1[a${i}]`); heard.push(`[a${i}]`) }
    const v = p.scene.voice
    if (v && v.file && film.voice.kind !== 'none' && !(p.scene.take && p.scene.take.spoken) && fs.existsSync(v.file)) {
      inputs.push('-i', v.file)
      g.push(`[${n}:a]aformat=sample_rates=48000:channel_layouts=stereo,adelay=${ms + Math.round(LEAD * 1000)}:all=1[n${n}]`); heard.push(`[n${n}]`); n++
    }
  })
  g.push(heard.length ? `${heard.join('')}amix=inputs=${heard.length}:duration=longest:normalize=0,alimiter=limit=0.95,apad=whole_dur=${total.toFixed(3)}[a]` : `anullsrc=r=48000:cl=stereo,atrim=0:${total.toFixed(3)}[a]`)
  const tmp = path.join(path.dirname(out), `.${path.parse(out).name}.partial.mp4`)
  try {
    await proc.run(proc.FFMPEG, ['-y', ...inputs, '-filter_complex', g.join(';'), '-map', `[${last}]`, '-map', '[a]', '-t', total.toFixed(3),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-c:a', 'aac', '-aac_pns', '0', '-aac_tns', '0', '-b:a', '192k', '-movflags', '+faststart', tmp], onProgress ? l => { const m = /time=(\d+):(\d+):([\d.]+)/.exec(l); if (m) onProgress(Math.min(1, (m[1] * 3600 + m[2] * 60 + +m[3]) / total)) } : null, jobId)
    if (film.music) { const bed = await proc.musicBed(tmp, film.music, proc.FORMATS.mp4, total, heard.length > 0, jobId); if (bed) fs.renameSync(bed, tmp) }
    fs.renameSync(tmp, out)
  } finally { try { fs.unlinkSync(tmp) } catch {} }
  return { file: out, seconds: r3(total), spans }
}

module.exports = { frame: film => Cards.FRAME[film.aspect], lookOf, clipsOf, toSource, framing, editOf, part, partOf, join, LEAD, FPS }
