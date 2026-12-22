// A Fetch run from source is never the installed one: its own folder, the mock keychain,
// and no way to have one without the other. The packaged app is untouched by any of it.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert')
const devProfile = require('../ui/dev-profile')

let pass = 0, fail = 0
const t = async (name, fn) => { try { await fn(); pass++; console.log('ok   ' + name) } catch (e) { fail++; console.log('FAIL ' + name + ': ' + e.message) } }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fetch-dev-profile-'))
const fake = packaged => {
  const did = [], paths = { appData: tmp, userData: path.join(tmp, 'Fetch') }
  return { did, paths, isPackaged: packaged, getPath: k => paths[k], setPath: (k, v) => { did.push('path'); paths[k] = v }, setName: n => did.push('name ' + n), commandLine: { appendSwitch: s => did.push(s) } }
}
;(async () => {
  await t('the packaged app is left exactly as it is, whatever is in the environment', () => {
    const app = fake(true), env = { FETCH_PROFILE: path.join(tmp, 'x') }
    assert.strictEqual(devProfile(app, env), null)
    assert.deepStrictEqual(app.did, []); assert.deepStrictEqual(env, { FETCH_PROFILE: path.join(tmp, 'x') })
    assert.ok(!fs.existsSync(path.join(tmp, 'x')))
  })
  await t('npm start with nothing set gets a folder of its own and the mock keychain', () => {
    const app = fake(false), env = {}
    const own = devProfile(app, env)
    assert.strictEqual(own, path.join(tmp, 'Fetch Dev')); assert.strictEqual(app.paths.userData, own)
    assert.ok(app.did.includes('use-mock-keychain'))
    assert.strictEqual(env.FETCH_PROFILE, own); assert.strictEqual(env.FETCH_SOCKET, path.join(own, 'agent.sock'))
    assert.strictEqual(app.paths.videos, path.join(own, 'Movies'))
  })
  // The page's modules build the installed app's paths themselves. One that forgets to ask
  // writes a test run's work over the person's own.
  await t('no module reaches the installed app\'s folder, or the real save folder, on a run from source', () => {
    const root = path.join(__dirname, '..'), bad = []
    const files = ['main.js', ...fs.readdirSync(path.join(root, 'ui')).filter(f => f.endsWith('.js')).map(f => 'ui/' + f)]
    for (const f of files) fs.readFileSync(path.join(root, f), 'utf8').split('\n').forEach((l, i) => {
      if (/^\s*(\/\/|\*)/.test(l) || /FETCH_PROFILE/.test(l)) return
      if (/Application Support\/Fetch|'Application Support', 'Fetch'|homedir\(\), ('Movies', 'Fetch'|'\.cambubble)/.test(l)) bad.push(`${f}:${i + 1}`)
    })
    assert.deepStrictEqual(bad, [])
  })
  await t('FETCH_PROFILE names the folder', () => {
    const app = fake(false)
    assert.strictEqual(devProfile(app, { FETCH_PROFILE: path.join(tmp, 'mine') }), path.join(tmp, 'mine'))
    assert.ok(app.did.includes('use-mock-keychain'))
  })
  await t('and it may not name the installed app\'s', () => {
    const app = fake(false)
    assert.throws(() => devProfile(app, { FETCH_PROFILE: path.join(tmp, 'Fetch') }), /installed/)
    assert.deepStrictEqual(app.did, [])
  })
  await t('main.js does it before anything that reads a setting or asks for a key', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8'), at = src.indexOf("require('./ui/dev-profile')(app)")
    assert.ok(at > 0)
    for (const m of src.matchAll(/require\('\.\/([^']+)'\)/g)) if (m[1] !== 'ui/dev-profile') assert.ok(m.index > at, `${m[1]} is required first`)
    assert.ok(src.indexOf("getPath('userData')") > at)
  })
  await t('a run from source never reaches the installed app\'s old Keychain items', async () => {
    const was = process.env.FETCH_PROFILE; process.env.FETCH_PROFILE = tmp
    const cp = require('child_process'), real = cp.execFile, ran = []
    cp.execFile = (...a) => { ran.push(a[0]); a[a.length - 1](new Error('no')) }
    try {
      delete require.cache[require.resolve('../ui/keystore')]
      const e = { app: { getPath: () => path.join(tmp, 'ks') }, safeStorage: { encryptString: s => Buffer.from(s), decryptString: b => String(b) } }
      const k = require('../ui/keystore').store('fetch-elevenlabs', { electron: e })
      assert.strictEqual(await k.get(), null); await k.set('abc'); assert.strictEqual(await k.get(), 'abc'); await k.clear(); assert.strictEqual(await k.get(), null)
      assert.deepStrictEqual(ran, [])
    } finally { cp.execFile = real; delete require.cache[require.resolve('../ui/keystore')]; if (was === undefined) delete process.env.FETCH_PROFILE; else process.env.FETCH_PROFILE = was }
  })
  fs.rmSync(tmp, { recursive: true, force: true })
  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
})()
