import { stands, type ToastStore } from "./store"
import type { Item } from "./types"

/** One place in the pile. `hole`: what stood here has left while your hand was near, so its place is kept until you go. */
export type Seat = { item: Item; hole?: number }
export type Drawn = { /** From the front outwards. */ seats: Seat[]; open: boolean; /** A hand is near: nothing may move. */ still: boolean; /** Its time runs. */ runs: Set<string> }
const STAYS = 5000, UNDO = 8000, GRACE = 280
export const timeOf = (t: Item) => (typeof t.stays === "number" ? t.stays : t.undo ? UNDO : STAYS)

/**
 * Who stands where, and how much time each has left. All of the rules about a still hand are here:
 * while a hand is near, nothing leaves, nothing takes another's place, and what comes new waits its turn at the far end.
 */
export class Pile {
  private seats: Seat[] = []
  private opened = false
  private near = false
  private hidden = false
  private seen = new Set<string>()
  private clock = new Map<string, { left: number; since: number | null; at: number }>()
  private next: ReturnType<typeof setTimeout> | undefined
  private calmer: ReturnType<typeof setTimeout> | undefined
  private heard = new Set<() => void>()
  private drawn: Drawn = { seats: [], open: false, still: false, runs: new Set() }
  private off: (() => void)[] = []
  private store: ToastStore
  /** Called when the hand leaves, so the pile may close. */
  constructor(store: ToastStore) { this.store = store }

  start() {
    const hide = () => { this.hidden = document.hidden; this.put() }
    this.hidden = document.hidden
    document.addEventListener("visibilitychange", hide)
    this.off = [this.store.subscribe(() => this.put()), () => document.removeEventListener("visibilitychange", hide)]
    this.put()
    return () => { this.off.forEach((f) => f()); clearTimeout(this.next); clearTimeout(this.calmer) }
  }
  read = () => this.drawn
  subscribe = (on: () => void) => { this.heard.add(on); return () => { this.heard.delete(on) } }

  /** Held still for a picture of it: nobody's time runs. */
  posed = false

  /** How tall one was, told before it leaves, so its place can be kept. */
  tall: (id: string) => number = () => 0

  /** What it has left, in ms. */
  left(t: Item) { const c = this.clock.get(t.id); return c && c.at === t.at ? Math.max(0, c.left - (c.since === null ? 0 : performance.now() - c.since)) : timeOf(t) }

  hand(near: boolean) {
    clearTimeout(this.calmer)
    if (near) { if (!this.near) { this.near = true; this.put() } return }
    if (this.near) this.calmer = setTimeout(() => { this.near = false; this.opened = false; this.put() }, GRACE)
  }
  open(on: boolean) { if (this.opened !== on) { this.opened = on; this.put() } }

  private put() {
    const all = this.store.read(), by = new Map(all.map((t) => [t.id, t])), still = this.near || this.opened
    if (still) {
      this.seats = this.seats.map((s) => (by.has(s.item.id) ? { item: by.get(s.item.id)! } : { ...s, hole: s.hole ?? this.tall(s.item.id) }))
      const here = new Set(this.seats.map((s) => s.item.id))
      this.seats.push(...all.filter((t) => !here.has(t.id)).map((item) => ({ item })))
      if (this.seats.every((s) => s.hole !== undefined)) { this.seats = []; this.opened = false }
    } else this.seats = [...all].reverse().sort((a, b) => b.at - a.at).map((item) => ({ item }))
    if (this.seats.length < 2) this.opened = false
    const front = this.seats[0]?.item, runs = new Set<string>(), now = performance.now()
    if (front && !this.hidden) this.seen.add(front.id)
    if (this.opened) for (const s of this.seats) this.seen.add(s.item.id)
    let soon = Infinity
    for (const t of all) {
      const c = this.clock.get(t.id), mine = c && c.at === t.at ? c : { left: timeOf(t), since: null, at: t.at }
      this.clock.set(t.id, mine)
      // What can be taken back only loses time while that can be seen.
      const run = !this.posed && !stands(t) && !still && !this.hidden && this.seen.has(t.id) && (!t.undo || t === front)
      if (mine.since !== null) { mine.left -= now - mine.since; mine.since = null }
      if (run) { mine.since = now; runs.add(t.id); soon = Math.min(soon, mine.left) }
    }
    for (const id of this.clock.keys()) if (!by.has(id)) { this.clock.delete(id); this.seen.delete(id) }
    clearTimeout(this.next)
    if (soon < Infinity) this.next = setTimeout(() => {
      const t = performance.now(), over = [...this.clock].filter(([, c]) => c.since !== null && c.left - (t - c.since) <= 8).map(([id]) => id)
      if (over.length) over.forEach((id) => this.store.close(id, { by: "time" })); else this.put()
    }, Math.max(0, soon))
    this.drawn = { seats: this.seats, open: this.opened, still, runs }
    this.heard.forEach((f) => f())
  }
}
