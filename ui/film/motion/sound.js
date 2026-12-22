// Writing a film's score and putting it under the picture. Main-process module.
const fs = require('fs')
const path = require('path')
const { BrowserWindow } = require('electron')
const proc = require('../../../processor')

// How much is going on in each shot when the film does not say: a hook that holds back,
// a build, everything from the moment the product turns up, a breath, and the end.
function energies(shots) {
  const n = shots.length, first = Math.max(1, shots.findIndex(s => s.pieces))
  return shots.map((s, i) => (s.energy != null ? s.energy : i === n - 1 ? 1 : i < first ? (i ? 1 : 0.5) : i === first ? 1.6 : 3))
}

/** 48k stereo, exactly as long as the film, at the level the places people post it expect. */
async function write({ plan, shots, bpm, mood = 'bright', score = null, seed = 0, voice = null }, out) {
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: false, backgroundThrottling: false } })
  const raw = out.replace(/\.\w+$/, '.pcm')
  try {
    await win.loadFile(path.join(__dirname, 'score.html'))
    const e = energies(shots), f = { seconds: plan.seconds, bpm, mood, score, seed, cues: plan.cues, shots: plan.shots.map((s, i) => ({ start: s.start, dur: s.dur, energy: e[i] })) }
    fs.writeFileSync(raw, Buffer.from(await win.webContents.executeJavaScript(`score.compose(${JSON.stringify(f)})`), 'base64'))
  } finally { try { win.destroy() } catch {} }
  const pcm = ['-f', 's16le', '-ar', '48000', '-ac', '2', '-i', raw]
  let heard = ''
  await proc.run(proc.FFMPEG, ['-hide_banner', ...pcm, '-af', 'loudnorm=I=-14:TP=-1.2:LRA=11:print_format=json', '-f', 'null', '-'], l => { heard += l + '\n' })
  const m = /"input_i"\s*:\s*"(-?[\d.]+)"/.exec(heard), was = m ? +m[1] : -14
  const gain = Math.min(14, -14 - was)
  // Held at four times the rate, where a peak between two samples can be seen, and with room
  // for what the encoder adds: square waves came out of it a decibel hotter than they went in.
  await proc.run(proc.FFMPEG, ['-y', '-v', 'error', ...pcm, '-af', `volume=${gain.toFixed(2)}dB,aresample=192000,alimiter=limit=0.75:attack=2:release=60:level=0,aresample=48000`, '-c:a', 'pcm_s16le', out])
  try { fs.unlinkSync(raw) } catch {}
  // What the file will really play is what comes out of the encoder, so that is what is read
  const enc = out.replace(/\.\w+$/, '.enc.m4a'), low = out.replace(/\.\w+$/, '.low.wav')
  try {
    for (let i = 0; i < 3; i++) {
      let said = ''
      await proc.run(proc.FFMPEG, ['-y', '-v', 'error', '-i', out, ...AAC, '-b:a', '256k', enc])
      await proc.run(proc.FFMPEG, ['-hide_banner', '-nostats', '-i', enc, '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'], l => { said += l + '\n' })
      const over = +((/Peak:\s*(-?[\d.]+) dBFS/.exec(said) || [])[1] ?? -9) + 1
      if (!(over > 0)) break
      await proc.run(proc.FFMPEG, ['-y', '-v', 'error', '-i', out, '-af', `volume=${(-over - 0.15).toFixed(2)}dB`, '-c:a', 'pcm_s16le', low]); fs.renameSync(low, out)
    }
  } finally { for (const f of [enc, low]) try { fs.unlinkSync(f) } catch {} }
  return { file: out, was }
}
/** Lines spoken over the score, which drops under each of them and comes back after. In place. */
async function over(wav, lines) {
  const tmp = wav.replace(/\.\w+$/, '.said.wav'), n = lines.length
  const at = lines.map((l, i) => `[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(l.at * 1000)}:all=1,apad[v${i}]`).join(';')
  await proc.run(proc.FFMPEG, ['-y', '-v', 'error', '-i', wav, ...lines.flatMap(l => ['-i', l.file]), '-filter_complex',
    `${at};${lines.map((l, i) => `[v${i}]`).join('')}amix=inputs=${n}:normalize=0:duration=longest,volume=2.5dB,asplit[said][key];[0:a]volume=-5dB[bed];[bed][key]sidechaincompress=threshold=0.015:ratio=7:attack=60:release=650:makeup=1[low];[low][said]amix=inputs=2:normalize=0:duration=first,aresample=192000,alimiter=limit=0.75:attack=2:release=60:level=0,aresample=48000[out]`, '-map', '[out]', '-c:a', 'pcm_s16le', tmp])
  fs.renameSync(tmp, wav)
}
// Two of the encoder's tools invent noise where a band is quiet, and on a mix this full that
// came out as peaks five decibels over the limit it was given
const AAC = ['-c:a', 'aac', '-aac_pns', '0', '-aac_tns', '0']
/** Picture and sound as one file, the size of thing a person can post. */
async function join(files, wav, out, { seconds }) {
  const list = out.replace(/\.\w+$/, '.txt'), tmp = out.replace(/\.mp4$/, '.part.mp4')
  fs.writeFileSync(list, files.map(f => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'))
  try {
    await proc.run(proc.FFMPEG, ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-maxrate', '28M', '-bufsize', '40M', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', ...AAC, '-b:a', '256k', '-t', seconds.toFixed(3), '-movflags', '+faststart', tmp])
    fs.renameSync(tmp, out)
  } finally { try { fs.unlinkSync(list) } catch {} }
  return out
}
module.exports = { AAC, join, over, write, energies }
