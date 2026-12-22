// What keeps one person's film from looking like the next one's. No Electron.
const assert = require('assert')
const Doc = require('../ui/film/doc')
const D = require('../ui/film/motion/direction')
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok', name) }

const said = Object.fromEntries(D.SAID.map(k => [k, `${k} of it`]))
const whole = { ...said, from: ['one', 'two', 'three'], score: { key: 'D', mode: 'dorian', chords: [1, 4], kit: 'brush', harmony: 'piano' } }
const make = (id, scenes, more = {}) => { const r = Doc.write(Doc.blank({ id, name: id, kind: 'launch' }), scenes.map(s => ({ kind: 'motion', ...s })), { replace: true }); assert.deepEqual(r.problems, []); return { ...r.film, ...more, brief: { ...r.film.brief, ...(more.brief || {}) } } }
// the film made for anybody: big tinted lines and cards by turns, on lit cloth, zooming
const usual = (id, more) => make(id, ['line', 'line', 'line', 'both', 'both', 'line', 'both', 'both', 'line', 'both'].map((k, i) => ({ beats: [4, 5, 4, 9, 9, 4, 11, 7, 6, 8][i], words: { a: 'Say it *once*' }, html: `<div class="l">{{a}}</div>${k === 'both' ? '<piece name="card"></piece>' : ''}`,
  css: '.l{font-size:300px} em{color:#0f0}', js: `s.words('.l',{style:'${['blur', 'rise', 'slam', 'lift'][i % 4]}'}); s.camera({scale:1.2${i % 2 ? ',tiltX:20' : ''}}); s.camera({scale:1})`, ground: { kind: ['waves', 'silk', 'aura', 'mesh', 'studio'][i % 5], colours: ['#0a2018', '#1f5a48', '#66b89c', '#e8fff6'] }, enter: { kind: i ? ['become', 'dive', 'blur', 'push', 'iris'][i % 5] : 'cut' } })), more)
// a quiet one: small type on paper, four long looks, hard cuts, a locked camera
const quiet = (id, more) => make(id, [0, 1, 2, 3].map(i => ({ beats: 12, words: i % 2 ? { a: 'Row nine' } : {}, html: i % 2 ? '<div class="s">{{a}}</div>' : '<piece name="ledger"></piece>', css: ".s{font-family:'Fraunces';font-size:64px}", js: i % 2 ? "s.words('.s',{style:'cut'})" : 's.hold()', ground: { kind: 'paper', colours: ['#201c14', '#cbbf9f', '#f0e8d4', '#fffdf5'] }, enter: 'cut' })),
  { direction: D.clean({ ...whole, craft: { frames: 24, shutter: 0, lands: 'linear' }, score: { kit: 'none', harmony: 'piano', lead: 'none', bass: 'upright', effects: 'paper', ending: 'button' } }), bpm: 74, ...more })

ok('a direction says what it still lacks', () => { assert.deepEqual(D.lacks(null), ['all of it']); assert.ok(D.lacks({ ...said }).some(x => /from/.test(x))); assert.deepEqual(D.lacks(D.clean(whole)), []) })
ok('fields sent later are added to what was there', () => { const a = D.clean(whole), b = D.clean({ pace: 'slower' }, a); assert.equal(b.pace, 'slower'); assert.equal(b.camera, a.camera); assert.equal(b.score.kit, 'brush') })
ok('a band that does not exist is said and left out', () => { const no = [], s = D.cleanScore({ kit: 'kazoo', harmony: 'piano', chords: [1, 99], swing: 4 }, m => no.push(m)); assert.match(no[0], /score\.kit/); assert.equal(s.kit, undefined); assert.deepEqual(s.chords, [1, 7]); assert.equal(s.swing, 0.34) })
ok('the film anybody would get is an error', () => { const j = D.judge(usual('a')); assert.equal(j.notes.length, 1); assert.equal(j.notes[0].level, 'error'); assert.match(j.notes[0].say, /anybody/) })
ok('a new accent and typeface do not make it another film', () => {
  const a = usual('a'), b = usual('b'); for (const s of b.scenes) { s.motion.ground.colours = ['#200a1c', '#5a1f4c', '#b8669f', '#ffe8fa']; s.motion.css = s.motion.css.replace('font-size', "font-family:'Anton';font-size").replace('#0f0', '#f0a') }
  const j = D.judge(b, [a]); assert.ok(j.notes.some(x => /looks like "a"/.test(x.say)), JSON.stringify(j.near))
})
ok('one made for another product is not', () => { const j = D.judge(quiet('q'), [usual('a')]); assert.deepEqual(j.notes, []); assert.ok(j.near.every(x => x.score < 0.4), JSON.stringify(j.near)) })
ok('two meant to share a look may, and one that loses it is told', () => {
  const a = quiet('q'), b = quiet('r', { brief: { like: 'q' } }); assert.deepEqual(D.judge(b, [a]).notes, []); assert.deepEqual(D.judge(a, [b]).notes, [])
  assert.match(D.judge(usual('u', { brief: { like: 'q' } }), [a]).notes[0].say, /keep the look/)
})
ok('the same film in another shape is not a copy', () => { const a = quiet('q'), b = quiet('r', { shapeOf: 'q' }); assert.deepEqual(D.judge(b, [a]).notes, []); assert.ok(D.judge(quiet('z'), [a]).notes.length)
  const c = quiet('c', { copyOf: 'q' }); assert.deepEqual(D.judge(quiet('t', { shapeOf: 'c', copyOf: 'q' }), [a, b, c]).notes, []) })
ok('how it is shot draws it again, and its band only writes the music again', () => {
  const f = quiet('q'), key = x => x.scenes.map(s => Doc.motionKey(s, x)).join(), a = Doc.set(f, { direction: { craft: { frames: 12 } } }).film, b = Doc.set(f, { direction: { score: { kit: 'chip', harmony: 'chip' } } }).film
  assert.notEqual(key(a), key(f)); assert.equal(key(b), key(f)); assert.notEqual(Doc.cutKey(b), Doc.cutKey(f))
})
ok('a direction survives the disk, and films from before have none', () => { const f = Doc.normalize(JSON.parse(JSON.stringify(quiet('q')))); assert.equal(f.direction.craft.frames, 24); const old = usual('o'); delete old.direction; assert.equal(Doc.normalize(old).direction, null) })
ok('a ground of its own has to be one', () => { const g = shade => Doc.write(Doc.blank({ kind: 'launch' }), [{ kind: 'motion', html: 'x', ground: { kind: 'own', colours: ['#000'], shade } }]); assert.match(g('float x;').problems.join(), /shade/); assert.equal(g('vec3 shade(vec2 p, vec2 uv, float t){ return C[0]; }').problems.length, 0) })
ok('what an agent can ask for is what the band can play', () => { const src = require('fs').readFileSync(require('path').join(__dirname, '../ui/film/motion/score.js'), 'utf8'), kits = /const KITS = \{([\s\S]*?)\n  \}/.exec(src)[1]; for (const k of D.BAND.kit) assert.ok(['house', 'garage', 'half'].includes(k) || new RegExp(`\\n    ${k}:`).test('\n' + kits), k); for (const k of D.BAND.effects) assert.match(src, new RegExp(`\\n      ${k}: `)); for (const k of D.BAND.mode) assert.match(src, new RegExp(`${k}: \\[0`)) })
console.log(`\n${n} direction checks passed`)
