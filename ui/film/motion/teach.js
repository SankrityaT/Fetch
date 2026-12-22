// What a demo's lines owe somebody who has never seen the product, where it can be told
// without an opinion: a chapter opens on what the thing does for them and not on a button,
// and a control is called what is written on it.

const Doc = require('../doc')

const DO = /^(now |then |just |first,? )?(press|click|tap|hit|open|go to|choose|select|pick|type|hover|scroll|drag|switch|turn on)\b/i
const TELLS = /\b(?:press|click|tap|hit|choose|select)\s+(?:on\s+|the\s+)?([^.,;:!?]+)/gi
const words = t => String(t || '').toLowerCase().normalize('NFKD').match(/[\p{L}\p{N}]+/gu) || []
const LITTLE = new Set('a an the to of for in on at it its and or is are be you your this that with from by as then when what how button icon link tab one'.split(' '))
const telling = t => words(t).filter(w => !LITTLE.has(w))
const KEYS = /^(tab|enter|return|escape|esc|space|command|cmd|control|ctrl|option|shift|delete|up|down|left|right|[a-z0-9])$/

/** `did` is what is done in each scene by its id, as the stage tells it: [{ at, does, on }] */
function notes(film, did = {}) {
  if (film.kind !== 'demo') return []
  const out = [], scenes = film.scenes.filter(s => s.motion)
  scenes.forEach((s, i) => {
    const say = Doc.sentences(s.say)
    if (s.feature && (!i || scenes[i - 1].feature !== s.feature)) {
      const next = scenes.slice(i).filter(x => x.feature === s.feature).flatMap(x => Doc.sentences(x.say))[0]
      if (next && (DO.test(next) || /\?["')]?$/.test(next))) out.push({ scene: s.id, level: 'error', say: `This chapter opens with "${next}"${DO.test(next) ? ', which is a step' : ', which is a question'}. Somebody new does not know yet why they would.`, fix: 'Open on what the feature does for the person watching, then show how.' })
    }
    const on = (did[s.id] || []).filter(e => e.does === 'click').flatMap(e => words(e.on)); if (!on.length) return
    for (const m of Doc.sayable(s.say).matchAll(TELLS)) {
      const said = telling(m[1].split(/\b(?:to|for|and|in|at|under|beside|behind|below|above|near)\b/i)[0]); if (!said.length || said.every(w => KEYS.test(w))) continue
      if (!said.some(w => on.includes(w))) out.push({ scene: s.id, level: 'error', say: `The line says to press "${m[1].trim()}", and nothing pressed here is called that. What is pressed reads "${(did[s.id].find(e => e.does === 'click').on || '').slice(0, 60)}".`, fix: 'Call it by the words that are on it.' })
    }
  })
  return out
}
module.exports = { notes }
