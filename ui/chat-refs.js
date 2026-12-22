// What a message can point at, and how it is told to the agent: recordings, and projects from
// the person's coding tools. Plain functions with no page in them, so the composer
// (ui/ask.js), the chat (ui/chat.js) and test/chat.test.js all read the same ones.
;(function () {
  'use strict'

  // ── what @ can point at ────────────────────────────────────────────────
  // A recording, and since this round a project: a workspace in Conductor or Orca, or
  // a folder Claude Code has worked in. "Record a demo of @majuro" is the person saying
  // which app without knowing its path, so the tag carries what the agent needs to find
  // it: the path, the branch, and a line saying what the thing is.
  //
  // Pure, and above the DOM, so test/chat.test.js can run it under plain node.
  const SOURCE = { conductor: 'Conductor', orca: 'Orca', claude: 'Claude Code' }
  // one folder seen by two tools is one project; the one that knows most names it
  const SOURCE_RANK = { conductor: 0, orca: 1, claude: 2 }
  const ABOUT_MAX = 280

  const timeOf = x => +(x && (x.at || x.lastUsed || x.mtime || x.updatedAt)) || 0
  const oneLine = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim()

  // The index is another module's, so read it the forgiving way: a bare list or
  // { projects }, fields that may be missing, and one folder listed by every tool that
  // has touched it.
  function normProjects(raw) {
    const arr = Array.isArray(raw) ? raw : raw && Array.isArray(raw.projects) ? raw.projects : []
    const byPath = new Map()
    for (const p of arr) {
      if (!p || !p.path) continue
      const source = SOURCE[p.source] ? p.source : 'claude'
      const name = oneLine(p.name) || String(p.path).split('/').filter(Boolean).pop() || p.path
      const one = {
        kind: 'project', source, name, path: String(p.path).replace(/\/+$/, '') || '/',
        // what the person can type after @ to mean it, as the bridge resolves it
        // (ui/agent-bridge.js resolveProject): its id, its handle, or any of its aliases
        id: p.id || null,
        handle: oneLine(p.handle).toLowerCase() || null,
        aliases: Array.isArray(p.aliases) ? p.aliases.map(a => oneLine(a).toLowerCase()).filter(Boolean) : [],
        repo: oneLine(p.repo) || null,
        branch: oneLine(p.branch) || null,
        remote: oneLine(p.remote) || null,
        about: oneLine(p.about || p.description || p.summary).slice(0, ABOUT_MAX) || null,
        at: timeOf(p),
      }
      const had = byPath.get(one.path)
      if (!had) { byPath.set(one.path, one); continue }
      const [a, b] = SOURCE_RANK[one.source] < SOURCE_RANK[had.source] ? [one, had] : [had, one]
      byPath.set(one.path, {
        ...a,
        id: a.id || b.id, handle: a.handle || b.handle, aliases: [...new Set([...a.aliases, ...b.aliases])],
        repo: a.repo || b.repo, branch: a.branch || b.branch, remote: a.remote || b.remote,
        about: a.about || b.about, at: Math.max(a.at, b.at),
      })
    }
    return [...byPath.values()]
  }

  // How well a row answers what was typed: the start of its name, then anywhere in it,
  // then the repo or branch it sits on. Nothing typed ranks everything alike.
  function matchRank(item, q) {
    if (!q) return 0
    const name = String(item.name).toLowerCase()
    if (name.startsWith(q)) return 0
    if (name.includes(q)) return 1
    const also = [item.repo, item.branch, item.kind === 'project' ? item.path.split('/').slice(-2).join('/') : '']
    return also.some(s => s && String(s).toLowerCase().includes(q)) ? 2 : -1
  }

  // Recordings and projects in one list: best match first, and among equals the most
  // recent, whichever kind it is.
  function mentionItems(recordings, projects, q, limit) {
    q = String(q || '').toLowerCase()
    const all = (recordings || []).map(r => ({ ...r, kind: 'recording', at: timeOf(r) }))
      .concat(normProjects(projects))
    return all
      .map(x => ({ x, r: matchRank(x, q) }))
      .filter(o => o.r >= 0)
      .sort((a, b) => a.r - b.r || b.x.at - a.x.at)
      .slice(0, limit || 8)
      .map(o => o.x)
  }

  // What rides on the message and is kept in the chat's log (userData/chat.jsonl), so
  // only what the chip draws and the turn needs to find it again: never the description
  // or the remote. Those are another tool's data about another project; main reads them
  // from the index for the prompt of the turn that tagged it (agent-bridge projectTurn)
  // and nothing writes them down.
  function tagFor(item) {
    if (item.kind !== 'project') return { name: item.name, path: item.path }
    const t = { kind: 'project', name: item.name, path: item.path, source: item.source }
    if (item.branch) t.branch = item.branch
    return t
  }

  // "@majuro record a demo" typed straight through, without stopping on the picker,
  // still tags majuro. Only an exact, unambiguous name counts, by the same rule the
  // bridge resolves a project by (its id, its name, its handle or any alias): a guess
  // here would point the agent at the wrong project with the person's authority, and a
  // word two projects answer to tags neither.
  const answersTo = (x, raw, word) => String(x.name).toLowerCase() === word ||
    (x.kind === 'project' && (x.id === raw || x.handle === word || (x.aliases || []).includes(word)))
  function bareMentions(text, recordings, projects) {
    const out = []
    const re = /(^|\s)@([^\s@]+)/g
    const pool = (recordings || []).map(r => ({ ...r, kind: 'recording' })).concat(normProjects(projects))
    let m
    while ((m = re.exec(String(text || '')))) {
      const raw = m[2].replace(/[.,;:!?)]+$/, '')
      const word = raw.toLowerCase()
      const hits = pool.filter(x => answersTo(x, raw, word))
      if (hits.length === 1 && !out.some(t => t.path === hits[0].path)) out.push(tagFor(hits[0]))
    }
    return out
  }

  // record_start and take_shot take project and find its window themselves
  // (ui/project-windows.js). The path is what the tag carries and it names one project
  // and no other, so it is what the agent passes.
  const PROJECT_HOW =
    'To record or capture one of these, call record_start or take_shot with project set to its path; Fetch finds ' +
    'its running window at that moment. Do not ask the person for a path or a window id; they tagged the project ' +
    'so they would not have to.'

  // The prompt lines for what was tagged. Recordings go as exact paths, as before.
  // Projects go with where they are, so "record a demo of @majuro" has something to act
  // on. What each one is, in its own words, and what runs from it, main adds from the
  // index as the turn starts (agent-bridge projectTurn), so none of it is kept here.
  function tagPrompt(tags) {
    const recs = (tags || []).filter(t => t.kind !== 'project')
    const projs = (tags || []).filter(t => t.kind === 'project')
    let s = ''
    if (recs.length) s += '\n\nRecordings the user tagged:\n' + recs.map(t => `- ${t.name}: ${t.path}`).join('\n')
    if (projs.length) {
      s += '\n\nProjects the user tagged:\n' + projs.map(t => {
        const where = [SOURCE[t.source] || 'Project', t.branch ? `branch ${t.branch}` : ''].filter(Boolean).join(', ')
        return `- ${t.name}: ${t.path}\n  ${where}`
      }).join('\n') + '\n' + PROJECT_HOW
    }
    return s
  }

  // A still is a Shot and a video a Recording, the Library's words, and both go by the
  // Library's title: the name without its extension.
  const STILL_RE = /\.(png|jpe?g|heic|webp|tiff?|bmp)$/i
  const isStill = r => STILL_RE.test(String((r && (r.path || r.name)) || ''))
  const titleOf = r => String(r.name || '').replace(/\.[^.]+$/, '') || String(r.name || '')

  const refs = { SOURCE, normProjects, mentionItems, tagFor, bareMentions, tagPrompt, matchRank, isStill, titleOf }
  if (typeof module !== 'undefined' && module.exports) module.exports = refs
  if (typeof window !== 'undefined') window.ChatRefs = refs
})()
