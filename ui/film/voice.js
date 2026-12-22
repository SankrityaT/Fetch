// The line, spoken. Three ways to have it and one way not to:
//
//   mac      a voice already on this Mac (say), so a film has sound before anyone has
//            recorded a word. Nothing leaves the machine. A stand-in, and it sounds it.
//   you      your own voice, read line by line in the studio (studio.js records it)
//   eleven   your own ElevenLabs account (ui/voice.js). The line is the only thing sent.
//   none     captions carry it
//
// Each line is its own file, keyed by its words and its voice, so changing one line speaks
// one line again and nothing else. Main-process module.

const fs = require('fs')
const path = require('path')
const { execFile } = require('child_process')
const Doc = require('./doc')
const proc = require('../../processor')
const Eleven = require('../voice')

// Joke voices and the early robots: on every Mac, never what someone wants on a demo
const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Wobble|Good News|Jester|Junior|Organ|Superstar|Ralph|Trinoids|Whisper|Zarvox|Fred|Kathy|Grandma|Grandpa|Rocko|Shelley|Sandy|Flo|Eddy|Reed)\b/
const rank = v => (/premium/i.test(v.id) ? 0 : /enhanced/i.test(v.id) ? 1 : v.id === 'Samantha' ? 2 : v.locale === 'en_US' ? 3 : 4)

let macList = null
function macVoices() {
  if (macList) return Promise.resolve(macList)
  return new Promise(res => execFile('/usr/bin/say', ['-v', '?'], { timeout: 10000 }, (e, out) => {
    const seen = new Set()
    macList = String(out || '').split('\n').map(l => /^(.+?)\s+([a-z]{2}_[A-Z]{2})\s+#/.exec(l)).filter(Boolean)
      .map(m => ({ id: m[1].trim(), name: m[1].replace(/\s*\(.*$/, '').trim(), locale: m[2] }))
      .filter(v => /^en_/.test(v.locale) && !NOVELTY.test(v.id) && !seen.has(v.id) && seen.add(v.id))
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
    res(macList)
  }))
}
async function list() {
  const out = { mac: await macVoices(), eleven: { connected: false, voices: [] } }
  const st = await Eleven.status().catch(() => ({ connected: false }))
  if (st.connected) out.eleven = { connected: true, voices: await Eleven.voices().catch(() => []) }
  return out
}

const keyOf = (film, scene) => Doc.hash([Doc.sayable(scene.say), film.voice.kind, film.voice.id])
// Is the voice this scene has the one the film asks for now?
function current(film, scene) {
  const words = Doc.sayable(scene.say)
  if (film.voice.kind === 'none' || !words) return true
  const v = scene.voice
  if (!v || !v.file || !fs.existsSync(v.file)) return false
  // a line the person read stays theirs until the words change
  return v.kind === 'you' ? v.words === words : film.voice.kind !== 'you' && v.key === keyOf(film, scene)
}

// Level, and the silence either end off, whoever spoke: every line starts when it is
// placed and none is louder than the next.
async function settle(raw, out) {
  const cut = 'silenceremove=start_periods=1:start_threshold=-46dB:start_silence=0.04'
  await proc.run(proc.FFMPEG, ['-y', '-i', raw, '-af', `${cut},areverse,${cut},areverse,loudnorm=I=-16:TP=-1.5:LRA=9`, '-ar', '48000', '-ac', '1', '-c:a', 'aac', '-b:a', '160k', out])
  const meta = await proc.probeMeta(out)
  if (!(meta.duration > 0.15)) { try { fs.unlinkSync(out) } catch {} ; throw new Error('That came out silent.') }
  return +meta.duration.toFixed(2)
}

/** Speak one scene's line. Resolves with its voice, or null where it has nothing to say. */
async function speak(film, scene, dir) {
  const words = Doc.sayable(scene.say), { kind, id } = film.voice
  if (!words || kind === 'none') return null
  if (current(film, scene)) return scene.voice
  if (kind === 'you') return scene.voice && scene.voice.words === words ? scene.voice : null
  const key = keyOf(film, scene), out = path.join(dir, 'voice', `${scene.id}-${key}.m4a`)
  fs.mkdirSync(path.dirname(out), { recursive: true })
  if (!fs.existsSync(out)) {
    const raw = path.join(dir, 'voice', `.${scene.id}-${key}.${kind === 'mac' ? 'aiff' : 'mp3'}`)
    try {
      if (kind === 'mac') {
        const v = (await macVoices()).find(x => x.id === id) || (await macVoices())[0]
        const script = `${raw}.txt`
        fs.writeFileSync(script, words)          // a file, so no line is ever read as a flag
        try { await new Promise((ok, no) => execFile('/usr/bin/say', [...(v ? ['-v', v.id] : []), '-r', '178', '-f', script, '-o', raw], { timeout: 60000 }, e => (e ? no(new Error('This Mac could not speak that line.')) : ok()))) } finally { try { fs.unlinkSync(script) } catch {} }
      } else {
        const voices = id ? null : await Eleven.voices()
        await Eleven.speak({ text: words, voiceId: id || (voices[0] && voices[0].id), outPath: raw })
      }
      await settle(raw, out)
    } finally { try { fs.unlinkSync(raw) } catch {} }
  }
  return { file: out, seconds: +(await proc.probeMeta(out)).duration.toFixed(2), key, kind, words }
}

/** Keep a line the person read out loud. */
async function keep(scene, dir, bytes) {
  const words = Doc.sayable(scene.say), stem = `${scene.id}-you-${Date.now().toString(36)}`
  fs.mkdirSync(path.join(dir, 'voice'), { recursive: true })
  const raw = path.join(dir, 'voice', `.${stem}.webm`), out = path.join(dir, 'voice', `${stem}.m4a`)
  fs.writeFileSync(raw, bytes)
  try { return { file: out, seconds: await settle(raw, out), key: null, kind: 'you', words } } finally { try { fs.unlinkSync(raw) } catch {} }
}

/** The line as captions, on the voice's own clock: short phrases, broken where it breathes. */
function captions(scene, seconds, lead = 0) {
  // sentences that wait for what they are about, each up until it is read and a little after
  const own = Doc.cued(scene)
  if (own) return own.flatMap((c, i) => phrases(c.text, Math.min(c.need + 1.2, own[i + 1] ? own[i + 1].start - c.start : Infinity), c.start))
  return phrases(scene.say, seconds, lead)
}
function phrases(say, seconds, lead) {
  const words = Doc.sayable(say).split(' ').filter(Boolean)
  if (!words.length || !(seconds > 0)) return []
  const lines = []
  let cur = []
  words.forEach((w, i) => {
    cur.push(w)
    const stop = /[.!?:;]["')]?$/.test(w), pause = /,$/.test(w), left = words.length - i - 1
    if (stop || (pause && cur.length >= 4) || (cur.length >= 7 && left > 2) || cur.join(' ').length > 40) { lines.push(cur); cur = [] }
  })
  if (cur.length) lines.push(cur)
  // a word or two left over is never up there alone: the phrase it ends is shared out evenly
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1], b = lines[i]; if (b.length > 2 || /[.!?:;]["')]?$/.test(a[a.length - 1])) continue
    const all = [...a, ...b], len = l => l.join(' ').length; let cut = 1
    for (let k = 1; k < all.length; k++) if (Math.abs(len(all.slice(0, k)) - len(all.slice(k))) < Math.abs(len(all.slice(0, cut)) - len(all.slice(cut)))) cut = k
    if (len(all) <= 40) { lines.splice(i - 1, 2, all); i-- } else { lines[i - 1] = all.slice(0, cut); lines[i] = all.slice(cut) }
  }
  // letters stand in for time, and a full stop is a breath
  const weight = l => l.join('').length + l.length * 1.5 + (/[.!?:;]$/.test(l[l.length - 1]) ? 5 : /,$/.test(l[l.length - 1]) ? 2 : 0)
  const total = lines.reduce((n, l) => n + weight(l), 0)
  let t = lead
  return lines.map(l => { const d = seconds * weight(l) / total, c = { start: +t.toFixed(2), end: +(t + d - 0.03).toFixed(2), text: l.join(' ') }; t += d; return c })
}

module.exports = { list, macVoices, speak, keep, current, captions }
