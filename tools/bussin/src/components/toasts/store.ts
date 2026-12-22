import type { Item, Leaving, Toast, Told, Work } from "./types"

type Leave = (item: Item, how: Leaving) => void
/** A list of toasts of its own. The usual one is behind toast(). Make another for a panel that has its own news. */
export type ToastStore = {
  toast: Tell
  read: () => Item[]
  close: (id: string, how: Leaving) => void
  subscribe: (on: () => void) => () => void
  /** Told just before one leaves, while it can still be seen. */
  onLeave: (on: Leave) => () => void
}
export type Tell = {
  (t: Toast): Told
  /** Follows work from start to end in one toast. If it fails, it offers another try. */
  work: <T>(run: (d: { signal: AbortSignal; progress: (far: number, says?: string) => void }) => Promise<T>, w: Work<T>) => Told
  /** All that can go. What waits for an answer, works or failed stays. */
  clear: () => void
}
let made = 0
/** It has something open: it may not leave by itself. */
export const stands = (t: Toast) => t.stays === false || !!t.answers?.length || t.state === "work" || t.state === "waits" || t.state === "failed"
/** It can go with all the others. */
export const loose = (t: Toast) => !t.answers?.length && t.state !== "work" && t.state !== "waits" && t.state !== "failed"

export function createToasts(): ToastStore {
  let all: Item[] = []
  const heard = new Set<() => void>(), leaves = new Set<Leave>()
  const set = (next: Item[]) => { all = next; heard.forEach((f) => f()) }
  const hidden = () => typeof document !== "undefined" && document.hidden
  const close = (id: string, how: Leaving) => {
    const item = all.find((t) => t.id === id)
    if (!item) return
    leaves.forEach((f) => f(item, how))
    if (how.by === "undo") item.undo?.()
    if (how.by === "go") item.go?.go()
    set(all.filter((t) => t.id !== id))
    item.onGone?.(how.by)
  }
  const tell = (t: Toast): Told => {
    const was = t.same ? all.find((x) => x.same === t.same) : undefined, id = was?.id ?? `t${++made}`
    // Seen again, it is news again, so it goes to the front.
    set(was ? all.map((x) => (x.id === id ? { ...x, ...t, count: x.count + 1, at: performance.now() } : x)) : [...all, { ...t, id, count: 1, at: performance.now(), away: hidden() }])
    let last: Item | undefined
    return {
      id,
      close: () => close(id, { by: "app" }),
      change: (to) => {
        const now = all.find((x) => x.id === id)
        // Put away while it worked, it comes back only when there is something to say.
        if (!now) { if (last && to.state && to.state !== last.state && to.state !== "work") { last = undefined; set([...all, { ...t, ...to, id, count: 1, at: performance.now(), away: hidden() }]) } else if (last) last = { ...last, ...to }; return }
        const next = { ...now, ...to, at: to.state && to.state !== now.state ? performance.now() : now.at }
        last = next
        set(all.map((x) => (x.id === id ? next : x)))
      },
    }
  }
  const work: Tell["work"] = (run, { done, failed, stops, ...t }) => {
    let c = new AbortController(), round = 0
    const told = tell({ ...t, state: "work" })
    const begin = async () => {
      const mine = ++round
      c = new AbortController()
      told.change({ ...t, state: "work", again: undefined, stop: stops ? () => { round++; c.abort(); told.close() } : undefined })
      try {
        const got = await run({ signal: c.signal, progress: (far, says) => { if (round === mine) told.change({ far: Math.max(0, Math.min(1, far)), ...(says !== undefined && { says }) }) } })
        if (round === mine) told.change({ stop: undefined, far: undefined, state: "done", ...(typeof done === "function" ? done(got) : done) })
      } catch (why) {
        if (round === mine) told.change({ stop: undefined, state: "failed", go: undefined, again: () => void begin(), ...(typeof failed === "function" ? failed(why) : failed) })
      }
    }
    void begin()
    return told
  }
  return {
    toast: Object.assign(tell, { work, clear: () => [...all].filter(loose).forEach((t) => close(t.id, { by: "hand" })) }),
    read: () => all, close,
    subscribe: (on) => { heard.add(on); return () => { heard.delete(on) } },
    onLeave: (on) => { leaves.add(on); return () => { leaves.delete(on) } },
  }
}

export const toasts = createToasts()
/** Tells someone what happened while they were somewhere else. Call it from anywhere: an event, a fetch, outside React. */
export const toast = toasts.toast
