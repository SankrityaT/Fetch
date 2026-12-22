// Finding private things over a whole recording. Every address and key in here is made up.
const assert = require('assert')
const P = require('../ui/private')
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok', name) }
const at = (y, text, x = 0.1, w = 0.4) => ({ text, box: { x, y, w, h: 0.03 } }), f = (t, ...texts) => ({ at: t, from: t - 0.5, to: t + 0.5, texts })

ok('things with a shape are found, several to a line, and labels are not', () => {
  assert.deepEqual(P.inText('To maya@biscuit.test, cc sam@biscuit.test').map(x => x.kind), ['email', 'email']); assert.equal(P.inText('Email address').length, 0)
  assert.equal(P.inText('Card 4242 4242 4242 4242')[0].kind, 'card'); assert.equal(P.inText('Call +44 7700 900 123')[0].kind, 'phone'); assert.equal(P.inText('Three dinners for 4 people').length, 0)
})
ok('a name is found when it is given, as a whole word', () => {
  assert.equal(P.inText('Reply to Maya Chen today', ['maya chen']).length, 1); assert.equal(P.inText('Mayan ruins', ['Maya']).length, 0); assert.equal(P.inText('What? (Maya)', ['Maya', '', 'a']).length, 1)
})
ok('the box is on the letters and has room, inside the picture', () => {
  const text = 'Signed in as maya@biscuit.test', b = P.boxOf({ x: 0.1, y: 0.2, w: 0.6, h: 0.03 }, text, 13, 17); assert.ok(b.x > 0.1 && b.x < 0.36); assert.ok(b.x + b.w >= 0.7); assert.ok(b.y < 0.2 && b.y + b.h > 0.23)
  const e = P.boxOf({ x: 0, y: 0, w: 1, h: 0.03 }, 'a@b.test', 0, 8); assert.ok(e.x >= 0 && e.x + e.w <= 1)
})
ok('one mark for as long as it stays, and it ends when it goes', () => {
  const m = P.marks([f(1, at(0.2, 'Hello')), f(2, at(0.2, 'a@b.test')), f(3, at(0.2, 'a@b.test')), f(4, at(0.2, 'Bye'))]); assert.equal(m.length, 1); assert.deepEqual([m[0].start, m[0].end], [1.5, 3.5]); assert.equal(m[0].kind, 'redact')
})
ok('one that moves is covered on the way', () => {
  const m = P.marks([f(1, at(0.2, 'a@b.test')), f(2, at(0.4, 'a@b.test'))]), way = m.find(x => x.way); assert.equal(m.length, 3); assert.ok(way.y < 0.2 && way.y + way.h > 0.43); assert.deepEqual([way.start, way.end], [1.5, 2])
})
ok('a list that scrolls is followed one by one, and a letter misread is still the same thing', () => {
  const m = P.marks([f(1, at(0.2, 'a@b.test'), at(0.4, 'c@d.test')), f(2, at(0.2, 'c@d.test'), at(0.6, 'e@f.test'))]), way = m.find(x => x.way); assert.ok(way.y < 0.2 && way.y + way.h > 0.43); assert.equal(m.filter(x => !x.way).length, 4)
  assert.equal(P.marks([f(1, at(0.2, 'maya@b.test')), f(2, at(0.2, 'rnaya@b.test'))]).length, 1)
})
ok('two at once stay two, what is hidden already is not hidden twice, and it is said plainly', () => {
  const m = P.marks([f(1, at(0.2, 'a@b.test'), at(0.6, 'c@d.test')), f(2, at(0.2, 'a@b.test'), at(0.6, 'c@d.test'), at(0.8, 'Card 4242 4242 4242 4242'))]); assert.equal(m.length, 3)
  assert.equal(P.said(m), '2 email addresses and a card number'); assert.equal(P.fresh(m, m).length, 0); assert.equal(P.fresh(m, [{ ...m[0], kind: 'blur' }]).length, 3); assert.equal(P.said([]), '')
})
console.log(`\n${n} private things checks passed`)
