// What a film would be made from, and how recent it is. Main-process module.
//
// A product has more than one place it can be seen: a server running now, a folder with
// three branches checked out beside it, a site that was last put up in the autumn. A film
// of the wrong one is a film of a product that no longer exists, and nobody notices until
// the end. So before anything is directed this looks at all of them, says which one would
// be filmed and when it was last worked on, and hands the rest over to choose from.
//
// It only reads. Git is asked with --no-optional-locks, so nothing is written in a folder
// somebody may be working in; nothing is fetched, switched or built. The one thing it can
// start is a project's own dev server, and only when the person presses the row that says so.

const fs = require('fs')
const path = require('path')
const { execFile } = require('child_process')
const Projects = require('../projects')
const Windows = require('../project-windows')
const Start = require('../project-start')

const HOME = require('os').homedir()
const run = (cmd, args, ms = 5000) => new Promise(ok => execFile(cmd, args, { timeout: ms, maxBuffer: 4e6 }, (e, out) => ok(e && !out ? '' : String(out || ''))))
const git = (dir, ...a) => run('/usr/bin/git', ['--no-optional-locks', '-C', dir, ...a])
const tidy = p => String(p || '').replace(HOME, '~')
const MOST = 40                    // copies of one project looked at, newest folders first

/** "just now", "3 hours ago", "yesterday", "8 Dec": a time as a person would say it. */
function ago(t, now = Date.now()) {
  if (!t) return ''
  const m = Math.round((now - t) / 60000)
  if (m < 2) return 'just now'
  if (m < 60) return `${m} minutes ago`
  if (m < 60 * 20) return `${Math.max(1, Math.round(m / 60))} hour${Math.round(m / 60) === 1 ? '' : 's'} ago`
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5)
  if (days <= 1) return 'yesterday'
  const d = new Date(t)
  return `${d.getDate()} ${d.toLocaleString('en', { month: 'short' })}${d.getFullYear() === new Date(now).getFullYear() ? '' : ` ${d.getFullYear()}`}`
}

/** One checkout: its branch, and when it was last really worked on, changes not yet committed included. */
async function copy(dir) {
  const [head, dirty] = await Promise.all([git(dir, 'log', '-1', '--format=%h %ct %D'), git(dir, 'status', '--porcelain', '-uno')])
  const m = /^(\S+) (\d+) ?(.*)$/m.exec(head); if (!m) return null
  let at = +m[2] * 1000, open = 0
  for (const l of dirty.split('\n').filter(Boolean).slice(0, 60)) { open++; try { at = Math.max(at, fs.statSync(path.join(dir, l.slice(3).replace(/^.* -> /, '').replace(/^"|"$/g, ''))).mtimeMs) } catch {} }
  const on = /HEAD -> ([^,]+)/.exec(m[3])
  return { path: dir, commit: m[1], branch: on ? on[1] : null, at, open }
}
/** Every checkout of the same project: its worktrees, and other clones the index knows. */
async function copies(dir, index) {
  const out = await git(dir, 'worktree', 'list', '--porcelain')
  const seen = new Set([dir]), mine = index.find(p => p.path === dir)
  for (const m of out.matchAll(/^worktree (.+)$/gm)) seen.add(m[1])
  for (const p of index) if (mine && mine.remote && p.remote === mine.remote) seen.add(p.path)
  const there = [...seen].filter(p => { try { return fs.statSync(p).isDirectory() } catch { return false } })
    .map(p => { let t = 0; try { t = fs.statSync(p).mtimeMs } catch {} return { p, t } }).sort((a, b) => (b.p === dir) - (a.p === dir) || b.t - a.t).slice(0, MOST)
  const got = []
  for (let i = 0; i < there.length; i += 8) got.push(...await Promise.all(there.slice(i, i + 8).map(x => copy(x.p))))
  return got.filter(Boolean).sort((a, b) => b.at - a.at)
}

/** Web servers running on this Mac now, with the folder each one was started in. */
async function servers() {
  const heard = Windows.parseListen(await run('/usr/sbin/lsof', ['-nP', '-a', '-iTCP', '-sTCP:LISTEN', '-Fpcn'], 8000))
    .filter(l => +l.port >= 1024 && +l.pid !== process.pid && /^(\*|127\.0\.0\.1|localhost|\[?::1\]?|\[::\])$/.test(l.host))
  const pids = [...new Set(heard.map(l => String(l.pid)))]; if (!pids.length) return []
  const cwds = Windows.parseCwds(await run('/usr/sbin/lsof', ['-a', '-d', 'cwd', '-p', pids.join(','), '-Fpn'], 8000)), by = new Map()
  for (const l of heard) { const cwd = cwds[l.pid]; if (cwd && cwd !== '/' && cwd !== HOME && !by.has(l.port)) by.set(l.port, { port: +l.port, cwd }) }
  return [...by.values()]
}
/** Only something that answers with a page can be filmed. An API on the next port cannot. */
const page = port => new Promise(ok => {
  const req = require('http').get({ host: 'localhost', port, path: '/', timeout: 1800, headers: { accept: 'text/html' } }, r => {
    let b = ''; const html = /html/.test(r.headers['content-type'] || '') || r.statusCode >= 300 && r.statusCode < 400
    r.on('data', d => { b += d; if (b.length > 40000) req.destroy() }); r.on('close', () => ok(html ? { title: Windows.titleOf(b) || '' } : null)); r.on('error', () => ok(null))
  })
  req.on('timeout', () => req.destroy()); req.on('error', () => ok(null))
})

const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return null } }
function siteOf(dir) {
  const h = (readJson(path.join(dir, 'package.json')) || {}).homepage
  if (h && /^https?:\/\//.test(h) && !/github\.com|npmjs/.test(h)) return h
  for (const f of ['CNAME', 'public/CNAME']) try { const t = fs.readFileSync(path.join(dir, f), 'utf8').trim(); if (/^[\w.-]+\.\w+$/.test(t)) return `https://${t}` } catch {}
  return null
}
// How the product says it should look and sound, in its own files, for the director
const BRAND = ['BRAND.md', 'DESIGN.md', 'docs/BRAND.md', 'docs/DESIGN.md', 'STYLE.md', 'PRODUCT.md', 'README.md']
function brandOf(dir) {
  const out = []
  for (const f of BRAND) { const t = Projects.readHead(fs, path.join(dir, f), 2600, HOME, [dir]); if (t && out.length < 2) out.push(`${f}:\n${t.replace(/!\[[^\]]*\]\([^)]*\)|<[^>]+>/g, '').trim()}`) }
  return out.join('\n\n').slice(0, 5000)
}

const started = new Map()          // folder -> { url, stop } for servers Fetch started, stopped when it quits
const nameOf = c => (c.branch ? c.branch.split('/').pop() : path.basename(c.path))
const inside = (a, root) => a === root || a.startsWith(root + path.sep)

/**
 * Everywhere this product can be filmed from, newest first, and which one would be.
 * `at` is a folder or an address; `pick` is a row the person chose.
 */
async function look({ at, pick = null }) {
  const index = await Projects.projectIndexAsync().catch(() => [])
  const web = /^https?:\/\//.test(at)
  const live = await servers()
  let dir = web ? null : at
  if (web) {
    const u = new URL(at), here = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname)
    if (here) { const s = live.find(x => x.port === +(u.port || 80)); if (!s) return { at, name: u.host, icon: 'web', says: 'Nothing is running there', warn: `Nothing answers at ${u.host}. Start it, then come back to this window.`, gone: true }; const root = (await git(s.cwd, 'rev-parse', '--show-toplevel')).trim(); dir = root || s.cwd } else {
      const own = index.find(p => { const h = siteOf(p.path); try { return h && new URL(h).host.replace(/^www\./, '') === u.host.replace(/^www\./, '') } catch { return false } })
      if (!own) return { at, name: u.host.replace(/^www\./, ''), icon: 'web', says: 'The site as it is online now', value: `web:${at}`, use: { url: at } }
      dir = own.path
    }
  }
  if (!fs.existsSync(dir)) return { at, name: path.basename(dir), icon: 'folder', says: 'That folder is not there any more', gone: true }
  const all = await copies(dir, index), mine = all.find(c => c.path === dir) || null
  const known = index.find(p => p.path === dir)
  const rows = [], put = (id, o) => { if (!rows.some(r => r.id === id)) rows.push({ id, ...o }) }

  const roots = (all.length ? all : [{ path: dir, at: 0 }]).slice().sort((a, b) => b.path.length - a.path.length), up = []
  await Promise.all(live.map(async s => { const c = roots.find(r => inside(s.cwd, r.path)); if (!c) return; const p = await page(s.port); if (p && !/^Inspectable/.test(p.title)) up.push({ s, c, p }) }))
  up.sort((a, b) => b.c.at - a.c.at)
  // an address goes by what its page calls itself, a folder by its own name
  const titled = web && (up.find(x => sameAt(`http://localhost:${x.s.port}`, at.replace('127.0.0.1', 'localhost'))) || {}).p
  const name = (titled && titled.title && titled.title.split(/\s[|\u2013\u2014:\u00b7-]\s/)[0].slice(0, 40)) || (known && known.name) || path.basename(dir)
  for (const { s, c } of up) put(`run:${s.port}:${c.path}`, { name: `localhost:${s.port}`, note: `${nameOf(c)}, worked on ${ago(c.at)}`, icon: 'play', group: 'Running now', c, use: { url: `http://localhost:${s.port}` } })
  for (const c of (all.length ? all : [{ path: dir, at: 0 }]).slice(0, 8)) {
    if (up.some(x => x.c.path === c.path)) continue
    const plan = Start.planStart(c.path)
    put(`dir:${c.path}`, { name: nameOf(c), note: `${c.at ? `Worked on ${ago(c.at)}` : tidy(c.path)}${c.open ? `, ${c.open} not committed` : ''}`, icon: 'branch', group: 'On this Mac', c, plan })
  }
  const site = (web && !/localhost|127\.0\.0\.1/.test(at) && at) || siteOf(dir)
  if (site) put(`web:${site}`, { name: new URL(site).host.replace(/^www\./, ''), note: 'The site as it is online now', icon: 'web', group: 'Online', use: { url: site } })

  // What was pointed at, if it can be filmed as it stands. Else whatever of it is running.
  const of = d => rows.find(r => r.c && r.c.path === d && r.use) || rows.find(r => r.c && r.c.path === d)
  const row = (pick && rows.find(r => r.id === pick)) || (web && rows.find(r => r.use && sameAt(r.use.url, at))) || of(dir) || rows[0]
  const c = row.c, best = all[0], days = c && best ? (best.at - c.at) / 864e5 : 0
  const newer = c && best && best.path !== c.path && days > 0.02 ? `A newer copy is here: ${nameOf(best)}, worked on ${ago(best.at)}.` : null
  const older = !c && best ? `Your own copy was worked on ${ago(best.at)}. The site may be behind it.` : null
  const how = !row.use ? (row.plan && row.plan.ok ? 'It is not running.' : 'It is not running, and nothing in it says how it starts. Start it, or give Fetch its address.') : null
  const options = rows.map(r => ({ id: r.id, name: r.name, note: r.note, icon: r.icon, group: r.group }))
  if (row.plan && row.plan.ok) options.unshift({ id: `start:${c.path}`, name: `Start ${nameOf(c)}`, note: `Runs ${row.plan.says} in ${tidy(c.path)}`, icon: 'run', group: 'To film it' })
  // The one or two presses that put a warning right, beside it
  const acts = []
  if (row.plan && row.plan.ok) acts.push({ id: `start:${c.path}`, name: 'Start it' })
  if ((newer || older) && best) { const b = of(best.path); if (b && b.id !== row.id) acts.push({ id: b.id, name: `Use ${nameOf(best)}` }) }
  return {
    acts, at, name, icon: row.icon, value: row.id, options: options.length > 1 || !row.use ? options : [],
    // the page somebody gave is the page to film, and not the front door of the same place
    use: web && row.use && row.use.url && sameAt(row.use.url, at) ? { ...row.use, url: at } : row.use || null,
    says: [c ? nameOf(c) : row.name, c ? `worked on ${ago(c.at)}` : 'as it is online now', row.use && c ? row.name : null].filter(Boolean).join(', '),
    warn: [how, newer || older].filter(Boolean).join(' ') || null,
    source: { path: c ? c.path : dir, branch: c ? c.branch : null, commit: c ? c.commit : null, at: c ? c.at : null, open: c ? c.open : 0, version: (readJson(path.join(c ? c.path : dir, 'package.json')) || {}).version || null, about: (known && known.about) || '', newer: newer || older },
  }
}
const sameAt = (a, b) => { try { return new URL(a).host === new URL(b.replace('127.0.0.1', 'localhost')).host } catch { return false } }

// What a dev server prints when it fails is a page of stack. The one line of it that says why is enough here.
const plain = (m, says) => { const why = /(?:^|\s)((?:[A-Z]\w*)?Error: .+?)(?=\s+at\s|\s{2,}|\n|$)/.exec(m) || /((?:command not found|Cannot find|Missing|ENOENT)[^\n]{0,140})/i.exec(m)
  return why ? `${says} stopped: ${why[1].replace(/^Error: /, '').slice(0, 170)}` : m.length < 200 ? m : `${says} stopped before it served a page. Start it yourself, then come back to this window.` }

/** Runs a project's own dev server, because the person pressed the row that says it will. */
async function start(dir) {
  if (started.has(dir)) return started.get(dir).url
  const plan = Start.planStart(dir); if (!plan.ok) throw new Error(plan.why)
  const r = await Start.run(plan).catch(e => { throw new Error(plain(e.message, plan.says)) }); started.set(dir, r)
  return r.url
}
const quit = () => { for (const s of started.values()) try { s.stop() } catch {} started.clear() }

module.exports = { look, start, quit, ago, brandOf, copies, siteOf }
