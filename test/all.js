// Every suite, each on its own, then one line for all of them.
//
// npm test used to chain the suites with &&, so the first real failure hid every suite
// after it, and a night's run could come back with one red line and thirty suites that
// never ran. This runs them all whatever happens, one after another (several at once
// would fight over ffmpeg and, in shot.test.js, over the capture service), prints each
// suite's own last line, and exits 1 if any of them failed. A suite that exits 2 ran
// nothing wrong but could not check its live half (shot.test.js with the capture service
// down); that is said apart from a failure, and the run exits 2 when it is all there is.
//
//   node test/all.js              every suite
//   node test/all.js tools shot   only the suites whose names contain these words
//   GUARD_SEEDS=20000 npm test    the guard's fuzz over the judge's full range (1500 by default)

const { spawnSync } = require('child_process')
const path = require('path')
const fs = require('fs')

const SUITES = [
  // fmt first: it is the one every other suite's numbers are formatted by, it depends on
  // nothing, and a second of it up front says whether a wrong number anywhere else is
  // this module or the call site. unsplash is next to it because it is the same shape:
  // pure, no network (its client is injected), and no Keychain of the person's touched.
  'fmt', 'unsplash', 'dev-profile', 'launch', 'direction', 'words', 'private',
  'simulator', 'policy', 'simctl', 'fetchdoc', 'shot-doc', 'look', 'levels', 'timeline',
  'plan', 'fit', 'director', 'review', 'memory', 'guidelines', 'trackedit', 'focus', 'beats', 'naming',
  'zoom', 'overlays', 'zoomview', 'motion', 'stage-pick', 'targets', 'guard', 'guard-breaches', 'project-folder', 'lasso', 'pointer',
  'touch', 'chat', 'assist', 'projects', 'project-windows', 'takes', 'recorder', 'library', 'sample',
  ['engine', '/tmp/fetch-test/test.webm'],
  'formats', 'tools', 'shot', 'shot-stage', 'sizes', 'history', 'brake', 'camtake', 'always-allow', 'packaging', 'project-fonts', 'preview-engine', 'project-start', 'playhead', 'ask', 'dead-air', 'cursor-zoom', 'directions',
]

const only = process.argv.slice(2)
const picked = SUITES.map(s => Array.isArray(s) ? s : [s])
  .filter(([name]) => !only.length || only.some(w => name.includes(w)))

// The last line a suite prints that carries a count, which is its own summary in
// whatever words it uses.
const summaryOf = out => {
  const lines = String(out).split('\n').map(l => l.trim()).filter(Boolean)
  for (let i = lines.length - 1; i >= 0; i--) if (/\d+ (passed|checks|tool surface)/.test(lines[i])) return lines[i]
  return lines[lines.length - 1] || ''
}

// Three suites read clips that ./test/fixtures.sh writes to /tmp, and macOS empties /tmp.
// Without them engine and levels fail in words that read like a broken engine, so a
// missing clip is made here first rather than reported as somebody's bug. Made from
// nothing: running the script by hand may borrow a take off the Desktop, but a test run
// nobody asked to do that should not be copying a person's recording into /tmp.
const NEED = ['engine', 'formats', 'levels']
const CLIPS = ['test.webm', 'silence.webm', 'silence-still.webm', 'in.mov', 'in.mkv', 'in.avi', 'in.m4v', 'notes.txt']
if (picked.some(([name]) => NEED.includes(name)) && CLIPS.some(f => !fs.existsSync('/tmp/fetch-test/' + f))) {
  const r = spawnSync('/bin/bash', [path.join(__dirname, 'fixtures.sh')], { encoding: 'utf8', env: { ...process.env, FIXTURES_SYNTHETIC: '1' } })
  console.log(r.status === 0 ? 'made the test clips in /tmp/fetch-test' : 'COULD NOT MAKE THE TEST CLIPS: ' + String(r.stderr).trim().slice(-300))
}

const rows = []
for (const [name, ...args] of picked) {
  const file = path.join(__dirname, `${name}.test.js`)
  const t = Date.now()
  const r = spawnSync(process.execPath, [file, ...args], { encoding: 'utf8', maxBuffer: 64 << 20, env: process.env })
  const out = (r.stdout || '') + (r.stderr || '')
  const code = r.status == null ? (r.signal || 'killed') : r.status
  // a suite skipped something only if it says how many and that is not none, or prints
  // a skip line of its own; "0 SKIPPED" in a summary is a clean run, not a skip
  const skipped = /\b[1-9]\d* SKIPPED\b/.test(out) || /^\s*SKIPPED\b/m.test(out)
  const unchecked = code === 2 && skipped
  rows.push({ name, code, skipped, unchecked, ms: Date.now() - t })
  const mark = code === 0 ? (skipped ? 'skip' : 'ok  ') : unchecked ? 'NOT CHECKED' : 'FAIL'
  console.log(`${mark} ${name.padEnd(12)} ${summaryOf(out)}  (${((Date.now() - t) / 1000).toFixed(1)} s)`)
  if (code !== 0 && !unchecked) {
    // the failing suite's own words, so nobody has to run it again to see what broke
    const fails = out.split('\n').filter(l => /FAIL|Error|assert|not ok/i.test(l)).slice(0, 12)
    for (const l of fails) console.log('       ' + l.trim())
  }
}

const failed = rows.filter(r => r.code !== 0 && !r.unchecked)
const unchecked = rows.filter(r => r.unchecked)
const skipped = rows.filter(r => r.code === 0 && r.skipped)
console.log(`\n${rows.length} suites: ${rows.length - failed.length - unchecked.length} passed, ${failed.length} failed` +
  (unchecked.length ? `, ${unchecked.length} NOT CHECKED (${unchecked.map(r => r.name).join(', ')})` : '') +
  (skipped.length ? `, ${skipped.length} with SKIPPED checks (${skipped.map(r => r.name).join(', ')})` : ''))
if (failed.length) console.log('failed: ' + failed.map(r => `${r.name} (${r.code})`).join(', '))
process.exit(failed.length ? 1 : unchecked.length ? 2 : 0)
