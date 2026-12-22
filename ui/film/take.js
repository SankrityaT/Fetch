// A take a person filmed, held against the scene it was for: was the line said, can it be
// heard, is there dead air to leave out, and does the picture show what the scene is about.
//
// Everything here is measured or asked, and said back as something to do about it. A take is
// never refused: the person was there and may know better. Main-process module, no Electron.

const path = require('path')
const os = require('os')
const fs = require('fs')
const Doc = require('./doc')
const proc = require('../../processor')

const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const LITTLE = /^(a|an|the|and|or|so|um|uh|er|like|well|just|to|of|in|on|it|is|its)$/
const words = t => String(t || '').toLowerCase().replace(/[\u2018\u2019']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean).map(w => (/^\d{1,2}$/.test(w) && NUM[+w]) || w)
// A listener mishears an ending or splits a name, so near enough counts as said
const near = (a, b) => { if (a === b) return true; const n = Math.max(a.length, b.length); if (n < 4) return false
  let row = Array.from({ length: b.length + 1 }, (x, i) => i)
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next }
  return row[b.length] <= Math.floor(n / 4) }

/** How much of a line was said, in its order, and the longest stretch that was not. */
function said(line, heard) {
  const shown = Doc.sayable(line).split(/\s+/).filter(w => words(w).length), a = shown.map(w => words(w).join('')), b = words(heard), n = a.length, m = b.length
  if (!n) return { share: 1, missing: '' }
  const t = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = near(a[i], b[j]) ? 1 + t[i + 1][j + 1] : Math.max(t[i + 1][j], t[i][j + 1])
  const hit = new Array(n).fill(false)
  for (let i = 0, j = 0; i < n && j < m;) { if (near(a[i], b[j]) && t[i][j] === 1 + t[i + 1][j + 1]) { hit[i] = true; i++; j++ } else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++ }
  const weigh = i => (LITTLE.test(a[i]) ? 0.3 : 1), all = a.reduce((s, w, i) => s + weigh(i), 0), got = a.reduce((s, w, i) => s + (hit[i] ? weigh(i) : 0), 0)
  let best = [0, 0], from = -1
  for (let i = 0; i <= n; i++) { if (i < n && !hit[i]) { if (from < 0) from = i } else if (from >= 0) { if (i - from > best[1] - best[0]) best = [from, i]; from = -1 } }
  return { share: got / all, missing: shown.slice(best[0], best[1]).join(' ') }
}

/** What the file itself says: how loud, where it is silent, where the picture stands still. */
async function measure(file, meta) {
  let log = ''
  const g = ['-hide_banner', '-nostats', '-i', file, '-vf', 'scale=480:-2,freezedetect=n=0.0015:d=0.6', ...(meta.hasAudio ? ['-af', 'silencedetect=noise=-42dB:d=0.35,volumedetect'] : ['-an']), '-f', 'null', '-']
  await proc.run(proc.FFMPEG, g, l => { log += l + '\n' })
  const spans = (a, b) => { const from = [...log.matchAll(new RegExp(`${a}: *(-?[\\d.]+)`, 'g'))].map(m => Math.max(0, +m[1])), to = [...log.matchAll(new RegExp(`${b}: *(-?[\\d.]+)`, 'g'))].map(m => +m[1]); return from.map((x, i) => [x, to[i] ?? meta.duration]) }
  const db = k => { const m = new RegExp(`${k}: *(-?[\\d.]+) dB`).exec(log); return m ? +m[1] : null }
  return { silent: meta.hasAudio ? spans('silence_start', 'silence_end') : [[0, meta.duration]], still: spans('freeze_start', 'freeze_end'), mean: db('mean_volume'), peak: db('max_volume') }
}

/** The part worth keeping: dead air goes from an end only where nothing is heard and nothing moves. */
function ends(seconds, m) {
  const over = 0.12, lead = l => { const x = l.find(([a]) => a <= over); return x ? x[1] : 0 }, tail = l => { const x = l.find(([, b]) => b >= seconds - over); return x ? x[0] : seconds }
  const a = Math.min(lead(m.silent), lead(m.still)), b = Math.max(tail(m.silent), tail(m.still))
  if (b - a < 1) return null
  const start = a > 0.9 ? a - 0.35 : 0, end = seconds - b > 1.2 ? Math.min(seconds, b + 0.6) : seconds
  return start || end < seconds ? { start: +start.toFixed(2), end: +end.toFixed(2) } : null
}

/** What there is to say about it. Each note names what would put it right: again, or voice. */
function judge(scene, { seconds, width, height, hasAudio, cues, heard, trim, m }) {
  const out = [], line = Doc.sayable(scene.say), add = (say, fix, does = 'again') => out.push({ say, fix, does })
  const text = (cues || []).map(c => c.text).join(' ')
  if (line && !hasAudio) add('This take has no sound, and the scene has a line to say.', 'Film it again with the microphone on, or let Fetch say the line.', 'voice')
  else if (line && heard) {
    if (!words(text).length) add('Nothing was said in this take.', 'Film it again, or let Fetch say the line.', 'voice')
    else {
      const r = said(line, text)
      if (r.share < 0.45) add('What you said is not the line in the script.', 'Film it again, or keep your words and change the script to match.', 'words')
      else if (r.share < 0.85 && r.missing.split(' ').length > 1) add(`This part of the line was not said: "${r.missing}".`, 'Film it again, or keep your words and change the script to match.', 'words')
    }
  }
  if (line && hasAudio && words(text).length) {
    if (m.mean != null && m.mean < -40) add('Your voice is very quiet.', 'Film it again closer to the microphone.')
    else if (m.peak != null && m.peak > -0.1 && m.mean > -14) add('Your voice is so loud that it breaks up.', 'Film it again a little further from the microphone.')
  }
  const kept = trim ? trim.end - trim.start : seconds, need = Doc.speakTime(scene.say)
  if (kept > Math.max(14, need * 2.4 + 4)) add(`It runs ${Math.round(kept)} seconds, and the scene was written for about ${Math.max(3, Math.round(need))}.`, 'Film just this one thing, or split the scene in two.')
  if (kept < 1.2) add('It is over before anybody can see what it shows.', 'Film it again and hold on the result for a moment.')
  if (Math.max(width, height) < 1000) add(`The picture is only ${width} by ${height}, so it will look soft.`, 'Film the window at a larger size.')
  return out
}

/** Measure a take and hold it to its scene. Answers what to keep of it and what to say. */
async function read(scene, take) {
  const meta = await proc.probeMeta(take.file), m = await measure(take.file, meta), trim = ends(meta.duration, m)
  const notes = judge(scene, { seconds: meta.duration, width: meta.width, height: meta.height, hasAudio: !!meta.hasAudio, cues: take.cues, heard: take.listened, trim, m })
  return { trim, notes, heard: (take.cues || []).map(c => c.text).join(' ').trim() }
}

// ── the picture, looked at by somebody who was not there ───────────────────
const EYE = `You are shown moments from a short screen recording, in order, that a person made for one scene of a film about a product. You are told what the scene was meant to show and the line said over it. Say whether the pictures show it. Use no tools.

- "yes": what the scene is about can be seen happening, or its result can.
- "partly": it is there and something would stop a viewer seeing it: it is hidden, too small, cut off, or the end is missing.
- "no": something else is on screen.
Judge only what the scene asks for. Do not ask for polish, and do not fault the product.
Also look for anything a person would not want published: names of real people, email addresses, messages, notifications, keys or passwords, bank details, other apps or tabs showing private things. Made up example details are fine.

Answer with one JSON object and nothing else: {"shows":"yes"|"partly"|"no","why":"one short plain sentence, said to the person who filmed it, naming what is missing or empty when yes","private":"what is private and where, in one short sentence, or empty"}`
const eyeAsk = (film, scene) => `THE PRODUCT: ${film.product.name || 'unnamed'}. ${String(film.product.about || '').slice(0, 300)}\nTHE SCENE: ${scene.title || scene.id}\nIT MUST SHOW: ${scene.show || 'whatever the line is about'}\nTHE LINE SAID OVER IT: ${Doc.sayable(scene.say) || 'none'}`
function eyeAnswer(text) {
  const s = String(text || ''), i = s.indexOf('{'), j = s.lastIndexOf('}'); if (i < 0 || j < i) return null
  let g; try { g = JSON.parse(s.slice(i, j + 1)) } catch { return null }
  if (!/^(yes|partly|no)$/.test(g.shows)) return null
  const t = v => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 240), out = []
  if (g.shows !== 'yes') out.push({ say: t(g.why) || 'The picture does not show what the scene is about.', fix: 'Film it again and stay on it until it has happened.', does: 'again' })
  if (t(g.private) && !/^(none|nothing|no|empty)\b/i.test(t(g.private))) out.push({ say: `Something private may be on screen. ${t(g.private)}`, fix: 'Film it again without it.', does: 'again', private: true })
  return out
}
/** Six moments of the part that is kept, as pictures. */
async function moments(take, trim) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fetch-take-')), a = trim ? trim.start : 0, b = trim ? trim.end : take.seconds, out = []
  for (let i = 0; i < 6; i++) { const f = path.join(dir, `${i + 1}.jpg`), t = a + (b - a) * [0.04, 0.24, 0.44, 0.64, 0.82, 0.96][i]
    await proc.run(proc.FFMPEG, ['-y', '-v', 'error', '-ss', t.toFixed(2), '-i', take.file, '-frames:v', '1', '-vf', "scale='min(1280,iw)':-2", '-q:v', '3', f]).catch(() => {}); if (fs.existsSync(f)) out.push(f) }
  return { files: out, done: () => fs.rmSync(dir, { recursive: true, force: true }) }
}

module.exports = { read, said, ends, judge, moments, EYE, eyeAsk, eyeAnswer }
