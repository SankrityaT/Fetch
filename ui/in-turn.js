// One job at a time. macOS 26 never answers when two processes ask its capture service for
// a window's picture together: both wait for ever, and so does anything asked after them.
// Asked one after another, each takes a third of a second. `first` goes ahead of what waits.
module.exports = function inTurn() {
  const waits = []; let busy = false
  const next = () => {
    if (busy || !waits.length) return
    busy = true; const { job, yes, no } = waits.shift()
    Promise.resolve().then(job).then(yes, no).finally(() => { busy = false; next() })
  }
  return (job, first = false) => new Promise((yes, no) => {
    const w = { job, yes, no, first }, at = first ? waits.findIndex(x => !x.first) : -1
    if (at < 0) waits.push(w); else waits.splice(at, 0, w)
    next()
  })
}
