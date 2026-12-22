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
  // A film can also say what its own band is: a key and a run of chords, who plays them, how
  // the drums are struck, and what a click or a turn sounds like. A mood is only the band
  // Fetch falls back on when nobody has said.
  const MODES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], harmonic: [0, 2, 3, 5, 7, 8, 11] }
  const NOTES = { C: 48, 'C#': 49, Db: 49, D: 50, 'D#': 51, Eb: 51, E: 52, F: 53, 'F#': 54, Gb: 54, G: 55, 'G#': 44, Ab: 44, A: 45, 'A#': 46, Bb: 46, B: 47 }
  // Who hits what on each sixteenth, quiet (1), going (2) and full (3). x is a hit, o a soft one.
  const KITS = {
    brush: { snare: 'brush', hat: 'shaker', kick: 'soft', 1: { h: 'o.o.o.o.o.o.o.o.' }, 2: { k: 'x.......x.o.....', s: '....x.......x...', h: 'x.oox.oox.oox.oo' }, 3: { k: 'x.....o.x.o.....', s: '....x..o.o..x..o', h: 'xooxxooxxooxxoox' } },
    march: { snare: 'snare', hat: 'none', kick: 'drum', 1: { k: 'x.......o.......' }, 2: { k: 'x.......x.......', s: '....x.o.....x.oo' }, 3: { k: 'x.....x.x.....x.', s: 'x.oox.oox.oox.xx' } },
    clock: { snare: 'block', hat: 'tock', kick: 'soft', 1: { h: 'x...o...x...o...' }, 2: { h: 'x.o.o.o.x.o.o.o.', s: '......x.......x.' }, 3: { k: 'x.......x.......', h: 'x.o.o.o.x.o.o.o.', s: '...x..x...x..x..' } },
    hands: { snare: 'clap', hat: 'snap', kick: 'stomp', 1: { h: '....o.......o...' }, 2: { k: 'x.x.....x.x.....', s: '....x.......x...' }, 3: { k: 'x.x.....x.x...o.', s: '....x.......x...', h: 'o.o.o.o.o.o.o.oo' } },
    electro: { snare: 'snap', hat: 'tight', kick: 'long', 1: { h: 'o...o...o...o...' }, 2: { k: 'x.........x.....', s: '........x.......', h: 'o.o.o.o.o.o.o.o.' }, 3: { k: 'x.....x...x..x..', s: '........x.......', h: 'o.oxo.o.o.oxoooo' } },
    chip: { snare: 'burst', hat: 'blip', kick: 'drop', 1: { h: 'o...o...o...o...' }, 2: { k: 'x.......x.......', s: '....x.......x...', h: 'o.o.o.o.o.o.o.o.' }, 3: { k: 'x..x..x.x..x..x.', s: '....x.......x.xx', h: 'oooooooooooooooo' } },
    breaks: { snare: 'snare', hat: 'tight', kick: 'drum', 1: { h: 'o...o...o...o...' }, 2: { k: 'x.x.......x.....', s: '....x..o....x...', h: 'x.x.x.x.x.x.x.x.' }, 3: { k: 'x.x.......xx....', s: '....x..o.o..x..o', h: 'x.x.x.x.x.x.x.xx' } },
    pulse: { snare: 'none', hat: 'none', kick: 'heart', 1: { k: 'x..o............' }, 2: { k: 'x..o....x..o....' }, 3: { k: 'x..ox..ox..ox..o' } },
    none: {},
  }
  const BAND = { harmony: ['synth', 'piano', 'strings', 'organ', 'guitar', 'choir', 'chip', 'none'], lead: ['bell', 'marimba', 'pluck', 'whistle', 'chip', 'piano', 'none'], bass: ['synth', 'sub', 'upright', 'chip', 'drone', 'none'], kit: ['house', 'garage', 'half', ...Object.keys(KITS)], effects: ['cinema', 'soft', 'paper', 'machine', 'chip', 'none'], ending: ['ring', 'stop', 'fade', 'button'], arrival: ['drop', 'swell', 'plain'] }
  function band(f) {
    const base = MOODS[f.mood] || MOODS.bright, q = f.score || {}, scale = MODES[q.mode] || null
    const m = { ...base, harmony: 'synth', lead: 'bell', bassBy: 'synth', kit: base.drum, effects: 'cinema', ending: 'ring', arrival: 'drop', space: 0.75, hold: 1, line: null }
    for (const k of ['harmony', 'lead', 'kit', 'effects', 'ending', 'arrival']) if (BAND[k].includes(q[k])) m[k] = q[k]
    if (BAND.bass.includes(q.bass)) m.bassBy = q.bass
    if (q.swing != null) m.swing = q.swing; if (q.space != null) m.space = q.space * 1.3; if (q.bright != null) m.tone = 700 * 2 ** (q.bright * 2.6)
    if (['house', 'garage', 'half'].includes(m.kit)) m.drum = m.kit
    if (NOTES[q.key] != null) m.root = NOTES[q.key]
    if (scale || (q.chords && q.chords.length)) {
      const sc = scale || (/deep|epic/.test(f.mood) ? MODES.minor : MODES.major), st = i => sc[((i % 7) + 7) % 7] + 12 * Math.floor(i / 7), list = (q.chords && q.chords.length ? q.chords : [1, 6, 4, 5]).map(n => n - 1)
      const shape = { triad: [0, 2, 4, 7, 9], seventh: [0, 2, 4, 6, 8], open: [0, 4, 7, 9, 11], cluster: [0, 1, 4, 5, 8], fifths: [0, 4, 7, 11, 14] }[q.voicing] || [0, 2, 4, 6, 8]
      m.chords = list.map(d => shape.map(x => st(d + x) - (st(d) > 6 ? 12 : 0))); m.bass = list.map(d => { const v = st(d); return v > 6 ? v - 12 : v })
    }
    if (Array.isArray(q.tune) && q.tune.length) m.line = q.tune
    m.hold = q.hold || 1
    return m
  }
  const hz = m => 440 * 2 ** ((m - 69) / 12)

  async function compose(f) {
    const m = band(f), N = m.chords.length, B = 60 / f.bpm, END = f.seconds, TAIL = 1.2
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
    hall.connect(G(m.space, tune)); const wet = v => G(v, hall)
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

    // ── the rest of the band
    const strung = new Map()
    // a string, plucked: a burst of noise going round a loop one wavelength long
    const string = (n, bright) => { const id = n + ':' + bright; if (strung.has(id)) return strung.get(id); const per = SR / hz(n), len = Math.floor(SR * 1.8), b = ac.createBuffer(1, len, SR), d = b.getChannelData(0), z = Math.floor(per), fr = per - z; let l = 0; const ring = new Float32Array(z + 1); for (let i = 0; i <= z; i++) { const x = rnd() * 2 - 1; l += (x - l) * bright; ring[i] = l } let w = 0, last = 0; for (let i = 0; i < len; i++) { const a = ring[w % (z + 1)], c = ring[(w + 1) % (z + 1)], v = a * (1 - fr) + c * fr, y = (v + last) * 0.4985; last = v; ring[w % (z + 1)] = y; d[i] = a; w++ } strung.set(id, b); return b }
    const pluck = (t, n, v, pan = 0, bright = 0.5, to = pump) => { const g = G(0, P(pan, to)); g.gain.setValueAtTime(v, Math.max(0, t)); g.gain.exponentialRampToValueAtTime(1e-4, t + 1.7); if (to === pump) g.connect(wet(0.2)); const o = ac.createBufferSource(); o.buffer = string(n, bright); o.connect(g); o.start(Math.max(0, t)); o.stop(t + 1.75) }
    const piano = (t, n, v, d = 1.4, pan = 0) => { const f0 = hz(n), g = G(1, P(pan, pump)); g.connect(wet(0.22)); [1, 0.55, 0.32, 0.2, 0.1, 0.06].forEach((a, i) => { const h = i + 1, q = G(0, g); env(q.gain, t, 0.003, v * a, d * (1.3 - i * 0.17)); osc('sine', f0 * h * Math.sqrt(1 + 0.0004 * h * h), t, d * 1.4 + 0.1, q, (i % 2 ? 2 : -2)) }); const k = G(0, F('bandpass', 1200, 0.8, g)); env(k.gain, t, 0.001, v * 0.5, 0.03); hiss(t, 0.05, k) }
    const bow = (t, d, notes, v, bite = 0.16) => { const lp = F('lowpass', m.tone * 1.1, 0.4, pump); lp.connect(wet(0.45)); const g = G(0, lp); g.gain.setValueAtTime(0.0001, Math.max(0, t)); g.gain.linearRampToValueAtTime(v, t + Math.min(bite, d * 0.5)); g.gain.setValueAtTime(v, t + d * 0.75); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.08); const lfo = ac.createOscillator(), lg = G(5); lfo.frequency.value = 5.3; lfo.connect(lg); lfo.start(Math.max(0, t)); lfo.stop(t + d + 0.1); for (const n of notes) for (const x of [-6, 5, 12]) lg.connect(osc('sawtooth', hz(n), t, d + 0.1, P(x / 14, g), x).detune) }
    const organ = (t, d, notes, v) => { const g = G(0, pump); g.connect(wet(0.25)); g.gain.setValueAtTime(0.0001, Math.max(0, t)); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.setValueAtTime(v, t + d - 0.04); g.gain.linearRampToValueAtTime(0.0001, t + d); for (const n of notes) [[0.5, 0.7], [1, 1], [2, 0.5], [3, 0.3], [4, 0.16]].forEach(([h, a]) => osc('sine', hz(n) * h, t, d + 0.05, G(a, g))) }
    const sing = (t, d, notes, v) => { const o = G(0); o.gain.setValueAtTime(0.0001, Math.max(0, t)); o.gain.linearRampToValueAtTime(v, t + d * 0.35); o.gain.linearRampToValueAtTime(0.0001, t + d + 0.25); for (const [fr, q, a] of [[620, 6, 1], [1080, 9, 0.6], [2550, 10, 0.25]]) { const b = F('bandpass', fr, q, G(a * 2.4, pump)); b.connect(wet(0.8)); o.connect(b) } for (const n of notes) for (const x of [-11, 3, 9]) osc('sawtooth', hz(n), t, d + 0.3, o, x) }
    const chip = (t, n, v, d = 0.12, type = 'square', to = pump) => { const g = G(0, to); g.gain.setValueAtTime(v, Math.max(0, t)); g.gain.setValueAtTime(v * 0.62, t + d * 0.45); g.gain.setValueAtTime(0, t + d); osc(type, hz(n), t, d + 0.01, g) }
    const marimba = (t, n, v, pan = 0) => { const g = G(0, P(pan, pump)); env(g.gain, t, 0.002, v, 0.38); g.connect(wet(0.2)); osc('sine', hz(n), t, 0.45, g); const h = G(0, g); env(h.gain, t, 0.001, 0.4, 0.06); osc('sine', hz(n) * 3.93, t, 0.1, h) }
    const whistle = (t, n, v, d) => { const g = G(0, pump); g.connect(wet(0.4)); g.gain.setValueAtTime(0.0001, Math.max(0, t)); g.gain.linearRampToValueAtTime(v, t + 0.05); g.gain.setValueAtTime(v, t + d * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + d); const o = osc('sine', hz(n), t, d + 0.05, g), l = ac.createOscillator(), lg = G(hz(n) * 0.012, o.frequency); l.frequency.value = 5.6; l.connect(lg); l.start(Math.max(0, t)); l.stop(t + d + 0.05); const a = G(0.05 * v, F('bandpass', hz(n) * 2, 3, pump)); hiss(t, d, a) }
    // chords, each in the way its own player would take them
    const harmony = (t, k, e, c, len) => { const L = m.root, v = e >= 3 ? 1 : 0.7
      if (m.harmony === 'synth') { if (e >= 2 && [0, 3, 6, 11, 14].includes(k)) stab(t, c.slice(0, 4), e >= 3 ? 0.085 : 0.05, k === 0 ? 0.42 : 0.2) }
      else if (m.harmony === 'piano') { if (e < 1 ? k === 0 : e < 2 ? k % 8 === 0 : [0, 3, 6, 8, 11, 14].includes(k)) (k % 8 && e >= 2 ? c.slice(1, 4) : c.slice(0, 4)).forEach((n, i) => piano(t + i * 0.008, L + n, 0.15 * v * (k % 8 ? 0.6 : 1), e >= 2 ? 0.8 : 2.2, i / 5 - 0.3)) }
      else if (m.harmony === 'strings') { if (e >= 2 && k % 2 === 0) bow(t, S16 * 1.5, [L + c[[0, 1, 2, 1][(k / 2) % 4]], L + c[0] + 12], 0.05 * v * (k % 8 ? 0.75 : 1), 0.02) }
      else if (m.harmony === 'organ') { if (e >= 1 && (e >= 2 ? [0, 4, 6, 10, 12].includes(k) : k === 0)) organ(t, e >= 2 ? S16 * 1.8 : B * 3, c.slice(0, 3).map(n => L + n), 0.05 * v) }
      else if (m.harmony === 'guitar') { if (e >= 0.4 && (e >= 2 ? k % 2 === 0 || k === 7 || k === 15 : k % 4 === 0)) { const o = [0, 2, 3, 1, 4, 2, 3, 1]; pluck(t, L + c[o[Math.floor(k / (e >= 2 ? 2 : 4)) % 8]], 0.34 * v, ((k * 3) % 7) / 7 - 0.4, 0.42) } }
      else if (m.harmony === 'chip') { if (e >= 1) for (let a = 0; a < 3; a++) chip(t + a * S16 / 3, L + c[a] + 12, (e >= 2 ? 0.045 : 0.026), S16 / 3.2) } }
    const lead = (t, n, v, i, k, e) => { const pan = Math.sin(i * 1.3) * 0.5
      if (m.lead === 'bell') bell(t, n, v, pan, 0.3); else if (m.lead === 'marimba') marimba(t, n, v * 3, pan); else if (m.lead === 'pluck') pluck(t, n, v * 4, pan, 0.8); else if (m.lead === 'piano') piano(t, n, v * 2.1, 0.9, pan)
      else if (m.lead === 'chip') chip(t, n, v * 0.85, S16 * 0.85); else if (m.lead === 'whistle' && k % 4 === 0) whistle(t, n, v * 1.7, B * 0.9) }
    const lowEnd = (t, n, k, e, bar) => { const v = e >= 3 ? 0.85 : 0.62
      if (m.bassBy === 'sub') { if (k === 0 || (e >= 2 && k === 10)) { const g = G(0, low); env(g.gain, t, 0.012, v * 1.1, B * 1.6); osc('sine', hz(n), t, B * 1.9, g) } }
      else if (m.bassBy === 'upright') { if (e >= 1 && (e >= 2 ? k % 4 === 0 || k === 14 : k % 8 === 0)) { const w = n + 12 + [0, 7, 12, 7][Math.floor(k / 4)] - (k % 4 ? 5 : 0); pluck(t, w, 1.5 * v, 0, 0.16, low); const g = G(0, low); env(g.gain, t, 0.006, v * 0.75, 0.3); osc('sine', hz(w), t, 0.4, g) } }
      else if (m.bassBy === 'chip') { if (e >= 1 && (e >= 2 ? k % 2 === 0 : k % 4 === 0)) chip(t, n + (k % 8 === 6 ? 24 : 12), v * 0.95, S16 * 1.3, 'triangle', low) }
      else if (m.bassBy === 'drone') { if (k === 0) { const g = G(0, low), lp = F('lowpass', 260, 1.2, g); g.gain.setValueAtTime(0.0001, Math.max(0, t)); g.gain.linearRampToValueAtTime(v * 0.7, t + B); g.gain.linearRampToValueAtTime(0.0001, t + B * 4.3); osc('sawtooth', hz(n), t, B * 4.4, lp, -5); osc('sawtooth', hz(n), t, B * 4.4, lp, 6) } } }
    // the drums that are not a dance floor's
    const hits = { kick: (t, v) => { if (m.kitBy.kick === 'long') { const g = G(0, drums); env(g.gain, t, 0.003, v, 0.75); const o = osc('sine', 120, t, 0.9, g); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(43, t + 0.1) } else if (m.kitBy.kick === 'drop') { const g = G(0, drums); env(g.gain, t, 0.001, v * 0.7, 0.11); const o = osc('square', 220, t, 0.13, g); o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.1) } else if (m.kitBy.kick === 'heart') { const g = G(0, drums); env(g.gain, t, 0.012, v * 1.1, 0.22); osc('sine', 52, t, 0.3, g); osc('sine', 104, t, 0.2, G(0.2, g)) } else if (m.kitBy.kick === 'stomp') { const g = G(0, drums); g.connect(wet(0.2)); env(g.gain, t, 0.002, v, 0.2); const o = osc('sine', 90, t, 0.3, g); o.frequency.exponentialRampToValueAtTime(50, t + 0.12); const n = G(0, F('lowpass', 500, 0.7, drums)); env(n.gain, t, 0.002, v * 1.3, 0.09); hiss(t, 0.12, n) } else { const g = G(0, drums); env(g.gain, t, 0.004, v * (m.kitBy.kick === 'soft' ? 0.6 : 0.95), 0.2); const o = osc('sine', 100, t, 0.3, g); o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(54, t + 0.07) } },
      snare: (t, v) => { const by = m.kitBy.snare; if (by === 'clap') return clap(t, v); const g = G(0, drums); g.connect(wet(0.14))
        if (by === 'brush') { const b = F('bandpass', 3200, 0.5, g); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32 * v, t + 0.035); g.gain.exponentialRampToValueAtTime(1e-4, t + 0.2); hiss(t, 0.24, b) } else if (by === 'block') { env(g.gain, t, 0.001, 0.4 * v, 0.07); osc('sine', 980, t, 0.1, g); osc('sine', 1490, t, 0.05, G(0.5, g)) } else if (by === 'burst') { env(g.gain, t, 0.001, 0.36 * v, 0.09); hiss(t, 0.1, F('highpass', 900, 0.5, g)) } else if (by === 'snap') { env(g.gain, t, 0.001, 0.8 * v, 0.07); hiss(t, 0.09, F('bandpass', 2300, 2.4, g)) } else if (by === 'snare') { env(g.gain, t, 0.001, 0.52 * v, 0.14); hiss(t, 0.16, F('highpass', 1400, 0.6, g)); osc('triangle', 190, t, 0.09, G(0.7, g)) } },
      hat: (t, v) => { const by = m.kitBy.hat; if (by === 'tight') return hat(t, 0.16 * v, 0.03); const g = G(0, P(((t * 8) % 2) / 4 - 0.25, drums))
        if (by === 'shaker') { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.1 * v, t + 0.03); g.gain.exponentialRampToValueAtTime(1e-4, t + 0.075); hiss(t, 0.09, F('bandpass', 6200, 0.8, g)) } else if (by === 'tock') { env(g.gain, t, 0.0006, 0.22 * v, 0.03); osc('triangle', v > 0.7 ? 2100 : 1700, t, 0.05, g); hiss(t, 0.02, F('bandpass', 4200, 3, G(0.8, g))) } else if (by === 'snap') { env(g.gain, t, 0.001, 0.4 * v, 0.045); hiss(t, 0.06, F('bandpass', 2700, 3.5, g)) } else if (by === 'blip') { env(g.gain, t, 0.0005, 0.12 * v, 0.02); hiss(t, 0.03, F('highpass', 6000, 0.5, g)) } } }
    m.kitBy = KITS[m.kit] || {}
    const drumsAt = (t, k, e) => { const q = m.kitBy[e >= 3 ? 3 : e >= 2 ? 2 : e >= 1 ? 1 : 0]; if (!q) return; const hit = (row, f) => { const x = row && row[k]; if (x === 'x') f(t, e >= 3 ? 1 : 0.8); else if (x === 'o') f(t, 0.42) }; hit(q.k, hits.kick); hit(q.s, hits.snare); hit(q.h, hits.hat) }

    // ── things that happen
    const boom = (t, v = 1, long = 1.3) => { const g = G(0, fx); env(g.gain, t, 0.003, 0.95 * v, long); const o = osc('sine', 110, t, long + 0.1, g); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(33, t + 0.5); const n = G(0, F('lowpass', 2400, 0.3, fx)); env(n.gain, t, 0.002, 0.5 * v, 0.22); n.connect(wet(0.75 * v)); hiss(t, 0.5, n) }
    const whoosh = (t, d, v = 1, up = true, from = -0.7, to = 0.7) => { const p = ac.createStereoPanner(); p.pan.setValueAtTime(from, t); p.pan.linearRampToValueAtTime(to, t + d); p.connect(fx); p.connect(wet(0.25)); const b = F('bandpass', 500, 0.9, p), g = G(0, b); const a = d * 0.55; b.frequency.setValueAtTime(up ? 320 : 3400, t); b.frequency.exponentialRampToValueAtTime(up ? 4200 : 900, t + a); b.frequency.exponentialRampToValueAtTime(up ? 1100 : 260, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.85 * v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d); hiss(t, d + 0.02, g) }
    const riser = (t, d, v = 1) => { if (d < 0.3) return; const b = F('bandpass', 400, 1.6, fx), g = G(0, b); b.connect(wet(0.4)); b.frequency.setValueAtTime(380, t); b.frequency.exponentialRampToValueAtTime(7600, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * v, t + d * 0.97); g.gain.linearRampToValueAtTime(0, t + d); hiss(t, d, g); const o2 = G(0, F('lowpass', 3000, 0.5, fx)); o2.gain.setValueAtTime(0.0001, t); o2.gain.exponentialRampToValueAtTime(0.12 * v, t + d * 0.96); o2.gain.linearRampToValueAtTime(0, t + d); const o = osc('sawtooth', hz(m.root), t, d, o2); o.frequency.exponentialRampToValueAtTime(hz(m.root + 24), t + d) }
    const click = (t, v = 1) => { for (const [o, fr, a] of [[0, 2600, 0.9], [0.052, 3500, 0.5]]) { const b = F('bandpass', fr, 1.4, fx), g = G(0, b); env(g.gain, t + o, 0.0006, a * v, 0.016); hiss(t + o, 0.03, g); const s = G(0, fx); env(s.gain, t + o, 0.0008, 0.3 * a * v, 0.022); osc('sine', fr * 0.16, t + o, 0.04, s) } }
    const key = (t, v = 1, n = 0) => { const q = ((n * 7919) % 13) / 13, b = F('bandpass', 1500 + q * 1500, 1.1, P(q * 0.5 - 0.25, fx)), g = G(0, b); env(g.gain, t, 0.0008, (0.55 + q * 0.3) * v, 0.022); hiss(t, 0.04, g); const s = G(0, fx); env(s.gain, t, 0.001, 0.16 * v, 0.03); osc('triangle', 210 + q * 90, t, 0.05, s) }
    const near = (t, deg, oct) => { const c = m.chords[Math.floor(t / (B * 4 * m.hold) + 1e-6) % N]; return m.root + 12 * oct + c[((deg % 5) + 5) % 5] }
    const tick = (t, v = 1, p = 0) => { const n = near(t, p, 2) + (p > 4 ? 12 : 0), g = G(0, P((p % 5) / 8 - 0.25, fx)); env(g.gain, t, 0.001, 0.32 * v, 0.13); g.connect(wet(0.2)); osc('triangle', hz(n), t, 0.16, g); osc('sine', hz(n) * 2.76, t, 0.05, G(0.4, g)) }
    const pop = (t, v = 1) => { const g = G(0, fx); env(g.gain, t, 0.002, 0.6 * v, 0.1); g.connect(wet(0.15)); const o = osc('sine', 320, t, 0.14, g); o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(980, t + 0.06) }
    const glass = (t, v = 1) => { [0, 2, 4, 1, 3].forEach((d, i) => bell(t + i * 0.045, near(t, d, 3), 0.075 * v, i / 3 - 0.6, 0.9)) }

    // What a press, a key or a turn sounds like belongs to the film too: a cinema, a desk of
    // paper, a machine with relays, a cartridge.
    const rub = (t, d, fr, v, up) => { const b = F('bandpass', fr, 0.9, fx), g = G(0, b); b.frequency.setValueAtTime(fr, t); b.frequency.linearRampToValueAtTime(fr * (up ? 1.7 : 0.6), t + d); const n = 5; g.gain.setValueAtTime(0.0001, t); for (let i = 0; i < n; i++) g.gain.linearRampToValueAtTime(v * (0.35 + rnd() * 0.65), t + d * (i + 0.6) / n); g.gain.linearRampToValueAtTime(0.0001, t + d); hiss(t, d + 0.02, g) }
    const thud = (t, v, fr = 95, d = 0.16) => { const g = G(0, fx); g.connect(wet(0.1)); env(g.gain, t, 0.002, v, d); const o = osc('sine', fr, t, d + 0.1, g); o.frequency.exponentialRampToValueAtTime(fr * 0.55, t + d); const n = G(0, F('lowpass', 900, 0.6, fx)); env(n.gain, t, 0.001, v * 0.8, 0.05); hiss(t, 0.08, n) }
    const clank = (t, v, fr = 620) => { const g = G(0, fx); g.connect(wet(0.12)); env(g.gain, t, 0.0008, v * 0.4, 0.09); for (const h of [1, 1.52, 2.31, 3.7]) osc('square', fr * h, t, 0.12, G(0.22 / h, g)); thud(t, v * 0.5, 130, 0.07) }
    const blips = (t, notes, v, gap = 0.045) => notes.forEach((n, i) => chip(t + i * gap, n, v * 0.16, gap * 0.95, 'square', fx))
    const FX = {
      cinema: { click, key, tick, pop, shine: glass, whoosh: (t, v) => whoosh(t, 0.42, 0.5 * v, true, rnd() > 0.5 ? -0.8 : 0.8, 0), hit: boom, riser,
        turn: (t, d, k) => { if (k === 'become' || k === 'iris') { whoosh(t - 0.05, d * 1.05, 0.62); boom(t + d * 0.72, 0.42, 0.6) } else if (k === 'dive' || k === 'through') { whoosh(t - 0.08, d * 1.15, 0.95); boom(t + d * 0.5, 0.65, 0.9) } else if (k === 'pull') whoosh(t - 0.05, d * 1.1, 0.75, false); else if (k === 'flare') { whoosh(t, d, 0.35); glass(t + d * 0.3, 1) } else if (k === 'push' || k === 'wipe' || k === 'stack') whoosh(t - 0.04, d * 0.9, 0.7, true, 0.8, -0.8); else if (k === 'flash') boom(t, 0.5, 0.5); else if (k !== 'dissolve') whoosh(t, d, 0.3) } },
      soft: { click: (t, v) => click(t, 0.5 * v), key: (t, v, n) => key(t, 0.6 * v, n), tick: (t, v, p) => tick(t, 0.7 * v, p), pop: (t, v) => pop(t, 0.5 * v), shine: (t, v) => glass(t, 0.6 * v), whoosh: (t, v) => whoosh(t, 0.5, 0.2 * v), hit: (t, v) => thud(t, 0.35 * v, 70, 0.3), riser: () => {}, turn: (t, d, k) => { if (k !== 'dissolve' && k !== 'flash') whoosh(t, d, 0.16) } },
      paper: { click: (t, v) => { rub(t, 0.03, 2600, 0.9 * v); thud(t, 0.3 * v, 210, 0.05) }, key: (t, v, n) => rub(t, 0.028, 3000 + (n * 677) % 1400, 0.9 * v), tick: (t, v) => { rub(t, 0.09, 3800, 0.7 * v, true) }, pop: (t, v) => thud(t, 0.5 * v, 240, 0.06), shine: (t, v) => rub(t, 0.3, 5200, 0.4 * v, true), whoosh: (t, v) => rub(t, 0.3, 2200, 0.9 * v, true), hit: (t, v) => { thud(t, 0.9 * v, 110, 0.14); rub(t, 0.05, 1500, 0.9 * v) }, riser: () => {}, turn: (t, d) => { rub(t, d * 0.8, 1900, 0.95, true); thud(t + d * 0.78, 0.45, 150, 0.08) } },
      machine: { click: (t, v) => clank(t, 0.9 * v, 780), key: (t, v, n) => clank(t, 0.5 * v, 900 + (n * 331) % 500), tick: (t, v, p) => clank(t, 0.6 * v, 1200 + p * 90), pop: (t, v) => clank(t, 0.7 * v, 520), shine: (t, v) => osc('sine', 1760, t, 0.5, (() => { const g = G(0, fx); env(g.gain, t, 0.004, 0.12 * v, 0.45); g.connect(wet(0.4)); return g })()), whoosh: (t, v) => rub(t, 0.26, 700, 0.7 * v, true), hit: (t, v) => { thud(t, v, 62, 0.4); clank(t, v, 240) }, riser: (t, d, v) => { for (let x = 0; x < d; x += Math.max(0.04, (d - x) * 0.12)) clank(t + x, 0.3 * v * (0.4 + x / d), 700 + 500 * x / d) }, turn: (t, d) => { rub(t, d * 0.7, 420, 0.7, true); clank(t + d * 0.72, 0.9, 340) } },
      chip: { click: (t, v) => blips(t, [84, 91], v), key: (t, v, n) => blips(t, [76 + (n * 5) % 7], 0.7 * v), tick: (t, v, p) => blips(t, [near(t, p, 2)], v), pop: (t, v) => blips(t, [72, 79, 84], v, 0.03), shine: (t, v) => blips(t, [0, 1, 2, 3, 4].map(d => near(t, d, 2)), v, 0.05), whoosh: (t, v) => { const g = G(0, fx); env(g.gain, t, 0.01, 0.2 * v, 0.2); hiss(t, 0.24, F('bandpass', 2400, 0.7, g)) }, hit: (t, v) => { const g = G(0, fx); env(g.gain, t, 0.001, 0.5 * v, 0.32); const o = osc('square', 160, t, 0.36, g); o.frequency.exponentialRampToValueAtTime(34, t + 0.3); const n = G(0, fx); env(n.gain, t, 0.001, 0.4 * v, 0.2); hiss(t, 0.22, F('lowpass', 2600, 0.5, n)) }, riser: (t, d, v) => { const n = Math.max(4, Math.round(d / S16)); for (let i = 0; i < n; i++) blips(t + i * d / n, [near(t, i % 5, 1) + 12 * Math.floor(i / 5) % 24], 0.5 * v * (0.4 + i / n), 0.05) }, turn: (t, d) => blips(t, [4, 3, 2, 1, 0].map(x => near(t, x, 1)), 0.8, d / 7) },
      none: new Proxy({}, { get: () => () => {} }),
    }
    const fxs = FX[m.effects] || FX.cinema

    // ── what plays when: each shot has an energy, 0 still to 3 all of it
    const shots = f.shots.map(s => ({ ...s })), at = t => { let r = shots[0]; for (const s of shots) if (s.start <= t + 1e-6) r = s; return r }
    const S16 = B / 4, n16 = Math.round(END / S16), last = shots[shots.length - 1]
    for (let i = 0; i < n16; i++) {
      const sw = i % 2 ? m.swing * S16 * 2 : 0, t = i * S16 + sw, k = i % 16, s = at(i * S16), e = s.energy, bar = Math.floor(i / 16 / m.hold), c = m.chords[bar % N]
      const next = shots[shots.indexOf(s) + 1], left = s.start + s.dur - i * S16, drop = next && next.energy > e + 0.9
      const tail = m.ending === 'stop' ? END - Math.min(0.9, last.dur * 0.3) : m.ending === 'fade' ? END : last.start
      if (i * S16 >= tail - 1e-6 || (s === last && tail === last.start)) continue
      if (drop && left <= B + 1e-6) continue                   // a breath before it lands
      const half = m.drum === 'half'
      const floor = !KITS[m.kit]; if (!floor) drumsAt(t, k, e)
      if (floor) {
      if (e >= 2 ? (half ? k === 0 || k === 10 || (e >= 3 && k === 7) : m.drum === 'garage' ? k === 0 || k === 10 || (e >= 3 && (k === 3 || k === 6)) : k % 4 === 0) : e >= 1 ? k === 0 || (half ? 0 : k === 8) : 0) kick(t, e >= 3 ? 1 : 0.78)
      if (e >= 2 && (half ? k === 8 : k === 4 || k === 12)) clap(t, e >= 3 ? 0.9 : 0.6)
      if (e >= 2 && k % 4 === 2) hat(t, 0.26, 0.11); else if (e >= 3 || (e >= 2 && i % 2 === 0)) hat(t, k % 2 ? 0.08 : 0.13)
      if (e >= 1 && e < 2 && k % 4 === 2) hat(t, 0.09)
      if (half && e >= 2 && k >= 13 && bar % 2) tom(t, m.root - 12 + (15 - k) * 3, 0.5)
      }
      const root = m.root - 24 + m.bass[bar % N], up = root < 28 ? root + 12 : root
      if (m.bassBy !== 'synth') lowEnd(t, up, k, e, bar); else {
      if (e >= 2 && (m.drum === 'house' ? [2, 6, 7, 10, 14, 15] : [0, 3, 6, 10, 11, 14]).includes(k)) bass(t, k === 7 || k === 15 || k === 11 ? up + 12 : up, S16 * (k % 4 === 2 ? 1.7 : 0.9), e >= 3 ? 0.85 : 0.62)
      if (e >= 1 && e < 2 && k % 8 === 0) bass(t, up, B * 1.7, 0.42)
      }
      harmony(t, k, e, c)
      if (m.lead !== 'none' && e >= 1 && (m.line || e >= 3 || i % 2 === 0)) { const d = m.line ? m.line[(m.line.length > 16 ? i : e >= 2 ? i : Math.floor(i / 2)) % m.line.length] : m.motif[(i + (bar % 2 ? 3 : 0)) % 8]; if (d != null && (m.line || true)) lead(t, m.root + 12 + c[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5), (e >= 3 ? 0.07 : e >= 2 ? 0.055 : 0.04) * (k % 4 ? 0.75 : 1), i, k, e) }
    }
    const span = B * 4 * m.hold
    for (let bar = 0; bar * span < (m.ending === 'fade' ? END : last.start); bar++) { const t = bar * span, d = Math.min(span, (m.ending === 'fade' ? END : last.start) - t), c = m.chords[bar % N].slice(0, 5), e = at(t).energy, up = c.map(n => m.root + n)
      if (m.harmony === 'synth') pad(t, d, c, e >= 2 ? 0.03 : 0.042); else if (m.harmony === 'strings') bow(t, d, up.slice(0, 4), e >= 2 ? 0.026 : 0.04, 0.6); else if (m.harmony === 'choir') sing(t, d, up.slice(0, 4), e >= 2 ? 0.075 : 0.06); else if (m.harmony === 'organ' && e < 2) organ(t, d, up.slice(0, 3), 0.022) }
    shots.forEach((s, i) => { const p = shots[i - 1]; if (!p) return
      const up = s.energy > p.energy + 0.9, d = Math.min(p.dur, B * 6, s.start)
      if (up && m.arrival === 'drop') { fxs.riser(s.start - d, d, 0.95); fxs.hit(s.start, 1, 1.6); if (m.effects === 'cinema') hat(s.start, 0.4, 1.3) } else if (up && m.arrival === 'swell') bow(s.start - d, d, m.chords[0].slice(0, 4).map(n => m.root + n), 0.06, d * 0.95)
      else if (s.energy >= 2 && s !== last && m.effects === 'cinema' && !KITS[m.kit]) hat(s.start, 0.22, 0.8) })
    // how it ends: rings on the home chord, stops dead on the beat, goes on as it leaves, or
    // is finished off in two notes
    { const t = last.start, c = m.chords[0], L = m.root, all = (at, len, v) => { const n = c.slice(0, 4).map(x => L + x); if (m.harmony === 'piano') n.forEach((x, i) => piano(at + i * 0.012, x, 0.2 * v, len * 1.4)); else if (m.harmony === 'strings') bow(at, len, n, 0.07 * v, 0.04); else if (m.harmony === 'organ') organ(at, len, n.slice(0, 3), 0.07 * v); else if (m.harmony === 'guitar') n.forEach((x, i) => pluck(at + i * 0.03, x, 0.42 * v, i / 5 - 0.3, 0.42)); else if (m.harmony === 'choir') sing(at, len, n, 0.1 * v); else if (m.harmony === 'chip') n.forEach((x, i) => chip(at + i * S16 / 2, x + 12, 0.07 * v, Math.min(len, 0.3))); else if (m.harmony === 'synth') { stab(at, c, 0.1 * v, Math.min(0.9, len)); if (len > 1) pad(at, len, c, 0.05 * v) } }
      const base = (at, len, v) => osc('sine', hz(L - 12), at, len, (() => { const g = G(0, low); env(g.gain, at, 0.01, 0.42 * v, len - 0.1); return g })())
      if (m.ending === 'ring') { fxs.hit(t, 0.95, 2); all(t, Math.max(1.2, last.dur - 0.7), 1); if (m.lead !== 'none') [0, 2, 4, 3, 1, 4].forEach((d, i) => { const at = t + B * (0.5 + i * 0.5); if (at < END - 0.4) lead(at, L + 12 + c[d], 0.075, i, 0, 1) }); base(t, last.dur, 1) }
      else if (m.ending === 'stop') { const at = END - Math.min(0.9, last.dur * 0.3); all(at, 0.22, 1.2); base(at, 0.4, 1.2); if (KITS[m.kit] && m.kitBy.kick) hits.kick(at, 1); else if (!KITS[m.kit]) kick(at, 1) }
      else if (m.ending === 'button') { all(t, B * 0.4, 0.7); all(t + B, B * 0.9, 1.1); base(t + B, B * 1.2, 1.1) } }

    for (const q of f.cues) {
      const t = q.t, v = q.gain ?? 1; if (t < 0 || t > END) continue
      const w = q.name === 'hit' ? () => fxs.hit(t, 0.62 * v, 0.7) : q.name === 'riser' ? () => fxs.riser(Math.max(0, t - (q.dur || B * 4)), q.dur || B * 4, v) : q.name === 'turn' ? () => fxs.turn(t, q.dur, q.kind) : q.name === 'key' ? () => fxs.key(t, 0.62 * v, q.n || 0) : q.name === 'tick' ? () => fxs.tick(t, v, q.pitch || 0) : fxs[q.name] ? () => fxs[q.name](t, v) : null
      if (w) w()
    }
    const buf = await ac.startRendering(), n = buf.length, L = buf.getChannelData(0), Rr = buf.getChannelData(1), out = new Int16Array(n * 2), fade = Math.floor((m.ending === 'fade' ? Math.min(4, last.dur) : m.ending === 'stop' ? 0.05 : 0.9) * SR), stop = Math.floor(END * SR)
    let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(Rr[i])); const g = peak ? 0.89 / peak : 1
    for (let i = 0; i < Math.min(n, stop); i++) { const e = i > stop - fade ? Math.pow((stop - i) / fade, 1.5) : 1; out[i * 2] = Math.round(L[i] * g * e * 32767); out[i * 2 + 1] = Math.round(Rr[i] * g * e * 32767) }
    const bytes = new Uint8Array(out.buffer, 0, stop * 4); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768))
    return btoa(s)
  }
  window.score = { compose, moods: Object.keys(MOODS), BAND, MODES: Object.keys(MODES) }
})()
