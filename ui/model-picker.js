// Which model a turn runs on: what was picked, or the person's own CLI default when nothing
// was, and the effort that model can do. The picker people see is the composer's (ui/ask.js).
;(function () {
  'use strict'

  const EFFORT_LABEL = { minimal: 'Minimal', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'XHigh', max: 'Max', ultra: 'Ultra' }
  const effortLabel = e => EFFORT_LABEL[e] || (e ? e[0].toUpperCase() + e.slice(1) : '')

  // The effort to keep when moving to another model: the same level if it has it,
  // else the model's own default, else the CLI's, else the middle of what it offers.
  function effortFor(model, engine, wanted) {
    const ls = model.efforts || []
    if (!ls.length) return null
    if (wanted && ls.includes(wanted)) return wanted
    if (model.defaultEffort && ls.includes(model.defaultEffort)) return model.defaultEffort
    if (engine.default && ls.includes(engine.default.effort)) return engine.default.effort
    return ls.includes('high') ? 'high' : ls[Math.floor(ls.length / 2)]
  }

  // The pick to use when nothing was saved, or what was saved no longer exists: the
  // person's own CLI default where Fetch can read it.
  function resolve(catalogue, saved) {
    const find = (eid, mid) => {
      const e = catalogue.find(x => x.id === eid)
      const m = e && e.models.find(x => x.id === mid)
      return m ? { e, m } : null
    }
    let hit = saved && find(saved.engine, saved.model)
    if (!hit) {
      for (const e of catalogue) {
        const m = e.models.find(x => x.id === (e.default && e.default.model)) || e.models[0]
        if (m) { hit = { e, m }; break }
      }
    }
    if (!hit) return null
    return { engine: hit.e.id, model: hit.m.id, effort: effortFor(hit.m, hit.e, saved && saved.effort) }
  }

  function describe(catalogue, pick) {
    const e = pick && catalogue.find(x => x.id === pick.engine)
    const m = e && e.models.find(x => x.id === pick.model)
    return m ? { engine: e, model: m, effort: pick.effort, effortLabel: effortLabel(pick.effort) } : null
  }

  window.modelPicker = { resolve, describe, effortLabel }
})()
