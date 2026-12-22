// Whether what a launch film says is true of the product, asked of somebody who did not
// write it.
//
// The director has every reason to believe its own lines: it knows what it meant, and the
// line reads well. So when the words change, a second reader is given only the lines and the
// evidence, the text of every page and part Fetch took off the product and what the person
// said, and is asked of each line whether it is exactly so. Nothing here draws or decides:
// this is what the reader is told and what its answer means. No Electron.

const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const file = dir => path.join(dir, 'seen.json')
const load = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return d } }
const tidy = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n)
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" }
// a tag ends at its own bracket and not at one inside a quoted value: a drawing kept in a
// style has hundreds of those, and the words of the screen were lost behind them
const TAG = /<[a-z/!](?:"[^"]*"|'[^']*'|[^'">])*>/gi
const words = html => tidy(String(html || '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(TAG, ' ').replace(/&(#?\w+);/g, (m, e) => ENT[e] || ' '), 1e5)

/** Keep what a page said, the newest look at each address, so a claim can be held to it later. */
function saw(dir, page) {
  const text = tidy([page.title, ...(page.headings || []).map(h => (typeof h === 'string' ? h : h.text || h.name || '')), page.text].filter(Boolean).join(' . '), 3600)
  if (!page.url || !text) return
  const all = [{ url: page.url, text }, ...load(file(dir), []).filter(p => p.url !== page.url)].slice(0, 24)
  try { fs.writeFileSync(file(dir), JSON.stringify(all)) } catch {}
}
const carry = (from, to) => { try { fs.copyFileSync(file(from), file(to)) } catch {} }

/** What each scene says, whole, however many pieces it is set in, beside what it shows. */
function lines(film) {
  return (film.scenes || []).filter(s => s.motion).flatMap(s => {
    const m = s.motion, shows = [...new Set([...String(m.html || '').matchAll(/<piece\b[^>]*?\bname\s*=\s*["']?([\w-]+)|data-piece\s*=\s*["']?([\w-]+)/g)].map(x => x[1] || x[2]))]
    const said = [...(film.kind === 'demo' && s.say ? [tidy(s.say, 400)] : []), ...Object.values(m.words || {}).map(w => tidy(String(w).replace(/\*/g, ''), 300)), words(String(m.html || '').replace(/\{\{[^}]*\}\}|<piece[\s\S]*?<\/piece>|<piece[^>]*>/g, ' ')).slice(0, 300)].filter(t => /\p{L}{2}/u.test(t))
    return said.length ? [{ scene: s.id, line: [...new Set(said)].join(' ').slice(0, film.kind === 'demo' ? 700 : 400), shows }] : []
  })
}
// Moves when a line does, or what it is said beside
const key = film => crypto.createHash('sha1').update(JSON.stringify([2, lines(film)])).digest('hex').slice(0, 12)

const READER = `You check the claims in a short film about a product before it is published in the owner's name. You did not write it and you owe it nothing. You are given the lines, and the evidence: the text of the product's own screens and pages, what the owner said, and pictures of the film itself. Judge from that alone. Use no tools.

For each line decide which it is:
- true: a careful reader who then used the product would find it exactly so. A line that claims nothing, an invitation, a mood, a name, an instruction that works, is true.
- stretch: near the truth and more than the evidence bears.
- unseen: nothing in the evidence shows it.

Be strict about these, because they are how good lines go wrong:
- Who acts. A screen that offers a button to do something is not the product doing it. If it stops and shows "Try again", it stops, and the person can have it try again. It does not try again.
- Reach. Never, always, every, all, any, only, nothing, instantly, anywhere, automatically, without: each needs evidence for its whole reach. A default is not a law.
- Order and cause. After, before, until, because, so.
- Numbers, names, prices, platforms, people.
- Two lines side by side that together say more than either.
Where what the owner said and what the screen shows differ, the screen is right about what the product does today. Where only the owner said it and no screen touches it, it counts as evidence.
The pictures are the film, and the artwork and screens in them are the product's own. A line that only says what is to be seen in the picture beside it, what is there, how many, what colour, is judged by the picture: look and count. If the film says a wrong thing on purpose and then corrects it in view, read the lines together and judge what a viewer is left believing. Words in a picture that are too small to make out prove nothing either way.
Do not judge style, and do not fault a line for leaving things out unless leaving it out misleads.

Answer with a JSON array and nothing else, one entry for each line, in order: {"n": the line's number, "verdict": "true" | "stretch" | "unseen", "why": one short plain sentence naming what the evidence shows, "say": for a line that is not true, the nearest line that is exactly true, no longer than the original}.`

/** What the reader is handed. */
function ask(film, dir, pages = []) {
  const parts = (film.pieces || []).map(p => ({ name: p.name, at: p.at || undefined, says: tidy(words((load(p.file, null) || {}).html), 700) })).filter(p => p.says)
  return `THE PRODUCT: ${film.product.name || 'unnamed'}. ${tidy(film.product.about, 400)}

WHAT THE OWNER SAID:
${tidy(film.brief.ask, 4000)}

THE PRODUCT'S SCREENS, as text:
${parts.map(p => `[${p.name}] ${p.says}`).join('\n') || 'none taken'}

THE PRODUCT'S PAGES, as text:
${load(file(dir), []).map(p => `[${p.url}] ${p.text}`).join('\n').slice(0, 26000) || 'none kept'}

THE LINES, in the order they are seen, each with the screens beside it:
${lines(film).map((l, i) => `${i + 1}. "${l.line}"${l.shows.length ? ` (with ${l.shows.join(', ')})` : ''}`).join('\n')}${pages.length ? `

THE PICTURES, one row for each scene, four moments of it from left to right:
${pages.map((p, i) => `Picture ${i + 1}, from the top: ${p.scenes.join(', ')}`).join('\n')}
The lines belong to these scenes, in order: ${lines(film).map((l, i) => `${i + 1} is ${l.scene}`).join(', ')}.` : ''}`
}

/** The lines it would not put its name to, or null when it gave no usable answer. */
function answer(film, text) {
  const s = String(text || ''), i = s.indexOf('['), j = s.lastIndexOf(']'); if (i < 0 || j < i) return null
  let got; try { got = JSON.parse(s.slice(i, j + 1)) } catch { return null }
  const all = lines(film); if (!Array.isArray(got) || !all.length) return null
  // a line it said nothing about was not checked, so it cannot count as passed
  if (all.some((l, n) => !got.some(g => g && +g.n === n + 1))) return null
  return got.filter(g => g && /^(stretch|unseen)$/.test(g.verdict) && all[g.n - 1]).map(g => ({ scene: all[g.n - 1].scene, line: all[g.n - 1].line, verdict: g.verdict, why: tidy(g.why, 260), say: tidy(g.say, 200) }))
}
/** What is still open, while the lines are the ones that were read. */
const open = film => (film.claims && film.claims.key === key(film) ? film.claims.open : [])

/** Whether there are lines nobody has read yet as they now stand. */
const unread = film => film.kind !== 'walk' && lines(film).length > 0 && !(film.claims && film.claims.key === key(film))

// Words the person typed themselves are theirs. Doubt about one is said to them and never
// handed to the director to rewrite. A slot counts while it still says what they typed.
function typed(film, scenes) {
  const own = { ...(film.own || {}) }
  for (const s of scenes || []) if (s && s.id && s.words) own[s.id] = { ...(own[s.id] || {}), ...s.words }
  return { ...film, own }
}
function theirs(film) {
  const out = {}
  for (const s of film.scenes || []) for (const [k, v] of Object.entries((film.own || {})[s.id] || {})) if (s.motion && s.motion.words && s.motion.words[k] === v) (out[s.id] = out[s.id] || {})[k] = v
  return out
}

const tell = list => `Somebody who did not write these lines checked every one against the product's own screens and pages and what the person told you. These are not exactly true:
${list.map(o => `- ${o.scene}, "${o.line}": ${o.why}${o.say ? ` Nearer: "${o.say}"` : ''}`).join('\n')}
Change each so that it is exactly so, in this film's own voice and no longer than it was, or show the part of the product that proves it. Give any changed line time to be read. Leave everything else as it is, then say in a sentence what you changed.`

module.exports = { unread, typed, theirs, saw, carry, lines, key, READER, ask, answer, open, tell, words }
