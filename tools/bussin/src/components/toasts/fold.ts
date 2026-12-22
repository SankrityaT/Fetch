/**
 * A toast is a strip of paper folded up behind the thing it is about. The thing comes in as a small parcel and the strip is pulled out of it,
 * panel by panel. When it leaves, the strip folds up behind the thing again, and the thing goes home.
 *
 * Every crease has an angle and a speed of its own, and so has the place it is at. Nothing here knows how long it takes: a sheet that is caught
 * half way is told where to go now, and goes on from where it is.
 */
export type Spot = { /** From where the picture lies at rest, in px. */ x: number; y: number; /** Next to its size at rest. */ size: number }
export const REST: Spot = { x: 0, y: 0, size: 1 }
/** How far the eye is, in px. Nearer creases stand out further. */
const EYE = 560
const SHUT = Math.PI / 2
type Spring = { at: number; speed: number }
const spring = (at: number): Spring => ({ at, speed: 0 })
/** One step of a spring. `stiff` in rad/s; `calm` 1 stops dead, less gives a little. */
export const pull = (s: Spring, to: number, stiff: number, calm: number, dt: number) => { s.speed += (stiff * stiff * (to - s.at) - 2 * calm * stiff * s.speed) * dt; s.at += s.speed * dt }

export type Goal = {
  open: boolean; to: Spot
  /** Ms before the strip moves. */ wait?: number
  /** Ms before all of it moves. */ after?: number
  /** Once it is there. For one that opens: flat and at rest. */ done?: () => void
  /** Once the strip is all but folded away. */ shut?: () => void
  /** Goes out of sight at the end. */ fades?: boolean
}
type Panel = { el: HTMLElement; shade: HTMLElement; from: number; wide: number; turn: Spring; wait: number }
const make = (slot: string, css = "") => { const d = document.createElement("div"); d.dataset.slot = slot; d.style.cssText = css; return d }
const SVG = "http://www.w3.org/2000/svg", ROOM = 24
const LIT = ["light-dark(rgb(40 28 14/.13),rgb(255 255 255/.1))", "light-dark(rgb(40 28 14/.34),rgb(0 0 0/.6))"]

/** Everything that moves now takes its steps together. */
const moving = new Set<Sheet>()
let frame = 0, last = 0
const beat = (now: number) => {
  // Steps are small and always of one size, so a slow page gives a later picture and not another movement.
  const ms = Math.min(50, Math.max(0, now - last)); last = now
  for (const s of [...moving]) s.step(ms)
  for (const s of moving) s.paint()
  frame = moving.size ? requestAnimationFrame(beat) : 0
}
const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(beat) } }

/** A toast while it folds. It is a drawing: the real one lies unseen in its place, and takes the presses and the keys. */
export class Sheet {
  root = make("sheet", "position:absolute;pointer-events:none;isolation:auto")
  private skin = make("skin", `position:absolute;inset:-${ROOM}px`)
  private shadow = make("shadow", "position:absolute;top:0")
  private line = document.createElementNS(SVG, "path")
  private flat = make("panels", "position:absolute;inset:0")
  private first!: HTMLElement
  private panels: Panel[] = []
  private low?: { el: HTMLElement; shade: HTMLElement; turn: Spring }
  private x = spring(0); private y = spring(0); private size = spring(1); private seen = 1
  private goal: Goal = { open: true, to: REST }
  private clock = 0
  private w = 0; private h = 0; private tile = 0; private fold = 0; private round = 0; private rtl = false
  private told = false
  private card: HTMLElement
  box = new DOMRect()

  constructor(card: HTMLElement, host: Element, under: Element | null, open: boolean, at: Spot = REST) {
    this.card = card
    const css = getComputedStyle(card), own = card.getBoundingClientRect(), o = host.getBoundingClientRect(), [tx = 0] = (css.translate === "none" ? "0" : css.translate).split(" ").map(parseFloat)
    const r = (this.box = new DOMRect(own.left - tx, own.top, own.width, own.height)), pic = card.querySelector<HTMLElement>("[data-slot=well]"), p = pic?.getBoundingClientRect(), see = card.dataset.material !== "solid"
    this.w = r.width; this.h = r.height; this.rtl = css.direction === "rtl"; this.round = parseFloat(css.borderTopLeftRadius) || 0
    // The parcel is the picture with the same rim all round.
    this.tile = p ? (this.rtl ? r.right - p.left : p.right - own.left) + parseFloat(css.paddingTop) : r.height
    const row = card.querySelector<HTMLElement>("[data-slot=row-low]"); this.fold = row ? row.getBoundingClientRect().top - own.top : r.height
    Object.assign(this.root.style, { left: `${r.left - o.left}px`, top: `${r.top - o.top}px`, width: `${r.width}px`, height: `${r.height}px`, transformOrigin: `${this.X(this.tile / 2)}px ${this.fold / 2}px`, color: css.color })
    this.root.dataset.folding = ""; this.root.ariaHidden = "true"
    this.skin.style.background = css.backgroundColor
    if (see) { const back = "blur(12px) saturate(1.5)"; this.skin.style.background = `color-mix(in oklab, var(--color-shell) ${card.dataset.dense}%, transparent)`; this.skin.style.backdropFilter = back; this.skin.style.setProperty("-webkit-backdrop-filter", back) }
    Object.assign(this.shadow.style, { boxShadow: css.boxShadow.split(/,(?![^(]*\))/).filter((s) => !s.includes("inset") && !/ 0px 0px 0px [01]?\.?\d*px/.test(s)).join(",") || "none", borderRadius: `${this.round}px`, height: `${this.fold}px` })
    const svg = document.createElementNS(SVG, "svg"); svg.style.cssText = `position:absolute;inset:-${ROOM}px;width:calc(100% + ${2 * ROOM}px);height:calc(100% + ${2 * ROOM}px);overflow:visible`
    this.line.style.cssText = `fill:none;stroke-width:1;stroke:${see ? "light-dark(rgb(255 255 255/.8),rgb(255 255 255/.24))" : card.dataset.line ?? /(rgba?\([^)]*\)|color\([^)]*\)|\S+) 0px 0px 0px 1px/.exec(css.boxShadow)?.[1] ?? "var(--color-edge)"}`; svg.append(this.line)
    this.flat.style.perspective = `${EYE}px`; this.flat.style.perspectiveOrigin = `${this.X(this.tile / 2)}px ${this.fold / 2}px`
    this.cut(own)
    this.root.append(this.shadow, this.skin, this.flat, svg)
    if (open) for (const q of this.turns()) q.at = 0
    Object.assign(this.x, { at: at.x }); this.y.at = at.y; this.size.at = at.size
    host.insertBefore(this.root, under)
    this.shape()
  }
  private X = (s: number) => (this.rtl ? this.w - s : s)
  private turns = () => [...this.panels.map((p) => p.turn), ...(this.low ? [this.low.turn] : [])]
  /** Each panel gets a drawing of only what lies on it. */
  private cut(own: DOMRect) {
    const blocks = [...this.card.querySelectorAll<HTMLElement>("[data-slot=well], [data-slot=words], [data-slot=end], [data-slot=close], [data-slot=answers]")].map((el) => ({ el, r: el.getBoundingClientRect() })).map(({ el, r }) => ({ el, l: r.left - own.left, t: r.top - own.top, w: r.width, h: r.height }))
    const piece = (l: number, t: number, w: number, h: number, shade: number, valley = "left") => {
      const el = make("panel", `position:absolute;overflow:hidden;left:${l}px;top:${t}px;width:${w}px;height:${h}px`), cover = make("shade", `position:absolute;inset:0;z-index:2;opacity:0;background:linear-gradient(to ${valley === "left" ? "right" : "left"},${LIT[shade]},color-mix(in oklab,${LIT[shade]} 55%,transparent))`)
      for (const b of blocks) if (b.l < l + w && b.l + b.w > l && b.t < t + h && b.t + b.h > t) {
        const copy = b.el.cloneNode(true) as HTMLElement
        for (const e of [copy, ...copy.querySelectorAll<HTMLElement>("*")]) { e.removeAttribute("id"); e.removeAttribute("data-part"); if (e.dataset.thing) { e.dataset.was = e.dataset.thing; e.removeAttribute("data-thing") } if (e.tabIndex >= 0) e.tabIndex = -1 }
        copy.style.cssText += `;position:absolute;margin:0;left:${b.l - l}px;top:${b.t - t}px;width:${b.w}px;height:${b.h}px;visibility:visible`
        el.append(copy)
      }
      el.append(cover); this.flat.append(el)
      return { el, shade: cover }
    }
    // As many panels as go behind the thing, and an even number, so the last crease lies on the page again.
    const rest = this.w - this.tile, n = Math.max(2, 2 * Math.ceil(rest / this.tile / 2)), wide = rest / n
    this.panels = Array.from({ length: n }, (_, i) => {
      const from = this.tile + wide * i, l = this.rtl ? this.w - from - wide : from, made = piece(l, 0, wide, this.fold, i % 2, (i % 2 === 0) !== this.rtl ? "left" : "right")
      made.el.style.transformOrigin = this.rtl ? "100% 50%" : "0 50%"
      if (i === n - 1) made.el.style.borderRadius = this.rtl ? `${this.round}px 0 0 ${this.fold < this.h ? 0 : this.round}px` : `0 ${this.round}px ${this.fold < this.h ? 0 : this.round}px 0`
      return { ...made, from, wide, turn: spring(SHUT), wait: 0 }
    })
    if (this.fold < this.h - 1) { const made = piece(0, this.fold, this.w, this.h - this.fold, 1); made.el.style.transformOrigin = this.rtl ? "100% 0" : "0 0"; made.el.style.borderRadius = `0 0 ${this.round}px ${this.round}px`; this.low = { ...made, turn: spring(SHUT) } }
    const one = piece(this.rtl ? this.w - this.tile : 0, 0, this.tile, this.fold, 0); one.el.style.overflow = "visible"; this.first = one.el
  }

  /** Where to now. It keeps the speed it has. */
  go(goal: Goal) {
    this.goal = goal; this.clock = 0; this.told = false
    const n = this.panels.length
    // Coming out, the one next to the thing is first. Going in, the end is.
    this.panels.forEach((p, i) => { p.wait = (goal.wait ?? 0) + (goal.open ? i * 13 : (n - 1 - i) * 7) })
    if (this.low && !goal.open) this.panels.forEach((p) => (p.wait += 45))
    moving.add(this); wake()
    return this
  }
  /** Speed for the place it is at, in px per ms: a throw. */
  push(x: number, speed: number) { this.x.at = x; this.x.speed = speed * 1000; return this }
  /** A ripple through the strip, from the thing outwards. It lies flat before and after. */
  ripple(strength: number) { this.panels.forEach((p, i) => (p.turn.speed += strength * (1 - i / (this.panels.length + 2)))); return this }
  /** Leave the pictures out: they go their own way. */
  empty() { this.first.querySelector<HTMLElement>("[data-slot=well]")?.style.setProperty("visibility", "hidden"); return this }
  /** Where its picture would lie over something else, such as the row it came from. */
  toward(r: DOMRect): Spot { const b = this.box; return { x: r.left + r.width / 2 - b.left - this.X(this.tile / 2), y: r.top + r.height / 2 - b.top - this.fold / 2, size: Math.min(r.width, r.height) / 48 } }
  place(s: Spot) { this.x.at = s.x; this.y.at = s.y; this.size.at = s.size; this.shape(); return this }
  /** Goes on where another one is, with its speed, even if the toast has another place or other words by now. */
  take(o: Sheet) {
    this.x.at = o.x.at + o.box.left - this.box.left; this.y.at = o.y.at + o.box.top - this.box.top; this.size.at = o.size.at
    this.x.speed = o.x.speed; this.y.speed = o.y.speed; this.size.speed = o.size.speed
    this.panels.forEach((p, i) => { const q = o.panels[i]; if (q) p.turn = { ...q.turn } })
    if (this.low && o.low) this.low.turn = { ...o.low.turn }
    o.remove(); this.shape()
    return this
  }
  /** Its pictures, to be seen or not. */
  things() { return [...this.first.querySelectorAll<HTMLElement>("[data-was]")] }
  get spot(): Spot { return { x: this.x.at, y: this.y.at, size: this.size.at } }
  get moving() { return moving.has(this) }
  get speed() { return this.x.speed / 1000 }
  /** The parcel as it is now, to go on by itself: how it looks and where it is. */
  parcel() {
    const el = make("parcel", `width:${this.tile}px;height:${this.fold}px;border-radius:${this.round}px;overflow:hidden;background:var(--color-shell);box-shadow:0 0 0 .5px var(--color-edge),0 8px 20px -8px rgb(20 15 10/.4)`), pic = this.first.querySelector("[data-slot=well]"), r = this.first.getBoundingClientRect()
    if (pic) el.append(pic.cloneNode(true))
    return { el, at: r }
  }
  remove() { moving.delete(this); this.root.remove() }

  step(ms: number) {
    const g = this.goal, N = Math.max(1, Math.round(ms / 4)), dt = ms / N / 1000
    if (!ms) return
    for (let k = 0; k < N; k++) {
      this.clock += ms / N
      if (this.clock < (g.after ?? 0)) continue
      const on = this.clock - (g.after ?? 0)
      const stiff = g.open ? 25 : 19
      pull(this.x, g.to.x, stiff, 0.94, dt); pull(this.y, g.to.y, stiff, 0.94, dt); pull(this.size, g.to.size, stiff, 1, dt)
      for (const p of this.panels) if (on >= p.wait) pull(p.turn, g.open ? 0 : SHUT, g.open ? 23 : 34, g.open ? 0.72 : 1, dt)
      for (const p of this.panels) if (p.turn.at > SHUT) { p.turn.at = SHUT; p.turn.speed = 0 }
      if (this.low) { const ready = !g.open || this.panels.every((p) => p.turn.at < 0.42); if (ready) pull(this.low.turn, g.open ? 0 : SHUT, g.open ? 25 : 40, g.open ? 0.8 : 1, dt); this.low.turn.at = Math.min(SHUT, this.low.turn.at) }
    }
    const away = Math.abs(this.x.at - g.to.x) + Math.abs(this.y.at - g.to.y), all = this.turns()
    if (!g.open && !this.told && all.every((t) => t.at > 1.2)) { this.told = true; g.shut?.() }
    this.seen = g.fades ? Math.min(1, away / 34) : 1
    if (g.open ? away < 0.3 && Math.abs(this.size.at - 1) < 0.004 && all.every((t) => Math.abs(t.at) < 0.012 && Math.abs(t.speed) < 0.35) : all.every((t) => t.at > 1.5) && away < 1.5) { moving.delete(this); g.done?.() }
  }
  paint() { if (this.root.isConnected) this.shape() }

  private shape() {
    const X = this.X, ox = this.tile / 2, oy = this.fold / 2, way = this.rtl ? -1 : 1, R = this.round
    this.root.style.transform = `translate(${this.x.at.toFixed(2)}px,${this.y.at.toFixed(2)}px) scale(${this.size.at.toFixed(4)})`
    // Along the strip: where each crease is, sideways and towards you.
    const marks: { s: number; x: number; z: number }[] = [{ s: 0, x: 0, z: 0 }, { s: this.tile, x: this.tile, z: 0 }]
    let x = this.tile, z = 0
    this.panels.forEach((p, i) => {
      const a = p.turn.at, up = i % 2 ? -1 : 1
      p.el.style.transform = `translate3d(${(way * (x - p.from)).toFixed(2)}px,0,${z.toFixed(2)}px) rotateY(${(-way * up * a).toFixed(4)}rad)`
      p.shade.style.opacity = Math.min(1, Math.abs(Math.sin(a)) * 1.15).toFixed(3)
      p.el.style.opacity = a > 1.545 ? "0" : ""
      x += p.wide * Math.cos(a); z += up * p.wide * Math.sin(a)
      marks.push({ s: p.from + p.wide, x, z })
    })
    const see = (x: number, y: number, z: number) => { const k = EYE / (EYE - z); return [X(ox + (x - ox) * k) + ROOM, oy + (y - oy) * k + ROOM] as const }
    // The outline: along the top to the end and back along the bottom.
    const shut = Math.max(0, Math.min(1, (Math.abs(this.panels[0].turn.at) - 1.25) / 0.3)), open = this.low ? Math.max(0, Math.min(1, (1.5 - this.low.turn.at) * 12)) : 0
    const inset = (d: number, r: number) => (d >= r || r <= 0 ? 0 : r - Math.sqrt(Math.max(0, r * r - (r - d) ** 2)))
    const top: string[] = [], end: string[] = [], put = (s: number, x: number, z: number, cut: number, low: number) => { const [a, b] = see(x, cut, z), [c, d] = see(x, this.fold - low, z); top.push(`${a.toFixed(2)} ${b.toFixed(2)}`); end.unshift(`${c.toFixed(2)} ${d.toFixed(2)}`) }
    const total = this.w
    marks.slice(1).forEach((m, i) => {
      const from = marks[i], long = m.s - from.s, last = i === marks.length - 2
      if (!i && shut >= 1) { /* only the parcel */ }
      const ts = i === 0 ? [...Array.from({ length: 9 }, (_, k) => (R * (1 - Math.cos((k / 8) * SHUT))) / long), ...(shut ? Array.from({ length: 9 }, (_, k) => 1 - (R * shut * (1 - Math.sin((k / 8) * SHUT))) / long) : [1])] : last ? [0, ...Array.from({ length: 9 }, (_, k) => 1 - (R * (1 - Math.sin((k / 8) * SHUT))) / long)] : [0, 1]
      if (i && shut >= 1) return
      for (const t of ts) {
        const s = from.s + long * t, l = inset(s, R), r = i === 0 ? inset(this.tile - s, R * shut) : inset(total - s, R), cut = Math.max(l, r)
        put(s, from.x + (m.x - from.x) * t, from.z + (m.z - from.z) * t, cut, this.low ? cut * (1 - open) : cut)
      }
    })
    let foot = 0, d = `M${top.join("L")}L${end.join("L")}Z`, floor = this.fold
    if (this.low) {
      const a = this.low.turn.at, high = this.h - this.fold, near = x / total
      this.low.el.style.transform = `rotateX(${(-a).toFixed(4)}rad) scaleX(${near.toFixed(4)})`; this.low.el.style.opacity = a > 1.45 ? "0" : ""; this.low.shade.style.opacity = Math.max(0, Math.sin(a)).toFixed(3)
      if (a < 1.45) {
        const at = (s: number, t: number) => { const [px, py] = see(s * near, this.fold + high * t * Math.cos(a), -high * t * Math.sin(a)); return `${px.toFixed(2)} ${py.toFixed(2)}` }, c = Array.from({ length: 9 }, (_, k) => [R * (1 - Math.cos((k / 8) * SHUT)), 1 - (R * (1 - Math.sin((k / 8) * SHUT))) / high] as const)
        // One outline: down the far side, round the bottom, and up again.
        const low = [at(total, 0), ...[...c].map(([i, t]) => at(total - i, t)), ...[...c].reverse().map(([i, t]) => at(i, t)), at(0, 0)]
        d = this.panels.every((p) => Math.abs(p.turn.at) < 0.3) ? `M${top.join("L")}L${low.join("L")}Z` : `${d}M${low.join("L")}Z`; const [px, py] = see(x, this.fold + high * Math.cos(a), -high * Math.sin(a)); floor = py - ROOM; foot = Math.abs(px - see(x, 0, 0)[0])
      }
    }
    this.skin.style.clipPath = `path("${d}")`
    this.line.setAttribute("d", d)
    const [far] = see(x, 0, z), wide = Math.abs(far - ROOM - X(0)) - foot
    Object.assign(this.shadow.style, { width: `${wide.toFixed(1)}px`, height: `${floor.toFixed(1)}px`, left: this.rtl ? "auto" : "0", right: this.rtl ? "0" : "auto" })
    const seen = this.seen.toFixed(3)
    for (const e of [this.shadow, this.skin, this.flat, this.line]) e.style.opacity = seen
  }
}
