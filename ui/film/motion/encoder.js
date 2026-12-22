// The shutter and the encoder, off the main thread so the app stays quick while a film
// draws. Exposures of one frame are averaged in light and not in the numbers a screen
// uses: a bright thing going past leaves the streak it would leave on film.
const { parentPort, workerData } = require('worker_threads')
const { spawn } = require('child_process')
const { ffmpeg, args, w, h } = workerData

const N = w * h * 4, lin = new Uint16Array(256), back = new Uint8Array(4096)
for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = Math.round((c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * 65535) }
for (let i = 0; i < 4096; i++) { const c = (i + 0.5) / 4096; back[i] = Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255) }
let sum = null, held = 0, err = '', last = null

const enc = spawn(ffmpeg, args, { stdio: ['pipe', 'ignore', 'pipe'] })
enc.stderr.on('data', d => { err = (err + d).slice(-4000) })
enc.stdin.on('error', () => {})
enc.on('error', e => parentPort.postMessage({ fail: e.message }))
enc.on('close', c => parentPort.postMessage(c ? { fail: err.trim().split('\n').pop() || 'The film could not be written.' } : { done: true }))
const put = b => { last = b; if (enc.stdin.write(b)) parentPort.postMessage({ took: 1 }); else enc.stdin.once('drain', () => parentPort.postMessage({ took: 1 })) }

parentPort.on('message', m => {
  if (m.kill) { enc.kill('SIGKILL'); return }
  if (m.end) { enc.stdin.end(); return }
  if (m.again) { put(last); return }
  const px = new Uint8Array(m.px.buffer, m.px.byteOffset, N)
  if (m.of === 1) { put(Buffer.from(px.buffer, px.byteOffset, N)); return }
  if (!sum) sum = new Uint32Array(N)
  if (!held) for (let i = 0; i < N; i += 4) { sum[i] = lin[px[i]]; sum[i + 1] = lin[px[i + 1]]; sum[i + 2] = lin[px[i + 2]] }
  else for (let i = 0; i < N; i += 4) { sum[i] += lin[px[i]]; sum[i + 1] += lin[px[i + 1]]; sum[i + 2] += lin[px[i + 2]] }
  if (++held < m.of) { parentPort.postMessage({ took: 1 }); return }
  const out = Buffer.allocUnsafe(N), k = 1 / (16 * m.of)
  for (let i = 0; i < N; i += 4) { out[i] = back[Math.min(4095, (sum[i] * k) | 0)]; out[i + 1] = back[Math.min(4095, (sum[i + 1] * k) | 0)]; out[i + 2] = back[Math.min(4095, (sum[i + 2] * k) | 0)]; out[i + 3] = 255 }
  held = 0; put(out)
})
