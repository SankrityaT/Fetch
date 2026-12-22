// What an agent can do to a film. Merged into the bridge's ops (ui/agent-bridge.js), so
// the crew in the app and an agent in somebody's terminal have the same hands.
//
// Two things are the person's and stay theirs. Which product the set may open: an address
// an agent brings is asked about once, by name. And any step that would change something
// real: an agent cannot mark one as allowed, and one that says it is allowed is written
// down without that.

const fs = require('fs')
const path = require('path')
const Doc = require('./doc')
const Store = require('./store')
const Set_ = require('./set')
const Service = require('./service')
const Roll = require('./motion/roll')
const Direction = require('./motion/direction')
const Crew = require('./crew')
const proc = require('../../processor')

const yes = new Set()               // hosts the person said yes to, until Fetch quits
const hostOf = u => { try { return new URL(Set_.address(u)).host } catch { return null } }

module.exports = ({ askPerson, prefs }) => {
  async function mayOpen(film, ctx, url = film.product.url) {
    const host = hostOf(url)
    if (!host) throw new Error('This film has no address yet. Set one with film_set, product.url: a site, or localhost and its port.')
    if (film.brief.host === host || yes.has(host) || String(film.brief.ask || '').toLowerCase().includes(host.replace(/^www\./, ''))) return
    if ((prefs() || {}).recordAccess === 'open') return
    const who = (ctx && ctx.client) || 'An agent'
    const a = await askPerson(`${who} wants to film ${host}`, `Fetch would open ${host} in its own hidden browser, click through it as the script says, and film that. It stays on this one site, and stops before anything that pays, sends or deletes.`, null, false, 'Allow this site')
    if (a === 'no' || !a) throw new Error(`The person did not allow ${host}. Leave it, and ask them what they would like instead.`)
    yes.add(host)
  }
  const film = args => Store.get(String(args.film || (Store.list()[0] || {}).id || ''))
  // The film in as few words as an agent needs, always the whole truth about its state
  const brief = (f, full) => {
    const v = Service.view(f.id)
    if (Doc.composed(v)) return { film: v.id, kind: v.kind, ...(v.kind === 'demo' ? { features: v.features, features_chosen_by_the_person: v.chosen, voice: v.voice.kind, captions: v.captions, stage: (r => [r.w, r.h])(Doc.room(v)) } : {}), name: v.name, folder: v.dir, product: { name: v.product.name, url: v.product.url, about: v.product.about, colours: v.product.colours, palette: v.product.palette, font: v.product.font, character: v.product.character }, direction: v.direction, aspect: v.aspect, bpm: v.bpm, mood: v.mood, seconds: v.seconds, meant_seconds: v.brief.seconds, next: v.next.do,
      pieces: v.pieces.map(p => ({ name: p.name, w: p.w, h: p.h })),
      scenes: v.scenes.filter(s => s.motion).map(s => ({ id: s.id, title: s.title, ...(v.kind === 'demo' ? { feature: s.feature || undefined, say: s.say, say_at: s.sayAt || undefined } : {}), seconds: s.seconds, beats: s.motion.beats, enter: s.motion.enter, energy: s.motion.energy, words: s.motion.words, ...(full === true || (Array.isArray(full) && full.includes(s.id)) ? { ground: s.motion.ground, ink: s.motion.ink, html: s.motion.html, css: s.motion.css, js: s.motion.js } : {}) })),
      ...(v.cut ? { cut: { path: v.cut.file, seconds: v.cut.seconds, up_to_date: v.fresh } } : {}), notes: v.notes }
    return { film: v.id, name: v.name, folder: v.dir, product: { name: v.product.name, url: v.product.url, about: v.product.about, colours: v.product.colours }, look: v.look, aspect: v.aspect, captions: v.captions, music: v.music, voice: v.voice.kind,
      seconds: v.seconds, meant_seconds: v.brief.seconds, next: v.next.do,
      scenes: v.scenes.map(s => ({ id: s.id, kind: s.kind, ...(s.title ? { title: s.title } : {}), say: s.say, ...(s.kind === 'card' ? { card: s.card } : { show: s.show, by: s.by, steps: s.steps, shot: s.shot, focus: s.focus }), join: s.join, state: s.state, seconds: s.seconds,
        ...(s.take && s.take.failed ? { failed: s.take.failed } : {}) })),
      ...(v.cut ? { cut: { path: v.cut.file, seconds: v.cut.seconds, up_to_date: v.fresh } } : {}), notes: v.notes }
  }
  // An agent's step keeps a yes the person already gave to that same step, and never brings one
  const unallowed = (f, list) => (Array.isArray(list) ? list : []).map(s => {
    if (!s || !Array.isArray(s.steps)) return s
    const had = (f.scenes.find(x => x.id === s.id) || { steps: [] }).steps.filter(x => x.allowed)
    return { ...s, steps: s.steps.map(x => { if (!x || typeof x !== 'object') return x; const { allowed, ...rest } = x; return had.some(h => h.do === rest.do && h.on === rest.on) ? { ...rest, allowed: true } : rest }) }
  })

  return {
    async 'film.list'() { return { films: Service.list().map(f => ({ film: f.id, name: f.name, scenes: f.scenes, seconds: f.seconds, next: f.next.do, updated: new Date(f.updated).toISOString() })) } },
    async 'film.get'(args = {}) {
      const f = film(args), out = brief(f, args.scenes || (args.code ? true : null))
      if (Array.isArray(args.parts) && args.parts.length) out.inside = args.parts.slice(0, 6).map(n => { const p = f.pieces.find(x => x.name === n); if (!p) return { name: n, missing: true }; let it = {}; try { it = JSON.parse(fs.readFileSync(p.file, 'utf8')) } catch {}; return { name: n, w: p.w, h: p.h, inside: p.parts, elements: 'each line: its number (use [data-e="n"]), x,y, size, its own words', tree: (it.tree || []).join('\n') } })
      return out
    },
    async 'film.look'(args = {}, ctx) {
      const f = film(args)
      if (args.url && !f.product.url) { await mayOpen(f, ctx, args.url) } else await mayOpen(f, ctx)
      const r = await Service.look(f.id, args.url || null)
      return { title: r.title, url: r.url, headings: r.headings, can_press: r.actions, can_fill: r.fields, text: r.text, colours: { ...r.style.colours, palette: r.style.palette }, typefaces: { headings: r.style.font, text: r.style.body }, character: r.style.character, page_height: r.height, view: r.view, image: r.picture }
    },
    async 'film.write'(args = {}) {
      if (!Array.isArray(args.scenes) || !args.scenes.length) throw new Error('Send scenes: a list, in order. A scene with an id changes that scene; one without is new.')
      const kind = args.scenes.some(q => q && q.html) ? 'launch' : args.scenes.some(q => q && (q.steps || q.say)) ? 'walk' : 'launch'
      let f = args.film ? film(args) : Store.create({ name: args.name, kind })
      let problems = []
      // A launch film is directed before it is composed, or it comes out as everybody's
      if (f.kind === 'demo' && !f.chosen) throw new Error('The person has not chosen the features yet. List them with film_set features, then stop: they pick, and you are asked again.')
      if (Doc.composed(f) && (!f.scenes.length || args.replace)) { const l = Direction.lacks(f.direction); if (l.length) throw new Error(`This film has no direction yet, so its scenes would be anybody's. Look at the product, then say with film_set what this film is like and why. Still missing: ${l.join('; ')}.`) }
      f = Store.change(f.id, x => { const r = Doc.write(x, unallowed(x, Doc.composed(x) ? args.scenes.map(q => (q && typeof q === 'object' && !q.id ? { kind: 'motion', ...q } : q)) : args.scenes), { replace: !!args.replace, after: args.after || null }); problems = r.problems; return Doc.settle(r.film) }, { why: 'wrote' })
      return { ...brief(f), ...(problems.length ? { problems } : {}) }
    },
    async 'film.set'(args = {}) {
      let f = args.film ? film(args) : Store.create({ name: args.name, kind: args.kind || 'launch' })
      let problems = []
      const drop = Array.isArray(args.remove) ? args.remove : []
      delete args.ask            // the person's own words are theirs to write, and mayOpen trusts them
      // How long it runs is theirs too, once they have chosen: it moves when they ask for that
      const keep = args.film && args.seconds != null && +args.seconds !== f.brief.seconds && !Doc.asksLength(Crew.said(f.id))
      if (keep) delete args.seconds
      // Which features are in, and in what order, is theirs once they have chosen
      delete args.chosen
      const settled = f.chosen && Array.isArray(args.features)
      if (settled) args.features = [...f.features, ...args.features.filter(x => x && !x.id && !f.features.some(y => y.name.toLowerCase() === String(x.name || '').toLowerCase())).map(x => ({ ...x, on: false }))]
      f = Store.change(f.id, x => {
        const r = Doc.set(x, args); problems = r.problems
        if (keep) problems.push(`the person chose ${f.brief.seconds} seconds, and that stays until they ask for another length: fit the film to it`)
        let y = r.film
        for (const id of drop) y = Doc.remove(y, id)
        if (Array.isArray(args.order)) { const at = new Map(args.order.map((id, i) => [id, i])); y = { ...y, scenes: y.scenes.slice().sort((a, b) => (at.has(a.id) ? at.get(a.id) : 99) - (at.has(b.id) ? at.get(b.id) : 99)) } }
        return Doc.settle(y)
      }, { why: 'set up' })
      const wants = args.direction && Doc.composed(f) ? { direction_still_lacks: Direction.lacks(f.direction), keep_clear_of: Service.others(f.id).filter(x => x.id !== f.brief.like).slice(0, 6).map(Direction.brief) } : {}
      return { ...brief(f), ...wants, ...(problems.length ? { problems } : {}) }
    },
    async 'film.try'(args = {}, ctx) {
      const f = film(args); await mayOpen(f, ctx)
      const r = await Service.rehearse(f.id, args.steps, args.from || null)
      return { worked: r.ok, steps: r.steps, url: r.url, headings: (r.headings || []).slice(0, 14), can_press: (r.actions || []).slice(0, 40).map(a => a.name), can_fill: (r.fields || []).map(x => x.name), text: (r.text || '').slice(0, 1500), image: r.picture }
    },
    async 'film.lift'(args = {}, ctx) {
      const f = film(args); await mayOpen(f, ctx)
      const r = await Service.lift(f.id, args.parts), dir = path.join(Store.dirOf(f.id), 'pieces'), pics = r.pieces.filter(p => p.pic && fs.existsSync(p.pic)), out = path.join(dir, 'parts.jpg')
      if (pics.length) await proc.run(proc.FFMPEG, ['-y', '-v', 'error', ...pics.flatMap(p => ['-i', p.pic]), '-filter_complex', `${pics.map((p, i) => `[${i}:v]scale=620:400:force_original_aspect_ratio=decrease,pad=640:420:(ow-iw)/2:(oh-ih)/2:color=0x9a9a9a,setsar=1[v${i}]`).join(';')};${pics.map((p, i) => `[v${i}]`).join('')}${pics.length > 1 ? `xstack=inputs=${pics.length}:layout=${pics.map((p, i) => `${(i % 3) * 640}_${Math.floor(i / 3) * 420}`).join('|')}:fill=0x9a9a9a` : 'null'}[o]`, '-map', '[o]', '-frames:v', '1', '-q:v', '4', out]).catch(() => {})
      return { pieces: r.pieces.map(p => ({ name: p.name, w: p.w, h: p.h, stands_on: p.ground, radius: p.radius, inside: p.parts.slice(0, 46), ...(p.roll ? { footage: { seconds: p.roll.seconds, steps: p.roll.steps, nothing_changes: p.roll.still, sharp_to_scale: p.roll.sharp, ...(p.roll.short ? { lost: `The Mac was busy and the last ${p.roll.short}s were not caught. Film it again.` } : {}), picture: `six moments of it, at ${Roll.moments(p.roll).join(', ')} seconds` } } : {}) })), ...(r.problems.length ? { problems: r.problems } : {}), ...(pics.length ? { read: `left to right, 3 to a row: ${pics.map(p => p.name).join(', ')}`, image: out } : {}) }
    },
    async 'film.shoot'(args = {}, ctx) {
      const f = film(args); await mayOpen(f, ctx)
      const r = await Service.shoot(f.id, args.scenes)
      return { ...r, ...brief(Store.get(f.id)) }
    },
    // A recording the person has already made, as a scene's footage. Theirs to point at: one
    // that is not in their library and was not named by them is not opened.
    async 'film.use'(args = {}) {
      const f = film(args), file = String(args.path || '')
      if (Doc.composed(f)) throw new Error('This film is composed from the product. A recording can be a scene of a walkthrough.')
      if (!/\.(mov|mp4|webm|mkv|m4v)$/i.test(file) || !fs.existsSync(file)) throw new Error('That is not a video on this Mac.')
      const root = path.dirname(path.dirname(Store.dirOf(f.id))), real = fs.realpathSync(file)
      if (!real.startsWith(fs.realpathSync(root) + path.sep) && !Crew.gave(f.id, file)) throw new Error('The person did not point at that file. Ask them to, with @ or by dropping it in.')
      await Service.attach(f.id, String(args.scene || ''), file)
      return brief(Store.get(f.id))
    },
    async 'film.cut'(args = {}) { const f = film(args), r = await Service.cut(f.id); return { path: r.file, seconds: r.seconds, notes: r.notes } },
    async 'film.watch'(args = {}) {
      const f = film(args), v = Service.view(f.id), dir = path.join(v.dir, 'parts')
      if (Doc.composed(v)) { const r = await Service.see(f.id, { scenes: Array.isArray(args.scenes) ? args.scenes : null, joins: !!args.joins }); return { seconds: r.seconds, rows: r.rows, read: `one row for each scene, ${r.per_row} moments left to right${args.joins ? ', from just before it arrives to just after' : ''}`, notes: r.notes, likeness: (r.near || []).map(x => `${Math.round(x.score * 100)}% like ${x.film ? `"${x.name}"` : x.name}${x.same.length ? ` (${x.same.join(', ')})` : ''}`), image: r.image } }
      if (!v.cut || !fs.existsSync(v.cut.file)) throw new Error('There is no cut to watch yet. Make it with film_cut.')
      fs.mkdirSync(dir, { recursive: true })
      const out = path.join(dir, 'watch.jpg'), at = v.cut.spans.flatMap(s => [s.start + (s.end - s.start) * 0.3, s.end - Math.min(0.5, (s.end - s.start) / 4)])
      const cols = v.aspect === '9:16' ? 6 : 4, w = v.aspect === '9:16' ? 220 : 420, g = at.map((t, i) => `[${i}:v]scale=${w}:-2,setsar=1[v${i}]`)
      const h = Math.round(w * v.cut.height / v.cut.width / 2) * 2
      await proc.run(proc.FFMPEG, ['-y', '-v', 'error', ...at.flatMap(t => ['-ss', t.toFixed(2), '-i', v.cut.file]), '-filter_complex',
        `${g.join(';')};${at.map((t, i) => `[v${i}]`).join('')}${at.length > 1 ? `xstack=inputs=${at.length}:layout=${at.map((t, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join('|')}:fill=black` : 'null'}[o]`, '-map', '[o]', '-frames:v', '1', '-q:v', '4', out])
      return { seconds: v.cut.seconds, up_to_date: v.fresh, frames: v.cut.spans.flatMap(s => [`${s.id} early`, `${s.id} late`]), read: `left to right, ${cols} to a row, two frames for each scene`, notes: v.notes, image: out }
    },
    async 'film.export'(args = {}) {
      const f = film(args), v = Service.view(f.id)
      if (!v.fresh) await Service.cut(f.id)
      const c = Store.get(f.id).cut
      return { path: c.file, seconds: c.seconds, width: c.width, height: c.height, mb: +(fs.statSync(c.file).size / 1e6).toFixed(1) }
    },
  }
}
