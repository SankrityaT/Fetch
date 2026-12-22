// The check: what is wrong with a cut, found by measuring it. Each note names the scene,
// says it in a sentence, and says what would fix it, for a person and for the crew alike.
// Nothing here is taste. Whether a film is any good is somebody's to say after watching it.

const fs = require('fs')
const Doc = require('./doc')

const note = (scene, level, say, fix) => ({ scene, level, say, ...(fix ? { fix } : {}) })

async function film(f, cut, { voice = null } = {}) {
  const out = []
  if (voice) out.push(note(null, 'bad', `Some lines are not spoken. ${voice}`, 'Pick another voice, or read them yourself.'))
  const want = f.brief.seconds
  if (want && cut.seconds > want * 1.25) out.push(note(null, 'warn', `It runs ${Math.round(cut.seconds)}s and was meant to be ${want}s.`, 'Cut a scene, or shorten the longest lines.'))
  if (want && cut.seconds < want * 0.6) out.push(note(null, 'info', `It runs ${Math.round(cut.seconds)}s, well inside ${want}s.`))
  for (const s of f.scenes) {
    const span = cut.spans.find(x => x.id === s.id), t = s.take
    if (s.kind === 'card') {
      if (s.card.headline.length > 70) out.push(note(s.id, 'warn', 'The card has more words than anyone reads.', 'Keep the headline under ten words.'))
      continue
    }
    if (!t || !t.file) continue
    if (t.missed) out.push(note(s.id, 'bad', `"${t.missed}" was not on screen when the scene ended, so the frame is on "${(t.focus && t.focus.name) || 'the whole page'}" instead.`, 'Name something that is showing, or add a step that brings it into view.'))
    if (t.short) out.push(note(s.id, 'warn', 'This Mac was too busy to film all of it, and the last moment is missing.', 'Shoot this scene again when the Mac is quieter.'))
    const spoken = s.voice && s.voice.seconds, len = span ? span.end - span.start : 0
    if (spoken && t.seconds > spoken + 4.5 && !s.trim) out.push(note(s.id, 'warn', `The picture runs ${Math.round(t.seconds - spoken)}s longer than the line.`, 'Split it into two scenes, or say more over it.'))
    if (spoken && len && spoken > t.seconds * 1.7 && spoken - t.seconds > 2.5) out.push(note(s.id, 'warn', 'The line goes on after the picture has finished moving.', 'Shorten the line, or give the scene more to do.'))
    if (!s.steps.length && s.by === 'fetch') out.push(note(s.id, 'info', 'Nothing happens in this scene.', 'Give it a step, or make it a card.'))
  }
  // the same frame twice in a row reads as a mistake
  for (let i = 1; i < f.scenes.length; i++) if (f.scenes[i].kind === 'card' && f.scenes[i - 1].kind === 'card') out.push(note(f.scenes[i].id, 'info', 'Two cards in a row.', 'Join them, or put the product between them.'))
  if (!fs.existsSync(cut.file)) out.push(note(null, 'bad', 'The finished file is missing.', 'Make the cut again.'))
  return out
}

module.exports = { film }
