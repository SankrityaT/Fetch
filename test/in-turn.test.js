// Jobs that must never overlap, never do; the list goes ahead of pictures; a failure holds nobody up
const assert = require('assert'), fs = require('fs'), path = require('path')
const inTurn = require('../ui/in-turn')
const wait = ms => new Promise(r => setTimeout(r, ms))
;(async () => {
  let n = 0
  const ok = what => { n++; console.log('  ok   ' + what) }
  { const go = inTurn(), order = []; let on = 0, most = 0
    const job = name => async () => { most = Math.max(most, ++on); await wait(5); on--; order.push(name); return name }
    const got = await Promise.all([go(job('a')), go(job('b')), go(job('c')), go(job('list'), true), go(job('list 2'), true)])
    assert.equal(most, 1); ok('never two at once')
    assert.deepEqual(order, ['a', 'list', 'list 2', 'b', 'c']); ok('a list goes ahead of the pictures waiting, in its own order')
    assert.deepEqual(got, ['a', 'b', 'c', 'list', 'list 2']); ok('each caller gets its own answer') }
  { const go = inTurn(), bad = go(() => { throw new Error('no') }), good = go(() => 7)
    await assert.rejects(bad, /no/); assert.equal(await good, 7); ok('one that fails does not hold up the next') }
  { const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8')
    assert.match(src, /capture\(\(\) => askHelper\(args, args\.length \? 6000 : 15000\), !args\.length\)/); ok('the window helper is asked through it') }
  console.log(`${n} in turn checks passed`)
})().catch(e => { console.error(e); process.exit(1) })
