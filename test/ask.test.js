// The one composer (ui/ask.js) and what it hands on: which copy of a product a film is
// made of (ui/film/source.js), and what a person pointed at.
//
// The case at its heart happened. The box said a film would be of the newer branch, the
// person had just chosen it, and the film was made of the old one: the box empties itself
// before its message is read, and emptying it forgot the choice.
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm')
const { execFileSync } = require('child_process')
const ROOT = path.join(__dirname, '..')
let pass = 0, fail = 0
const is = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`}`) }

// ── every box is the same box ──────────────────────────────────────────────
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), html = read('control.html'), studio = read('ui/film/studio.js'), chat = read('ui/chat.js')
const at = f => html.indexOf(`src="./ui/${f}"`)
is('the page loads the composer before the places that use it', at('bussin/bussin.js') > 0 && at('bussin/bussin.js') < at('ask.js') && at('ask.js') < at('chat.js') && at('ask.js') < at('film/studio.js'), true)
is('new film and a film\'s page use it', (studio.match(/Ask\.mount\(/g) || []).length, 2)
is('record and the chat use it', (chat.match(/Ask\.mount\(/g) || []).length, 2)
is('no other box is left on the page', /<textarea/.test(html), false)

// ── the box, with a stand-in for what draws it ─────────────────────────────
function box({ looks = {}, slow = 0 } = {}) {
  const asked = [], store = {}
  let draft = null, props = null
  const invoke = async (ch, a) => {
    if (ch === 'film-source') { asked.push(a); await new Promise(r => setTimeout(r, slow)); const v = looks[a.pick || a.at]; return v ? { ok: true, value: { at: a.at, ...v } } : { ok: false, error: 'gone' } }
    if (ch === 'chat-engines') return [{ id: 'claude' }]
    if (ch === 'chat-models') return [{ id: 'claude', label: 'Claude Code', models: [{ id: 'm1', label: 'One', efforts: ['low', 'high'] }, { id: 'm2', label: 'Two', efforts: [] }] }]
    return []
  }
  const window = { addEventListener() {}, dispatchEvent() {}, savePrefs: p => { window.prefs = { ...window.prefs, ...p }; window.saved = p }, prefs: { chatModel: { engine: 'claude', model: 'm1', effort: 'low' } }, ChatRefs: require('../ui/chat-refs') }
  const put = d => { draft = { ...draft, ...d }; props.onDraft(draft) }
  const Bussin = {
    split: (t, ms) => ms.filter(m => t.includes(`@${m.name}`)).map(ref => ({ ref })),
    composer: (host, p) => { props = p; draft = { text: '', mentions: [], attachments: [], model: '', mode: '', ...p.start }; return { set: x => { Object.assign(props, x) }, box: { draft: () => draft, change: put, type: text => put({ text }), focus() {}, take() {} }, off() {} } },
  }
  const ctx = { window, Bussin, console, setTimeout, clearTimeout, URL, Date, JSON, Math, Promise, CustomEvent: class {}, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v }, removeItem: k => { delete store[k] } }, require: n => (n === 'electron' ? { ipcRenderer: { invoke }, webUtils: {} } : require(n)) }
  vm.createContext(ctx); vm.runInContext(read('ui/model-picker.js'), ctx); ctx.modelPicker = window.modelPicker; vm.runInContext(read('ui/ask.js'), ctx)
  const got = [], host = { addEventListener() {} }
  const ask = window.Ask.mount(host, { key: 'k', product: true, can: ['project', 'film'], onSend: m => { got.push(m) } })
  // as the real one does it: emptied first, then handed over
  const send = () => { const d = draft; put({ text: '', mentions: [], attachments: [] }); return props.onSend(d, { now: false }) }
  return { ask, got, asked, send, put, props: () => props, window, store }
}
const P = { id: 'project:/p', name: 'Marlow', icon: 'folder', data: { kind: 'project', name: 'Marlow', path: '/p' } }
const say = { text: 'A film of @Marlow', mentions: [P] }
const old = { name: 'p', icon: 'branch', value: 'dir:/p', says: 'main', use: { url: 'http://localhost:1' } }, newer = { name: 'p2', icon: 'play', value: 'run:2:/p2', says: 'new', use: { url: 'http://localhost:2' } }
const nap = ms => new Promise(r => setTimeout(r, ms))

;(async () => {
  let b = box({ looks: { '/p': old, 'run:2:/p2': newer } })
  b.put(say); await nap(20)
  is('naming a project says what would be filmed', b.props().source.says, 'main')
  await b.props().onSource('run:2:/p2')
  is('choosing another copy says so', b.props().source.says, 'new')
  await b.send()
  is('the film is of the copy that was chosen', b.got[0].source.use.url, 'http://localhost:2')
  is('under the name it was picked by', b.got[0].source.name, 'Marlow')
  is('what was pointed at goes with it', b.got[0].refs, [P.data])
  b.put(say); await nap(20); await b.send()
  is('the next film starts from a fresh look', b.got[1].source.use.url, 'http://localhost:1')

  b = box({ looks: { '/p': old, 'start:/p2': newer }, slow: 40 })
  b.put(say); await nap(80); b.props().onSource('start:/p2'); await b.send()
  is('sent while it is still starting, it waits for that copy', b.got[0].source.use.url, 'http://localhost:2')

  b = box({ looks: { '/p': old }, slow: 30 }); b.put(say); await b.send()
  is('sent before the look has finished, it is still known', b.got[0].source.use.url, 'http://localhost:1')

  b = box({ looks: { '/p': old } }); b.put(say); await nap(20); b.props().onSourceOff(); await b.send()
  is('a product taken off stays off', b.got[0].source, null)

  b = box({ looks: { '/p': { ...old, use: null, warn: 'not running' } } }); b.put(say); await nap(20); await b.props().onSource('start:/p')
  is('one that would not start keeps its name and says why', [b.props().source.name, b.props().source.warn], ['Marlow', 'gone'])

  b = box({ looks: { 'https://marlow.app': old } }); b.put({ text: 'Show marlow.app, please' }); await nap(760)
  is('an address in the words is a product too', b.asked[0].at, 'https://marlow.app')
  b.put({ text: 'Show it. And a file.txt' }); await nap(20)
  is('a file name is not', b.props().source, null)

  b.put({ model: 'm2', effort: undefined })
  is('a model picked here is the whole app\'s', b.window.saved, { chatModel: { engine: 'claude', model: 'm2', effort: null } })
  b.props().onLine([{ id: 'q', text: 'later', mentions: [], attachments: [{ id: 'a', name: 'x.png', path: '/x.png', preview: 'blob:1' }] }])
  is('a message waiting in line is kept, without its throwaway picture', JSON.parse(b.store['ask.k.line'])[0].attachments, [{ id: 'a', name: 'x.png', path: '/x.png' }])

  // ── which copy is newest, asked of real folders ───────────────────────────
  const Source = require('../ui/film/source'), tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fetch-source-'))), a = path.join(tmp, 'app'), n = path.join(tmp, 'app-new')
  const git = (dir, when, ...x) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...x], { env: { ...process.env, GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when } })
  fs.mkdirSync(a); fs.writeFileSync(path.join(a, 'x'), '1'); git(a, '2026-01-01T00:00:00Z', 'init', '-q', '-b', 'main'); git(a, '2026-01-01T00:00:00Z', 'add', '.'); git(a, '2026-01-01T00:00:00Z', 'commit', '-qm', 'a')
  git(a, '2026-01-01T00:00:00Z', 'worktree', 'add', '-q', '-b', 'new', n); fs.writeFileSync(path.join(n, 'y'), '1'); git(n, '2026-02-01T00:00:00Z', 'add', '.'); git(n, '2026-02-01T00:00:00Z', 'commit', '-qm', 'b')
  let all = await Source.copies(a, [])
  is('the newest copy comes first, whichever was asked about', all.map(c => c.branch), ['new', 'main'])
  fs.writeFileSync(path.join(a, 'x'), '2'); all = await Source.copies(a, [])
  is('work not committed counts as work', [all[0].branch, all[0].open], ['main', 1])
  const before = fs.statSync(path.join(a, '.git/index')).mtimeMs; await Source.copies(a, [])
  is('looking writes nothing in the folder', fs.statSync(path.join(a, '.git/index')).mtimeMs, before)
  fs.rmSync(tmp, { recursive: true })
  const now = new Date(2026, 11, 22, 10).getTime()
  is('times are said as a person would', [30e3, 5 * 6e4, 3 * 36e5, 26 * 36e5, 20 * 864e5].map(d => Source.ago(now - d, now)), ['just now', '5 minutes ago', '3 hours ago', 'yesterday', '2 Dec'])

  // ── a film copied, put aside and taken back ───────────────────────────────
  const Store = require('../ui/film/store'), Doc = require('../ui/film/doc'), home = fs.mkdtempSync(path.join(os.tmpdir(), 'fetch-films-'))
  Store.setRoot(() => home)
  const one = Store.create({ name: 'Tea: a film', kind: 'walk' }); Store.change(one.id, f => Doc.write(f, [{ title: 'A', say: 'First' }, { title: 'B', say: 'Second' }]).film)
  const was = Store.dirOf(one.id), shot = path.join(was, 's1.mov'); fs.writeFileSync(shot, 'x'); Store.change(one.id, f => { f.scenes[0].take = { file: shot, at: 1 }; return f })
  const two = Store.copy(one.id), dir = Store.dirOf(two)
  is('a copy is its own film, with its own footage', [Store.get(two).name, dir !== was, Store.get(two).scenes[0].take.file === path.join(dir, 's1.mov'), fs.existsSync(path.join(dir, 's1.mov')), Store.get(one.id).scenes[0].take.file === shot], ['Tea: a film copy', true, true, true, true])
  const t = Doc.twin(Store.get(two), 'S1'); is('a scene copied stands right after itself', [t.id, t.film.scenes.map(x => x.title)], ['S3', ['A', 'A', 'B']])
  const x = Store.aside(two); is('put aside, it is in no list', [Store.list().length, fs.existsSync(dir), Store.waiting().length], [1, false, 1])
  Store.putBack(x.at, x.from); is('and it comes back as it was', [Store.list().length, Store.get(two).name, fs.existsSync(path.join(dir, 's1.mov')), Store.waiting().length], [2, 'Tea: a film copy', true, 0])
  fs.rmSync(home, { recursive: true })

  // ── one search, and every key it names is a key Fetch has ─────────────────
  const main = read('main.js'), find = read('ui/find.js'), named = [...find.matchAll(/keys: 'mod\+(.+?)'/g)].map(m => m[1].replace('\\\\', '\\')).filter(k => k !== 'K')
  is('every key shown in the search is in the menu bar or its own page', named.filter(k => !main.includes(`'Command+${k}'`) && !(k === '\\' && read('ui/shell.js').includes("e.metaKey"))), [])
  is('and the search has its own', main.includes("'Command+K', click: shortcut('find')"), true)

  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
})()
