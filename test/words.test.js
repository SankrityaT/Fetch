// Editing a recording by its words: which seconds go, and what is left at the join.
const assert = require('assert')
const W = require('../ui/words')
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok', name) }
// "So um I think [pause] this this is the one."
const doc = { dur: 6, speech: [[0.5, 2.2], [3.4, 5.1]], words: [{ w: 'So', t: 0.5 }, { w: 'um', t: 0.8 }, { w: 'I', t: 1.3 }, { w: 'think', t: 1.5 }, { w: 'this', t: 3.4 }, { w: 'this', t: 3.7 }, { w: 'is', t: 4 }, { w: 'the', t: 4.2 }, { w: 'one.', t: 4.4 }] }
const ws = W.list(doc), word = w => ws.findIndex(x => x.w === w)

ok('a word ends at the next one, or where the speaking stops', () => {
  assert.equal(ws[0].b, 0.8); assert.equal(ws[3].b, 2.2); assert.equal(ws[3].gap, 1.2); assert.equal(ws[8].b, 5.1)
  assert.ok(W.list({ words: [{ w: 'Hello', t: 1 }] })[0].b < 2); assert.deepEqual(W.list(null), [])
})
ok('taking one word out leaves its neighbours whole', () => {
  const [a, b] = W.span(ws, 1, 1); assert.ok(a > 0.8 && a < 0.95); assert.ok(b > 1.3 && b < 1.45)
  const cuts = W.add([], [a, b]); assert.deepEqual(ws.map(w => W.out(w, cuts)), ws.map(w => w.w === 'um'))
})
ok('a long pause is not doubled by what goes beside it', () => {
  const left = (i, j) => { const [a, b] = W.span(ws, i, j); return (a - ws[i - 1].b) + (ws[j + 1].a - b) }
  assert.ok(left(3, 3) < 0.3, 'the pause after goes with the word'); assert.ok(left(4, 4) < 0.3, 'and so does a long one before it')
})
ok('either way round, the first word and the last', () => {
  assert.deepEqual(W.span(ws, 3, 1), W.span(ws, 1, 3)); assert.ok(W.span(ws, 0, 0)[0] >= 0); assert.equal(W.span(ws, 8, 8)[1], 5.1)
})
ok('a join goes to where the sound dips, a little after the time it was given', () => {
  const db = new Array(600).fill(-20); db[91] = -60; db[92] = -60; db[134] = -58
  const [a, b] = W.span(ws, 1, 1, { step: 0.01, db }); assert.ok(Math.abs(a - 0.915) < 0.012, String(a)); assert.ok(Math.abs(b - 1.34) < 0.012, String(b))
})
ok('cuts join up, and words come back', () => {
  let cuts = W.add(W.add([], [1, 2]), [2.03, 3]); assert.deepEqual(cuts, [[1, 3]]); cuts = W.add(cuts, [5, 5.5]); assert.equal(cuts.length, 2)
  assert.deepEqual(W.back([[1, 3]], [1.5, 2]), [[1, 1.5], [2, 3]]); assert.deepEqual(W.back([[1, 3]], [0, 4]), [])
  const all = W.add([], W.span(ws, 1, 3)); assert.deepEqual(W.run(ws, 2, all), [1, 3]); assert.ok(!ws.some(w => W.out(w, W.back(all, W.span(ws, 1, 3)))))
})
ok('a cut is tried a few ways and the one that says what was meant is kept', () => {
  const j = W.join(ws, 1, 1), t = W.tries(j.cut); assert.deepEqual(j.words, ['So', 'I', 'think', 'this', 'this', 'is']); assert.deepEqual(t[0].cut, j.cut); assert.ok(t.length > 20 && t.every(x => x.cut[1] > x.cut[0]))
  assert.deepEqual(W.join(ws, 1, 1, null, W.add([], W.span(ws, 4, 4))).words, ['So', 'I', 'think'])
  const say = x => ({ ...x, said: x.cut[0] > j.cut[0] ? 'So um I think this this is' : x.cut[1] > j.cut[1] ? 'So think this this is' : 'so, I think this this is' }), r = W.heard(t.map(say), j.words, j.cut)
  assert.ok(r.clean && r.cut[0] <= j.cut[0] && r.cut[1] <= j.cut[1]); assert.equal(W.heard(t.map(x => ({ ...x, said: 'nothing like it' })), j.words, j.cut).clean, false); assert.deepEqual(W.heard([], [], [1, 2]).cut, [1, 2])
})
ok('a word is out when most of it is, and a join is judged by the words beside it', () => {
  assert.equal(W.out(ws[2], [[0.8, 1.42]]), false); assert.equal(W.out(ws[2], [[0.8, 1.55]]), true)
  const t = [{ cut: [1, 2], off: 0, said: 'butt was the best part all there is to it uh' }]; assert.equal(W.heard(t, ['button', 'is', 'the', 'best', 'part,', 'all', 'there', 'is', 'to', 'it.'], [1, 2], [1, 1], 5).clean, true)
  assert.equal(W.heard(t, ['the', 'best', 'part,', 'really', 'all', 'there'], [1, 2], [1, 1], 3).clean, false)
})
ok('ums and stumbles are found, and words said twice on purpose are not', () => {
  assert.deepEqual(W.slips(ws), [[1, 1], [4, 4]]); assert.deepEqual(W.slips(ws, W.add([], W.span(ws, 1, 1))), [[4, 4]])
  const t = s => W.slips(W.list({ words: s.split(' ').map((w, i) => ({ w, t: i * 0.3 })) })).length
  assert.equal(t('It was very very good'), 0); assert.equal(t('We had had enough'), 0); assert.equal(t('Uh, the album is mm good'), 2); assert.equal(t('I know. I do'), 0)
})
console.log(`\n${n} word editing checks passed`)
