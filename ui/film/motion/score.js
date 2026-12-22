// The score. Every film's music is written for it: the beat the cuts land on, a build into
// the moment the product appears, the drop on that very frame, and an effect for each thing
// that is seen to happen, tuned to the chord playing under it. Nothing is a recording, so
// nothing needs a licence or a credit. Runs in a hidden page, faster than it plays.
;(() => {
  'use strict'
  const SR = 48000
  // Four ways a film can feel. Roots are MIDI numbers, chords are steps above them.
  const MOODS = {
    bright: { root: 53, chords: [[0, 4, 7, 11, 14], [9, 12, 16, 19, 23], [5, 9, 12, 16, 19], [7, 12, 14, 17, 21]], bass: [0, 9, 5, 7], scale: [0, 2, 4, 7, 9], swing: 0.06, tone: 2600, drum: 'house', motif: [0, 2, 4, 2, 7, 4, 9, 7] },
    warm: { root: 51, chords: [[0, 4, 7, 11, 14], [-3, 4, 7, 12, 14], [2, 5, 9, 12, 16], [-5, 2, 5, 9, 14]], bass: [0, -3, 2, -5], scale: [0, 2, 4, 7, 9], swing: 0.16, tone: 1500, drum: 'garage', motif: [0, 4, 7, 9, 7, 4, 2, 4] },
    deep: { root: 49, chords: [[0, 3, 7, 10, 14], [-4, 3, 7, 8, 12], [3, 7, 10, 14, 15], [-2, 2, 5, 10, 14]], bass: [0, -4, 3, -2], scale: [0, 3, 5, 7, 10], swing: 0.02, tone: 1700, drum: 'house', motif: [0, 7, 3, 7, 10, 7, 3, 0] },
    epic: { root: 50, chords: [[0, 7, 12, 15, 19], [-4, 3, 8, 12, 15], [3, 7, 10, 15, 19], [-2, 5, 10, 14, 17]], bass: [0, -4, 3, -2], scale: [0, 2, 3, 7, 8], swing: 0, tone: 2000, drum: 'half', motif: [0, 7, 12, 7, 3, 7, 10, 7] },
  }
  const hz = m => 440 * 2 ** ((m - 69) / 12)

  async function compose(f) {
    const m = MOODS[f.mood] || MOODS.bright, B = 60 / f.bpm, END = f.seconds, TAIL = 1.2
    const ac = new OfflineAudioContext(2, Math.ceil((END + TAIL) * SR), SR)
    let rs = 1234567 + (f.seed || 0) * 7919; const rnd = () => { rs = (rs * 1664525 + 1013904223) >>> 0; return rs / 4294967296 }
    const G = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g }
    const F = (type, fr, q, to) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = fr; x.Q.value = q; if (to) x.connect(to); return x }
    const P = (v, to) => { const p = ac.createStereoPanner(); p.pan.value = v; p.connect(to); return p }
    const noise = ac.createBuffer(2, SR * 4, SR); for (let c = 0; c < 2; c++) { const d = noise.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1 }

    // ── the desk
    const master = ac.createDynamicsCompressor(); master.threshold.value = -8; master.ratio.value = 2.2; master.attack.value = 0.006; master.release.value = 0.14; master.knee.value = 8
    const clip = ac.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 1.15; cv[i] = Math.tanh(x) / Math.tanh(1.15) } clip.curve = cv; clip.oversample = '4x'
    master.connect(clip); clip.connect(ac.destination)
    const air = ac.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 5200; air.gain.value = 3.5; air.connect(master)
    const drums = G(0.92, air), tuneIn = F('highpass', 170, 0.5, G(2.1, air)), tune = G(1, tuneIn), low = G(0.36, master), fx = G(0.95, air)
    const pump = G(1, tune), pumpLow = G(1, low)              // everything held leans away from the kick
    const hall = ac.createConvolver(); { const n = Math.floor(SR * 2.6), ir = ac.createBuffer(2, n, SR); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n, x = (rnd() * 2 - 1) * Math.pow(1 - t, 3.4) * (i < 900 ? i / 900 : 1); lp += (x - lp) * (0.62 - t * 0.5); d[i] = lp } } hall.buffer = ir }
    hall.connect(G(0.75, tune)); const wet = v => G(v, hall)
    const dl = ac.createDelay(2), dr = ac.createDelay(2); dl.delayTime.value = B * 0.75; dr.delayTime.value = B * 0.5; const fb = G(0.34), dtone = F('lowpass', 3400, 0.4); const mer = ac.createChannelMerger(2); dl.connect(mer, 0, 0); dl.connect(dr); dr.connect(mer, 0, 1); dr.connect(dtone); dtone.connect(fb); fb.connect(dl); mer.connect(G(0.5, pump)); const echo = v => G(v, dl)

    const env = (p, t, a, peak, d, end = 0.0001) => { p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + a); p.exponentialRampToValueAtTime(Math.max(1e-4, end), t + a + d) }
    const osc = (type, fr, t, d, to, det = 0) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = fr; o.detune.value = det; o.connect(to); o.start(Math.max(0, t)); o.stop(t + d); return o }
    const hiss = (t, d, to, at = rnd() * 3) => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(to); s.start(Math.max(0, t), at); s.stop(t + d); return s }

    // ── drums
    const kick = (t, v = 1) => { if (t < 0) return; const g = G(0, drums); env(g.gain, t, 0.002, v * 1.05, 0.3); const o = osc('sine', 150, t, 0.42, g); o.frequency.setValueAtTime(168, t); o.frequency.exponentialRampToValueAtTime(47, t + 0.09); const c = G(0, F('highpass', 1800, 0.5, drums)); env(c.gain, t, 0.001, 0.35 * v, 0.012); hiss(t, 0.03, c)
      for (const p of [pump.gain, pumpLow.gain]) { p.setValueAtTime(1, Math.max(0, t - 0.004)); p.linearRampToValueAtTime(p === pump.gain ? 0.42 : 0.18, t + 0.02); p.linearRampToValueAtTime(1, t + Math.min(B * 0.8, 0.3)) } }
    const clap = (t, v = 1) => { const b = F('bandpass', 1750, 0.8, drums), g = G(0, b); g.connect(wet(0.22)); for (const o of [0, 0.011, 0.021]) { g.gain.setValueAtTime(0.75 * v, t + o); g.gain.exponentialRampToValueAtTime(0.12 * v, t + o + 0.009) } g.gain.setValueAtTime(0.8 * v, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24); hiss(t, 0.3, g); const s = G(0, drums); env(s.gain, t + 0.02, 0.002, 0.28 * v, 0.09); osc('triangle', 196, t + 0.02, 0.12, s) }
    const hat = (t, v = 0.3, open = 0.045) => { const g = G(0, P(rnd() * 0.5 - 0.1, drums)); env(g.gain, t, 0.001, v, open); hiss(t, open + 0.05, F('highpass', 8200, 0.7, g)) }
    const tom = (t, n, v) => { const g = G(0, drums); env(g.gain, t, 0.002, v, 0.3); g.connect(wet(0.25)); const o = osc('sine', hz(n) * 1.7, t, 0.4, g); o.frequency.exponentialRampToValueAtTime(hz(n), t + 0.07) }

    // ── tune
    const pad = (t, d, notes, v) => { const lp = F('lowpass', 700, 0.6, pump); lp.connect(wet(0.5)); lp.frequency.setValueAtTime(520, t); lp.frequency.linearRampToValueAtTime(m.tone * 0.8, t + d * 0.6); lp.frequency.linearRampToValueAtTime(620, t + d); const g = G(0, lp); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.35, d * 0.3)); g.gain.setValueAtTime(v, t + d - 0.12); g.gain.linearRampToValueAtTime(0, t + d + 0.25)
      for (const n of notes) for (const x of [-9, 8]) osc('sawtooth', hz(m.root + n), t, d + 0.3, P(x / 11, g), x) }
    const stab = (t, notes, v, d = 0.28) => { const lp = F('lowpass', 400, 2.2, pump); lp.connect(wet(0.3)); lp.connect(echo(0.14)); lp.frequency.setValueAtTime(m.tone * 2.4, t); lp.frequency.exponentialRampToValueAtTime(420, t + d); const g = G(0, lp); env(g.gain, t, 0.004, v, d); for (const n of notes) for (const x of [-7, 7]) osc('sawtooth', hz(m.root + n), t, d + 0.1, P(x / 9, g), x) }
    const bell = (t, n, v, pan = 0, d = 0.5) => { const g = G(0, P(pan, pump)); env(g.gain, t, 0.002, v, d); g.connect(wet(0.35)); g.connect(echo(0.3)); const c = ac.createOscillator(), mo = ac.createOscillator(), mg = ac.createGain(), fr = hz(n); c.frequency.value = fr; mo.frequency.value = fr * 3.01; mg.gain.setValueAtTime(fr * 2.1, t); mg.gain.exponentialRampToValueAtTime(1, t + d * 0.5); mo.connect(mg); mg.connect(c.frequency); c.connect(g); c.start(t); mo.start(t); c.stop(t + d + 0.05); mo.stop(t + d + 0.05) }
    const bass = (t, n, d, v) => { const lp = F('lowpass', 900, 3, pumpLow); lp.frequency.setValueAtTime(1100, t); lp.frequency.exponentialRampToValueAtTime(170, t + d * 0.8); const g = G(0, lp); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.5, t + 0.008); g.gain.setValueAtTime(v * 0.5, t + d * 0.7); g.gain.linearRampToValueAtTime(0, t + d); osc('sawtooth', hz(n), t, d, g); const s = G(0, pumpLow); s.gain.setValueAtTime(0, t); s.gain.linearRampToValueAtTime(v * 0.75, t + 0.012); s.gain.setValueAtTime(v * 0.75, t + d * 0.75); s.gain.linearRampToValueAtTime(0, t + d); osc('sine', hz(n), t, d, s) }

    // ── things that happen
    const boom = (t, v = 1, long = 1.3) => { const g = G(0, fx); env(g.gain, t, 0.003, 0.95 * v, long); const o = osc('sine', 110, t, long + 0.1, g); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(33, t + 0.5); const n = G(0, F('lowpass', 2400, 0.3, fx)); env(n.gain, t, 0.002, 0.5 * v, 0.22); n.connect(wet(0.75 * v)); hiss(t, 0.5, n) }
    const whoosh = (t, d, v = 1, up = true, from = -0.7, to = 0.7) => { const p = ac.createStereoPanner(); p.pan.setValueAtTime(from, t); p.pan.linearRampToValueAtTime(to, t + d); p.connect(fx); p.connect(wet(0.25)); const b = F('bandpass', 500, 0.9, p), g = G(0, b); const a = d * 0.55; b.frequency.setValueAtTime(up ? 320 : 3400, t); b.frequency.exponentialRampToValueAtTime(up ? 4200 : 900, t + a); b.frequency.exponentialRampToValueAtTime(up ? 1100 : 260, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.85 * v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d); hiss(t, d + 0.02, g) }
    const riser = (t, d, v = 1) => { if (d < 0.3) return; const b = F('bandpass', 400, 1.6, fx), g = G(0, b); b.connect(wet(0.4)); b.frequency.setValueAtTime(380, t); b.frequency.exponentialRampToValueAtTime(7600, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * v, t + d * 0.97); g.gain.linearRampToValueAtTime(0, t + d); hiss(t, d, g); const o2 = G(0, F('lowpass', 3000, 0.5, fx)); o2.gain.setValueAtTime(0.0001, t); o2.gain.exponentialRampToValueAtTime(0.12 * v, t + d * 0.96); o2.gain.linearRampToValueAtTime(0, t + d); const o = osc('sawtooth', hz(m.root), t, d, o2); o.frequency.exponentialRampToValueAtTime(hz(m.root + 24), t + d) }
    const click = (t, v = 1) => { for (const [o, fr, a] of [[0, 2600, 0.9], [0.052, 3500, 0.5]]) { const b = F('bandpass', fr, 1.4, fx), g = G(0, b); env(g.gain, t + o, 0.0006, a * v, 0.016); hiss(t + o, 0.03, g); const s = G(0, fx); env(s.gain, t + o, 0.0008, 0.3 * a * v, 0.022); osc('sine', fr * 0.16, t + o, 0.04, s) } }
    const key = (t, v = 1, n = 0) => { const q = ((n * 7919) % 13) / 13, b = F('bandpass', 1500 + q * 1500, 1.1, P(q * 0.5 - 0.25, fx)), g = G(0, b); env(g.gain, t, 0.0008, (0.55 + q * 0.3) * v, 0.022); hiss(t, 0.04, g); const s = G(0, fx); env(s.gain, t, 0.001, 0.16 * v, 0.03); osc('triangle', 210 + q * 90, t, 0.05, s) }
    const near = (t, deg, oct) => { const c = m.chords[Math.floor(t / (B * 4) + 1e-6) % 4]; return m.root + 12 * oct + c[((deg % 5) + 5) % 5] }
    const tick = (t, v = 1, p = 0) => { const n = near(t, p, 2) + (p > 4 ? 12 : 0), g = G(0, P((p % 5) / 8 - 0.25, fx)); env(g.gain, t, 0.001, 0.32 * v, 0.13); g.connect(wet(0.2)); osc('triangle', hz(n), t, 0.16, g); osc('sine', hz(n) * 2.76, t, 0.05, G(0.4, g)) }
    const pop = (t, v = 1) => { const g = G(0, fx); env(g.gain, t, 0.002, 0.6 * v, 0.1); g.connect(wet(0.15)); const o = osc('sine', 320, t, 0.14, g); o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(980, t + 0.06) }
    const glass = (t, v = 1) => { [0, 2, 4, 1, 3].forEach((d, i) => bell(t + i * 0.045, near(t, d, 3), 0.075 * v, i / 3 - 0.6, 0.9)) }

    // ── what plays when: each shot has an energy, 0 still to 3 all of it
    const shots = f.shots.map(s => ({ ...s })), at = t => { let r = shots[0]; for (const s of shots) if (s.start <= t + 1e-6) r = s; return r }
    const S16 = B / 4, n16 = Math.round(END / S16), last = shots[shots.length - 1]
    for (let i = 0; i < n16; i++) {
      const sw = i % 2 ? m.swing * S16 * 2 : 0, t = i * S16 + sw, k = i % 16, s = at(i * S16), e = s.energy, bar = Math.floor(i / 16), c = m.chords[bar % 4]
      const next = shots[shots.indexOf(s) + 1], left = s.start + s.dur - i * S16, drop = next && next.energy > e + 0.9
      if (s === last) continue
      if (drop && left <= B + 1e-6) continue                   // a breath before it lands
      const half = m.drum === 'half'
      if (e >= 2 ? (half ? k === 0 || k === 10 || (e >= 3 && k === 7) : m.drum === 'garage' ? k === 0 || k === 10 || (e >= 3 && (k === 3 || k === 6)) : k % 4 === 0) : e >= 1 ? k === 0 || (half ? 0 : k === 8) : 0) kick(t, e >= 3 ? 1 : 0.78)
      if (e >= 2 && (half ? k === 8 : k === 4 || k === 12)) clap(t, e >= 3 ? 0.9 : 0.6)
      if (e >= 2 && k % 4 === 2) hat(t, 0.26, 0.11); else if (e >= 3 || (e >= 2 && i % 2 === 0)) hat(t, k % 2 ? 0.08 : 0.13)
      if (e >= 1 && e < 2 && k % 4 === 2) hat(t, 0.09)
      if (half && e >= 2 && k >= 13 && bar % 2) tom(t, m.root - 12 + (15 - k) * 3, 0.5)
      const root = m.root - 24 + m.bass[bar % 4], up = root < 28 ? root + 12 : root
      if (e >= 2 && (m.drum === 'house' ? [2, 6, 7, 10, 14, 15] : [0, 3, 6, 10, 11, 14]).includes(k)) bass(t, k === 7 || k === 15 || k === 11 ? up + 12 : up, S16 * (k % 4 === 2 ? 1.7 : 0.9), e >= 3 ? 0.85 : 0.62)
      if (e >= 1 && e < 2 && k % 8 === 0) bass(t, up, B * 1.7, 0.42)
      if (e >= 2 && [0, 3, 6, 11, 14].includes(k)) stab(t, c.slice(0, 4), e >= 3 ? 0.085 : 0.05, k === 0 ? 0.42 : 0.2)
      if (e >= 1 && (e >= 3 || i % 2 === 0)) { const d = m.motif[(i + (bar % 2 ? 3 : 0)) % 8]; bell(t, m.root + 12 + c[d % 5] + (d > 4 ? 12 : 0), (e >= 3 ? 0.07 : e >= 2 ? 0.055 : 0.04) * (k % 4 ? 0.75 : 1), Math.sin(i * 1.3) * 0.5, 0.3) }
    }
    for (let bar = 0; bar * B * 4 < last.start; bar++) { const t = bar * B * 4, d = Math.min(B * 4, last.start - t); pad(t, d, m.chords[bar % 4].slice(0, 5), at(t).energy >= 2 ? 0.03 : 0.042) }
    shots.forEach((s, i) => { const p = shots[i - 1]; if (!p) return
      if (s.energy > p.energy + 0.9) { riser(Math.max(0, s.start - Math.min(p.dur, B * 6)), Math.min(p.dur, B * 6, s.start), 0.95); boom(s.start, 1, 1.6); hat(s.start, 0.4, 1.3) } else if (s.energy >= 2 && s !== last) hat(s.start, 0.22, 0.8) })
    // the end lands on the home chord and rings
    { const t = last.start, c = m.chords[0]; boom(t, 0.95, 2); pad(t, Math.max(1.2, last.dur - 0.7), c, 0.05); stab(t, c, 0.1, 0.9); [0, 2, 4, 3, 1, 4].forEach((d, i) => bell(t + B * (0.5 + i * 0.5), m.root + 12 + c[d], 0.075, i / 4 - 0.6, 1.4)); osc('sine', hz(m.root - 12), t, last.dur, (() => { const g = G(0, low); env(g.gain, t, 0.01, 0.42, last.dur - 0.1); return g })()) }

    for (const q of f.cues) {
      const t = q.t, v = q.gain ?? 1; if (t < 0 || t > END) continue
      if (q.name === 'click') click(t, 0.95 * v); else if (q.name === 'key') key(t, 0.62 * v, q.n || 0); else if (q.name === 'tick') tick(t, v, q.pitch || 0); else if (q.name === 'pop') pop(t, v); else if (q.name === 'whoosh') whoosh(t, 0.42, 0.5 * v, true, rnd() > 0.5 ? -0.8 : 0.8, 0); else if (q.name === 'hit') boom(t, 0.62 * v, 0.7); else if (q.name === 'shine') glass(t, v); else if (q.name === 'riser') riser(Math.max(0, t - (q.dur || B * 4)), q.dur || B * 4, v)
      else if (q.name === 'turn') { const d = q.dur; if (q.kind === 'become' || q.kind === 'iris') { whoosh(t - 0.05, d * 1.05, 0.62); boom(t + d * 0.72, 0.42, 0.6) } else if (q.kind === 'dive') { whoosh(t - 0.08, d * 1.15, 0.95); boom(t + d * 0.5, 0.65, 0.9) } else if (q.kind === 'pull') whoosh(t - 0.05, d * 1.1, 0.75, false); else if (q.kind === 'flare') { whoosh(t, d, 0.35); glass(t + d * 0.3, 1) } else if (q.kind === 'push' || q.kind === 'wipe') whoosh(t - 0.04, d * 0.9, 0.7, true, 0.8, -0.8); else whoosh(t, d, 0.3) }
    }
    const buf = await ac.startRendering(), n = buf.length, L = buf.getChannelData(0), Rr = buf.getChannelData(1), out = new Int16Array(n * 2), fade = Math.floor(0.9 * SR), stop = Math.floor(END * SR)
    let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); const g = peak ? 0.89 / peak : 1
    for (let i = 0; i < Math.min(n, stop); i++) { const e = i > stop - fade ? Math.pow((stop - i) / fade, 1.5) : 1; out[i * 2] = Math.round(L[i] * g * e * 32767); out[i * 2 + 1] = Math.round(Rr[i] * g * e * 32767) }
    const bytes = new Uint8Array(out.buffer, 0, stop * 4); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768))
    return btoa(s)
  }
  window.score = { compose, moods: Object.keys(MOODS) }
})()
