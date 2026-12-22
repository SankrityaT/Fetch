// A launch film's document, the parts lifted for it, and what it is made from. No Electron.
const assert = require('assert')
const Doc = require('../ui/film/doc')
const Lift = require('../ui/film/motion/lift')
const Facts = require('../ui/film/facts')
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok', name) }

const shot = (o = {}) => ({ kind: 'motion', title: 'Ask', beats: 4, words: { line: 'Decide it *once*' }, html: '<div class="l">{{line}}</div>', css: '.l{font-size:200px}', js: "s.words('.l')", ground: { kind: 'silk', colours: ['#101010', '#808080'] }, ...o })
const film = (...list) => { const r = Doc.write(Doc.blank({ kind: 'launch' }), list, { replace: true }); assert.deepEqual(r.problems, []); return r.film }

ok('a film from before there were two kinds is a walkthrough, and keeps its scenes', () => {
  const old = JSON.parse(JSON.stringify(Doc.write(Doc.blank({ name: 'Old' }), [{ title: 'One', say: 'Hello there', steps: [{ do: 'open' }] }]).film)); for (const k of ['kind', 'bpm', 'mood', 'pieces']) delete old[k]; delete old.scenes[0].motion; delete old.scenes[0].drawn
  const f = Doc.normalize(old); assert.equal(f.kind, 'walk'); assert.equal(f.scenes[0].say, 'Hello there'); assert.equal(Doc.stateOf(f.scenes[0], f), 'written'); assert.equal(Doc.nextStep(f).do, 'shoot')
})
ok('code keeps its line breaks and words lose theirs', () => {
  const f = film(shot({ js: 'a()\nb()', words: { line: 'two\n  lines' } })); assert.equal(f.scenes[0].motion.js, 'a()\nb()'); assert.equal(f.scenes[0].motion.words.line, 'two lines')
})
ok('a changed word keeps everything else about the scene', () => {
  const f = film(shot()), g = Doc.write(f, [{ id: 'S1', words: { line: 'Done' } }]).film; assert.equal(g.scenes[0].motion.words.line, 'Done'); assert.equal(g.scenes[0].motion.html, f.scenes[0].motion.html); assert.equal(g.scenes[0].motion.beats, 4)
})
ok('a slot with no words, a ground that is not one and markup that runs are all said', () => {
  const p = Doc.write(Doc.blank({ kind: 'launch' }), [shot({ html: '{{gone}}<script>x</script>', ground: { kind: 'fire', colours: ['red'] } })]).problems.join(' ')
  assert.match(p, /gone/); assert.match(p, /ground\.kind/); assert.match(p, /only markup/)
})
ok('a ground cannot fetch anything', () => { const r = Doc.write(Doc.blank({ kind: 'launch' }), [shot({ ground: 'url(http://a.example/x.png)' })]); assert.equal(r.film.scenes[0].motion.ground, null) })
ok('length is beats at the film\'s tempo, on whole frames', () => { const f = { ...film(shot({ beats: 7 })), bpm: 118 }, s = Doc.secondsOf(f.scenes[0], f); assert.ok(Math.abs(s * 60 - Math.round(s * 60)) < 1e-6); assert.ok(Math.abs(s - 7 * 60 / 118) < 0.01) })
ok('changing a scene draws it again, and the next one only when they meet', () => {
  const f = film(shot(), shot({ enter: { kind: 'become', from: '.l' } }), shot({ enter: 'cut' })), was = f.scenes.map(s => Doc.motionKey(s, f)), g = Doc.write(f, [{ id: 'S1', words: { line: 'New' } }]).film, now = g.scenes.map(s => Doc.motionKey(s, g))
  assert.notEqual(now[0], was[0]); assert.notEqual(now[1], was[1]); assert.equal(now[2], was[2])
})
ok('music alone changes the film and draws nothing again', () => { const f = film(shot()), g = Doc.set(f, { mood: 'epic' }).film; assert.equal(Doc.motionKey(g.scenes[0], g), Doc.motionKey(f.scenes[0], f)); assert.notEqual(Doc.cutKey(g), Doc.cutKey(f)) })
ok('the next thing for a launch film', () => { const b = Doc.blank({ kind: 'launch' }); assert.equal(Doc.nextStep(b).do, 'write'); const f = film(shot()); assert.equal(Doc.nextStep(f).do, 'cut'); f.cut = { key: Doc.cutKey(f) }; assert.equal(Doc.nextStep(f).do, 'export') })
ok('a part brings the typefaces it is set in and no others', () => {
  const face = (f, w, r) => ({ css: `@font-face { font-family: "${f}"; font-weight: ${w}; ${r ? `unicode-range: ${r};` : ''} src: url(a.woff2) }`, base: 'http://a.example/' })
  const got = Lift.facesFor([face('Inter', 400, 'U+0000-00FF'), face('Inter', 400, 'U+0400-04FF'), face('Inter', 700, 'U+0000-00FF'), face('Lobster', 400)], ['Inter, sans-serif|600|normal'], [72, 105])
  assert.equal(got.length, 1); assert.equal(got[0].weight, '700')
})
ok('the reader is told which pictures are which scene, and a changed line is read again', () => {
  const f = film(shot(), shot({ words: { line: 'Three lamps' } })), q = Facts.ask(f, '/nowhere', [{ scenes: ['S1', 'S2'], file: 'x.jpg' }])
  assert.match(q, /Picture 1, from the top: S1, S2/); assert.match(q, /2 is S2/); assert.doesNotMatch(Facts.ask(f, '/nowhere'), /PICTURES/)
  assert.notEqual(Facts.key(f), Facts.key(Doc.write(f, [{ id: 'S2', words: { line: 'Two lamps' } }]).film))
})
ok('words the person typed are known as theirs until they say something else, and are read again', () => {
  const f = film(shot(), shot()), one = [{ id: 'S1', words: { line: 'It never sleeps' } }], g = Facts.typed(Doc.write(f, one).film, one)
  assert.deepEqual(Facts.theirs(g), { S1: { line: 'It never sleeps' } }); assert.deepEqual(Facts.theirs(Doc.normalize(JSON.parse(JSON.stringify(g)))), Facts.theirs(g))
  const read = { ...f, claims: { key: Facts.key(f), open: [] } }; assert.ok(Facts.unread(f)); assert.ok(!Facts.unread(read)); assert.ok(Facts.unread({ ...g, claims: read.claims }))
  assert.deepEqual(Facts.theirs(Doc.write(g, [{ id: 'S1', words: { line: 'It rests' } }]).film), {})
  assert.ok(!Facts.unread(Doc.blank({ kind: 'launch' })))
})
ok('a claim is held to what the product shows, and to whole answers only', () => {
  const fs = require('fs'), dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'facts-'))
  const piece = require('path').join(dir, 'changed.json'); fs.writeFileSync(piece, JSON.stringify({ html: '<div style="background:url(&quot;data:image/svg+xml,&lt;svg><path d=1/>&lt;/svg>&quot;)">Paused before sending</div><button>Look it over</button>' }))
  Facts.saw(dir, { url: 'http://a.example/', title: 'Home', headings: [], text: 'It asks &amp; waits' }); Facts.saw(dir, { url: 'http://a.example/', title: 'Home', headings: [], text: 'Newer words' })
  const f = { product: { name: 'Marlow', about: '' }, brief: { ask: 'It stops.' }, pieces: [{ name: 'changed', file: piece }], scenes: [
    { id: 'S1', motion: { html: '<div>{{line}}</div><piece name=\'changed\'></piece>', words: { line: 'If the page changes, it *stops* and asks again.' } } }, { id: 'S2', motion: { html: '<div>Now on the Mac</div>', words: {} } }] }
  assert.deepEqual(Facts.lines(f).map(l => [l.scene, l.line, l.shows]), [['S1', 'If the page changes, it stops and asks again.', ['changed']], ['S2', 'Now on the Mac', []]])
  const said = Facts.ask(f, dir); assert.match(said, /\[changed\] Paused before sending Look it over/); assert.match(said, /Newer words/); assert.ok(!/asks & waits/.test(said))
  const got = Facts.answer(f, 'Here: [{"n":1,"verdict":"stretch","why":"The card offers a button.","say":"If the page changes, it stops."},{"n":2,"verdict":"true","why":""}]')
  assert.equal(got.length, 1); assert.equal(got[0].scene, 'S1')
  assert.equal(Facts.answer(f, '[{"n":1,"verdict":"true"}]'), null)                 // the second line was never read
  assert.equal(Facts.answer(f, 'All fine.'), null)
  f.claims = { key: Facts.key(f), open: got }; assert.equal(Facts.open(f).length, 1)
  f.scenes[0].motion.words.line = 'If the page changes, it stops.'; assert.equal(Facts.open(f).length, 0)
  fs.rmSync(dir, { recursive: true })
})
ok('only the person moves the length they chose', () => {
  for (const t of ['make it 60 seconds', 'Can it be shorter?', 'too long', 'a 15s one', null]) assert.ok(Doc.asksLength(t), String(t))
  for (const t of ['A launch film for Marlow. Show the real product.', 'The second scene feels slow', 'the login screen is wrong']) assert.ok(!Doc.asksLength(t), t)
})
ok('a drawing written into a stylesheet is lifted whole, addresses inside it and all', () => {
  const page = { window: {} }; require('vm').runInNewContext(Lift.source, page)
  const at = page.window.__fetchAddresses, seen = [], to = u => { seen.push(u); return `<${u}>` }
  const svg = `data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><path fill='url(%23a)' filter='url(%23b)' d='M0 0'/></svg>`
  const out = at(`url("${svg}") 0 0, url("http://a.example/b (1).png"), linear-gradient(red, blue)`, to)
  const back = decodeURIComponent(/^url\("([^"()']*)"\)/.exec(out)[1])
  assert.equal(back, decodeURIComponent(svg)); assert.deepEqual(seen, ['http://a.example/b (1).png']); assert.ok(out.endsWith(', linear-gradient(red, blue)'))
  assert.equal(at('url("data:image/svg+xml,<a b=\\"c\\"/>")', to), 'url("data:image/svg+xml,<a b=%22c%22/>")')
})
ok('a demo is its features, chosen and ordered by the person, told in chapters', () => {
  let f = Doc.blank({ kind: 'demo', now: 1 }); assert.equal(Doc.nextStep(f).do, 'write'); assert.equal(f.voice.kind, 'none')
  f = Doc.set(f, { features: [{ name: 'Plan a week', what: 'Five dinners from one sentence.' }, { name: 'Swap a night' }, { name: 'One list' }] }).film
  assert.deepEqual(f.features.map(x => x.id), ['F1', 'F2', 'F3']); assert.equal(Doc.nextStep(f).label, 'Direct these 3')
  // sent back in another order, one dropped, one renamed, one of their own: ids stay with what they name
  f = Doc.set(f, { features: [{ id: 'F3' }, { id: 'F1', name: 'Plan it' }, { id: 'F2', on: false }, { name: 'Print it' }] }).film
  assert.deepEqual(f.features.map(x => `${x.id} ${x.name} ${x.on}`), ['F3 One list true', 'F1 Plan it true', 'F2 Swap a night false', 'F4 Print it true']); assert.equal(f.features[1].what, 'Five dinners from one sentence.')
  const say = 'Tell it who is eating and what they will not touch, and it plans the week.', r = Doc.write(f, [{ kind: 'motion', html: '<p></p>', beats: 6 }, { kind: 'motion', html: '<p></p>', beats: 4, feature: 'F1', say }, { kind: 'motion', html: '<p></p>', beats: 4, feature: 'F1' }, { kind: 'motion', html: '<p></p>', feature: 'F9' }])
  assert.equal(r.problems.length, 1); assert.deepEqual(Doc.chapters(r.film).map(c => [c.name, c.scenes.length]), [[null, 1], ['Plan it', 2], [null, 1]])
  // a scene stays as long as its line takes, whoever reads it, and is drawn again when that moves
  const s = r.film.scenes[1], was = Doc.secondsOf(s, r.film), key = Doc.motionKey(s, r.film); assert.ok(was > Doc.speakTime(say))
  s.voice = { file: '/x.m4a', seconds: 9, words: say, kind: 'you' }; assert.ok(Doc.secondsOf(s, r.film) > 9); assert.notEqual(Doc.motionKey(s, r.film), key)
  assert.equal(Facts.lines({ ...r.film, kind: 'demo' })[0].line, say)
})
ok('no word of a caption is left up there alone', () => {
  const Voice = require('../ui/film/voice')
  for (const say of ['Get the decisions from a call written down. Press the third one, under the list at the side.', "This one sentence is all the dinner planning I'm doing this week."]) {
    const c = Voice.captions({ say }, 6).map(x => x.text)
    assert.equal(c.join(' '), say); for (const [i, t] of c.entries()) assert.ok(t.split(' ').length > 2 || !i || /[.!?]$/.test(c[i - 1]), t)
  }
})
ok('words about a thing come up with the thing, unless a voice has its own time', () => {
  const Voice = require('../ui/film/voice'), say = 'After a call, open Meetings. Decisions are written down.', sc = o => ({ kind: 'motion', html: '<p></p>', beats: 4, say, ...o })
  let f = Doc.blank({ kind: 'demo', now: 1 }), r = Doc.write(f, [sc({ say_at: [0.4, 5] })]), s = r.film.scenes[0]; assert.deepEqual(r.problems, [])
  const c = Voice.captions(s, Doc.lineTime(s), Doc.LINE_IN)
  assert.equal(c[0].start, 0.4); assert.equal(c[c.length - 1].start, 5); assert.ok(c.every((x, i) => !c[i + 1] || x.end <= c[i + 1].start))
  // the scene waits for its last sentence, and is drawn again when a sentence moves
  assert.ok(Doc.secondsOf(s, r.film) >= 5 + Doc.speakTime('Decisions are written down.')); const key = Doc.motionKey(s, r.film)
  const later = Doc.write(r.film, [{ id: s.id, say_at: [0.6, 5] }]).film; assert.notEqual(Doc.motionKey(later.scenes[0], later), key)
  // too close together, the second waits until the first is read
  const tight = Doc.write(f, [sc({ say_at: [0.4, 0.5] })]).film.scenes[0]; assert.ok(Doc.cued(tight)[1].start > 0.4 + Doc.speakTime('After a call, open Meetings.'))
  // one time for each sentence, rising; a line of another shape lets go of them; a voice keeps its own
  assert.equal(Doc.write(f, [sc({ say_at: [1] })]).problems.length, 1); assert.equal(Doc.write(f, [sc({ say_at: [3, 1] })]).problems.length, 1)
  assert.equal(Doc.write(r.film, [{ id: s.id, say: 'One sentence now.' }]).film.scenes[0].sayAt, null)
  assert.equal(Doc.cued({ ...s, voice: { file: '/x', seconds: 4, words: say } }), null)
})
ok('captions have a strip of their own, and a scene is laid out in what is left', () => {
  const f = Doc.blank({ kind: 'demo', now: 1 }); f.captions = true; const r = Doc.room(f); assert.ok(r.own && r.w === 1920 && r.y === 0 && r.h < 960 && r.h > 880)
  // off, the scenes keep their shape and stand in the middle; a launch film has the whole frame
  const off = Doc.room({ ...f, captions: false }); assert.deepEqual([off.w, off.h, off.own], [r.w, r.h, false]); assert.equal(off.y * 2 + off.h, 1080); assert.deepEqual(Doc.room({ ...f, kind: 'launch' }), { x: 0, y: 0, w: 1920, h: 1080, own: false })
  const at = (caption, aspect = '16:9') => Doc.room({ ...f, aspect, direction: { craft: { caption } } })
  assert.ok(at({ at: 'high' }).y > 100); assert.ok(at({ at: 'left' }).x > 400 && at({ at: 'left' }).h === 1080); assert.ok(at({ at: 'left' }, '9:16').x === 0); assert.ok(at({ size: 72 }).h < r.h)
  assert.match(require('../ui/film/motion/demo'), /see THE ROOM/); assert.ok(!/1920 by 1080/.test(require('../ui/film/motion/demo')))
})
ok('a chapter opens on what the feature does, and a control is called what is on it', () => {
  const Teach = require('../ui/film/motion/teach'), sc = (say, feature = 'F1') => ({ kind: 'motion', html: '<p></p>', beats: 4, say, feature })
  const f = Doc.set(Doc.blank({ kind: 'demo', now: 1 }), { features: [{ name: 'Steps' }, { name: 'List' }] }).film, film = (...l) => Doc.write(f, l).film, on = t => ({ S1: [{ at: 2, does: 'click', on: t }] })
  const told = (say, t) => Teach.notes(film(sc(say)), on(t)).map(n => n.say)
  assert.equal(told('How did it get there? Press the time it took, and its five steps open.', 'Worked for 8s 5 steps').length, 2)
  assert.deepEqual(told('See every step it took. Press Worked for 8s, and they open.', 'Worked for 8s 5 steps'), [])
  assert.deepEqual(told('Ask in plain words. Press Tab to take it.', 'Search'), [])
  assert.equal(told('Press Activity.', 'Activity').length, 1); assert.deepEqual(told('Some work is ready before you ask. Press Activity, at the foot of the sidebar.', 'Activity'), [])
  // the second scene of a chapter may be all steps, and an opening belongs to no chapter
  assert.deepEqual(Teach.notes(film(sc('It is all written down.'), sc('Press Sources.')), {}), []); assert.deepEqual(Teach.notes(film(sc('Ready?', null)), {}), [])
})
ok('footage is a picture for each instant: what is showing, when it is still, what it says', () => {
  const Roll = require('../ui/film/motion/roll'), px = v => Buffer.alloc(4, v)
  // shimmer over a still page is not a change, a slow fade is, and it is measured from what was kept
  assert.deepEqual(Roll.changes(Buffer.concat([10, 12, 11, 13, 15, 17, 90, 90].map(px)), 4).map(m => m[0]), [0, 4, 6])
  assert.deepEqual(Roll.runs([0, 4, 5, 6, 9]), [[0, 0], [4, 6], [9, 9]])
  { const many = Array.from({ length: 900 }, (x, i) => [i * 3, i * 3 + (i % 2)]), e = Roll.among(many); let d = 0, top = 0; for (const c of e) { if (c === '(') top = Math.max(top, ++d); if (c === ')') d-- } assert.ok(top < 14, `${top} deep`); assert.equal((e.match(/n,/g) || []).length, 900) }
  assert.deepEqual(Roll.lulls([[0, 0], [90, 90]], 100), [[0, 1.5]])
  const r = { n: 100, fps: 60, marks: [[0, 0], [30, 30], [90, 90]] }
  assert.deepEqual([0, 0.49, 0.5, 1.4, 1.5, 9].map(t => Roll.pictureAt(r, t)), [0, 0, 30, 30, 90, 90])
  const at = (t, x) => ({ t, x, y: 0, w: 50, h: 12, z: 12 }), it = Roll.html({ w: 100, h: 60, after: [at('Sent <now>', 1)], before: [at('Send', 1), at('Sent <now>', 1)], heard: ['Send', 'Working'], radius: 8 })
  assert.deepEqual(it.parts, ['sent-now', 'send']); assert.match(it.html, /Sent &lt;now>/); assert.match(it.html, /<div hidden><span>Working<\/span><\/div>/)
})
;(async () => {
  const raw = { html: '<img src="fetch-lift:0:"><i style="background:url(\'fetch-lift:1:\')"></i>', urls: ['http://a.example/a.png', 'http://a.example/gone.png'], faces: [], sheets: [], fams: [], chars: [], parts: [] }
  const it = await Lift.whole(raw, async u => { if (/gone/.test(u)) throw new Error('404'); return { body: Buffer.from('x'), type: 'image/png' } })
  ok('a lifted part points at nothing outside itself', () => { assert.ok(!/fetch-lift|http/.test(it.html)); assert.match(it.html, /data:image\/png;base64,eA==/) })
  console.log(`\n${n} launch film checks passed`)
})().catch(e => { console.error(e); process.exit(1) })
