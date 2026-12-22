/**
 * A search is a drawer of cards, and the bar is its front. Pulled open, the cards lean against each other, and the more
 * room there is the flatter they lie: how far one leans is worked out from its room, and from nothing else. So leafing through
 * them, letting go of those that don't fit and shutting the drawer are all the same: cards get room, or lose it.
 *
 * Nothing here knows how long it takes. Everything is a spring that is told where to go now, and goes on from where it is.
 */
export type Seat = { /** From where the open card lies, in px. */ x: number; y: number; w: number; h: number; /** How round it is there. */ r: number; /** Where its icon and its words start there, and how large they are next to those in the open bar. */ start?: { x: number; s: number }[] }
type Spring = { at: number; v: number }
type Row = { id: string; /** None: the room a card has left, closing. */ el: HTMLElement | null; card: HTMLElement | null; shade: HTMLElement | null; words: HTMLElement | null; /** Its height, lying flat. */ h: number; /** Where it is laid out. */ top: number; /** Its part of that room, from 0 to 1. */ has: Spring; to: 0 | 1; /** How far from its place, when the order changed. */ off: Spring; /** It is on its way out: a drawing, nothing more. */ gone: boolean; /** What was last written on it, so nothing is written twice. */ put?: string; /** Taken out and on its way to another place, over the others. */ fly: boolean }

const OPEN = 13.5, SHUT = 21, LEAF = 29, SLIDE = 26
/** What is seen of a card that stands on its edge, in px. */
const EDGE = 3
/** A card gets most of its room while the next one is already getting some. */
const WIDE = 2.6

const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n)), mix = (a: number, b: number, t: number) => a + (b - a) * t
const soft = (t: number, from = 0, to = 1) => { const x = clamp((t - from) / (to - from)); return x * x * (3 - 2 * x) }
/** One step of a spring that doesn't swing. */
const pull = (s: Spring, to: number, w: number, dt: number) => { s.v += (w * w * (to - s.at) - 2 * w * s.v) * dt; s.at += s.v * dt }
const spring = (at: number): Spring => ({ at, v: 0 })

/**
 * How the room in a drawer that is partly open is shared. The first card lies flat first, since it is the best one. The rest stand
 * packed against the front and come down with it. All together they fill exactly what is open, so its edge moves as evenly as it is pulled.
 */
export function share(full: number[], open: number): number[] {
  const all = full.reduce((a, b) => a + b, 0)
  if (open >= all) return full
  const n = full.length, edge = Math.min(EDGE, open / Math.max(1, n)), rest = open - full.reduce((s, h) => s + Math.min(edge, h), 0)
  if (rest <= 0) return full.map((h) => Math.min(edge, h))
  const at = (c: number) => full.map((h, i) => { const e = Math.min(edge, h); return e + (h - e) * soft(c - i, 0, WIDE) })
  let lo = 0, hi = n + WIDE
  for (let i = 0; i < 20; i++) { const c = (lo + hi) / 2; if (at(c).reduce((a, b) => a + b, 0) < open) lo = c; else hi = c }
  return at((lo + hi) / 2)
}
/** How far it leans, in degrees, for its part of the room. With all of it, it lies. */
export const lean = (part: number) => (Math.acos(clamp(part)) * 180) / Math.PI * 0.82

/** The heaviest set of cards that is in the same order as before. */
function steady(now: Row[], before: Row[]) {
  const at = new Map(before.map((r, i) => [r, i])), best: number[] = [], from: number[] = []
  let end = -1
  now.forEach((r, i) => { best[i] = r.h; from[i] = -1; for (let j = 0; j < i; j++) if (at.get(now[j])! < at.get(r)! && best[j] + r.h > best[i]) { best[i] = best[j] + r.h; from[i] = j } if (end < 0 || best[i] > best[end]) end = i })
  const out = new Set<Row>()
  for (let i = end; i >= 0; i = from[i]) out.add(now[i])
  return out
}

export type Parts = { card: HTMLElement; skin: HTMLElement; clip: HTMLElement; inner: HTMLElement; start: HTMLElement[]; end: HTMLElement | null; deep: HTMLElement | null; /** All that lies under the bar, and comes out from behind it. */ under: HTMLElement; view: HTMLElement; list: HTMLElement; ghosts: HTMLElement; foot: HTMLElement | null; veil: HTMLElement | null }
type Sizes = { w: number; bar: number; above: number; view: number; foot: number; round: number; rtl: boolean; tall: number; start: number[] }

let made = 0
export function drawer() {
  let p: Parts | null = null, rows: Row[] = [], z: Sizes | null = null, seat: Seat | null = null, travels = false, goal: 0 | 1 = 0, id = 0, last = 0, scroll = 0, done: (() => void) | null = null, held = false
  const u = spring(0), more = spring(0)

  const read = () => {
    const { card, view, foot, list } = p!, bar = card.querySelector<HTMLElement>("[data-slot=bar]")!, s = getComputedStyle(card)
    z = { w: card.offsetWidth, bar: bar.offsetHeight, above: list.offsetTop, view: view.offsetHeight - list.offsetTop, foot: foot?.offsetHeight ?? 0, round: parseFloat(s.borderTopLeftRadius) || 0, rtl: s.direction === "rtl", tall: card.offsetHeight, start: p!.start.map((e) => (s.direction === "rtl" ? card.offsetWidth - e.offsetLeft - e.offsetWidth : e.offsetLeft)) }
  }
  const lines = () => [...p!.list.querySelectorAll<HTMLElement>("[data-line]")].filter((el) => !p!.ghosts.contains(el))
  const rowOf = (el: HTMLElement, has: number): Row => ({ id: el.dataset.line!, el, card: el.querySelector("[data-slot=card]"), shade: el.querySelector("[data-slot=shade]"), words: el.querySelector("[data-slot=words]"), h: el.offsetHeight, top: el.offsetTop, has: spring(has), to: 1, off: spring(0), gone: false, fly: false })
  /** How much room every row has now, and how much of the list can be seen. */
  const rooms = () => {
    const d = opened(), full = rows.map((r) => r.h * clamp(r.has.at)), sum = full.reduce((a, b) => a + b, 0), under = z!.above + z!.view + z!.foot + more.at
    if (d >= 0.9995) return { full, sum, open: under, d: 1 }
    // Of those that will be seen. The others lie flat behind the front.
    const open = Math.max(0, d * under), room = Math.max(0, open - z!.foot - z!.above)
    let left = z!.view, n = 0
    while (n < full.length && left > 0) left -= full[n++]
    const seen = full.slice(0, n), part = share(seen, room * Math.max(1, seen.reduce((a, b) => a + b, 0) / Math.max(1, z!.view + more.at)))
    return { full: [...part, ...full.slice(n)], sum, open, d }
  }
  const opened = () => (travels ? soft(u.at, 0.3, 1) : clamp(u.at)), carried = () => (travels ? soft(u.at, 0, 0.66) : soft(u.at, 0, 0.6))

  function paint() {
    if (!p || !z || !seat) return
    const k = carried(), { full, open } = rooms(), x = seat.x * (1 - k), y = seat.y * (1 - k), w = mix(seat.w, z.w, k), h = mix(seat.h, z.bar, k), round = mix(seat.r, z.round, z.round ? soft(u.at, 0, 0.4) : soft(k, 0.7, 1)), side = z.rtl ? x + w - z.w : x, lift = y + (h - z.bar) / 2
    Object.assign(p.skin.style, { left: `${x.toFixed(2)}px`, top: `${y.toFixed(2)}px`, right: "auto", bottom: "auto", width: `${w.toFixed(2)}px`, height: `${(h + open).toFixed(2)}px`, borderRadius: `${round.toFixed(1)}px` })
    p.clip.style.clipPath = `inset(${y.toFixed(2)}px ${(z.w - x - w).toFixed(2)}px ${(z.tall - y - h - open).toFixed(2)}px ${x.toFixed(2)}px round ${round.toFixed(1)}px)`
    p.inner.style.transform = Math.abs(side) + Math.abs(lift) > 0.02 ? `translate(${side.toFixed(2)}px, ${lift.toFixed(2)}px)` : ""
    if (p.end) p.end.style.transform = Math.abs(w - z.w) > 0.02 ? `translateX(${((z.rtl ? -1 : 1) * (w - z.w)).toFixed(2)}px)` : ""
    p.start.forEach((e, i) => { const o = seat!.start?.[i]; if (o) e.style.transform = k < 0.999 ? `translateX(${((z!.rtl ? -1 : 1) * (o.x - z!.start[i]) * (1 - k)).toFixed(2)}px) scale(${mix(o.s, 1, k).toFixed(4)})` : "" })
    // Out of something as small as an icon, the rest of the bar has no room yet.
    if (seat.w < 120) for (const e of [p.end, p.start[1]]) if (e) e.style.opacity = soft(k, 0.45, 0.85).toFixed(3)
    if (p.deep) p.deep.style.opacity = k.toFixed(3)
    // The front of the drawer, with the packed cards behind it.
    const under = z.above + z.view + z.foot, front = (h - z.bar) / 2 + open
    if (p.foot) p.foot.style.transform = Math.abs(front - under) > 0.02 ? `translateY(${(front - under).toFixed(2)}px)` : ""
    p.under.style.clipPath = `inset(${((h - z.bar) / 2).toFixed(2)}px -40px -200px -40px)`
    // Almost shut, there is no room left for a whole line, so nothing is drawn sliced.
    p.under.style.opacity = soft(open, 20, 120).toFixed(3)
    p.view.style.clipPath = `inset(0 0 ${(z.above + z.view - front + z.foot).toFixed(2)}px 0)`
    // What can't be seen isn't moved: every card that moves is a sheet of its own to the browser, and most of a long list is out of sight.
    const low = scroll + front - z.foot - z.above + 12, high = scroll - 12
    // One that lies over others stays paper until the last of them has come to rest under it.
    let at = 0, going = 0
    for (const r of rows) going = Math.max(going, Math.abs(r.off.at))
    rows.forEach((r, i) => {
      const room = full[i], part = r.fly ? 1 : r.h ? room / r.h : 1, by = at + r.off.at - (r.gone ? 0 : r.top), up = 1 - clamp(part), loose = Math.abs(r.off.at)
      at += room
      if (!r.el) return
      const s = r.el.style, y = r.gone ? by : by + r.top
      if (y > low || y + room < high) { if (r.put !== "") { r.put = ""; s.visibility = "hidden" } return }
      const put = up > 0.004 ? `translateY(${by.toFixed(2)}px) perspective(900px) rotateX(${(-lean(part)).toFixed(2)}deg)` : Math.abs(by) > 0.02 ? `translateY(${by.toFixed(2)}px)` : ""
      const z = `${i + 1 + (r.fly ? 400 : 0)}`, paper = `${clamp(Math.max(up * 12, loose / 3, r.fly ? Math.max((1 - r.has.at) * 24, going / 3) : 0)).toFixed(3)}`, all = `${put}|${z}|${paper}`
      if (r.put === all) return
      if (!r.put) s.visibility = ""
      r.put = all; s.transform = put; s.zIndex = z
      if (r.card) r.card.style.opacity = paper
      if (r.shade) r.shade.style.opacity = clamp(up * 0.8).toFixed(3)
      // A card that stands is seen as an edge of paper. Slices of words between the edges would only flicker.
      if (r.words) r.words.style.opacity = soft(part, 0.3, 0.72).toFixed(3)
      // The last of one that leaves is gone before it lies on the heading under it.
      if (r.gone) s.opacity = soft(part, 0.03, 0.2).toFixed(3)
    })
    if (p.veil) p.veil.style.opacity = `${k.toFixed(3)}`
  }
  /** Nothing of the way is left on it. */
  function rest() {
    if (!p) return
    for (const r of rows) for (const k of ["transform", "z-index", "visibility"]) r.el?.style.removeProperty(k)
    for (const r of rows) { r.put = undefined; r.card?.style.removeProperty("opacity"); r.shade?.style.removeProperty("opacity"); r.words?.style.removeProperty("opacity") }
    rows = rows.filter((r) => !r.gone)
    for (const r of rows) r.fly = false
    p.ghosts.replaceChildren()
    for (const el of [p.skin, p.clip, p.inner, ...p.start, p.end, p.foot, p.view, p.under]) if (el) for (const k of ["left", "top", "right", "bottom", "width", "height", "border-radius", "clip-path", "transform", ...(el === p.end || el === p.under || p.start.includes(el) ? ["opacity"] : [])]) el.style.removeProperty(k)
    p.skin.style.borderRadius = `${goal ? z?.round ?? 0 : seat?.r ?? 0}px`
    if (p.veil) p.veil.style.opacity = `${goal}`
    if (p.deep) p.deep.style.opacity = `${goal}`
    p.list.style.overflow = p.list.style.maskImage = ""
    delete p.card.dataset.moving
  }
  function tick(now: number) {
    const all = Math.min(50, Math.max(0, now - last))
    last = now
    for (let t = all; t > 0; t -= 4) {
      const dt = Math.min(4, t) / 1000
      pull(u, goal, goal ? OPEN : SHUT, dt); pull(more, 0, LEAF, dt)
      for (const r of rows) { pull(r.has, r.to, LEAF, dt); pull(r.off, 0, SLIDE, dt) }
    }
    const flat = Math.abs(more.at) < 0.4 && rows.every((r) => Math.abs(r.has.at - r.to) * r.h < 0.35 && Math.abs(r.off.at) < 0.35)
    if (goal ? Math.abs(1 - u.at) < 0.0012 && flat : u.at < 0.006) return end()
    paint()
    id = requestAnimationFrame(tick)
  }
  function end() {
    cancelAnimationFrame(id); id = 0
    u.at = goal; u.v = 0; more.at = more.v = 0
    for (const r of rows) { r.has = spring(r.to); r.off = spring(0) }
    if (!goal) { paint(); rows = []; p?.ghosts.replaceChildren() } else rest()
    held = false
    const f = done; done = null; f?.()
  }
  const go = () => {
    if (!p) return
    p.card.dataset.moving = ""
    // Seen past its frame while it moves. A list that was scrolled keeps its frame, or it would lose its place.
    if (!p.list.scrollTop) { p.list.style.overflow = "visible"; p.list.style.maskImage = "none" }
    cancelAnimationFrame(id); last = performance.now(); paint(); id = requestAnimationFrame(tick)
  }
  const onScroll = () => { if (p) scroll = p.list.scrollTop }

  return {
    /** Opens from its seat. Called again while it goes back, it turns round. */
    open(parts: Parts, from: Seat, o: { travels?: boolean; still?: boolean }, then: () => void) {
      if (p !== parts) { p?.list.removeEventListener("scroll", onScroll); p = parts; p.list.addEventListener("scroll", onScroll, { passive: true }) }
      seat = from; travels = !!o.travels; goal = 1; done = then; held = true
      read()
      if (!rows.length) { scroll = p.list.scrollTop; rows = lines().map((el) => rowOf(el, 1)) }
      if (o.still) return end()
      go()
    },
    shut(to: Seat, o: { still?: boolean }, then: () => void) {
      seat = to; goal = 0; done = then
      if (!p) return then()
      if (!z) read()
      if (o.still) { cancelAnimationFrame(id); id = 0; u.at = 0; u.v = 0; rest(); rows = []; done = null; return then() }
      go()
    },
    /** Other cards are in it now. Those that stay go to their new places, new ones are leafed open, and the rest stand up and are passed over. */
    sync({ still, top }: { still?: boolean; /** The list starts at its top again. */ top?: boolean }) {
      if (!p || !z || !goal) return
      const old = z, was = rooms(), seen = new Map<string, number>(), before = old.above + old.view + old.foot + more.at
      let at = 0
      rows.forEach((r, i) => { seen.set(r.id, at + r.off.at - scroll); at += was.full[i] })
      if (top) p.list.scrollTop = 0
      for (const r of rows) if (r.el) { r.put = undefined; r.el.style.transform = r.el.style.visibility = "" }
      p.list.style.overflow = p.list.style.maskImage = ""
      const els = lines(), had = new Map(rows.map((r) => [r.id, r])), now = new Set(els.map((e) => e.dataset.line!))
      read()
      // Those that keep their order stay in it, and as much of it as there is. The others are taken out and put in elsewhere, over them.
      const kept = els.flatMap((el) => { const o = had.get(el.dataset.line!); return o && !o.gone ? [o] : [] }), stay = steady(kept, rows)
      const next: Row[] = els.map((el) => { const o = had.get(el.dataset.line!); const r = rowOf(el, 0); if (o && !o.gone && stay.has(o)) { r.has = spring((o.has.at * o.h) / (r.h || 1)); r.has.v = o.has.v; r.off.v = o.off.v; r.fly = o.fly } else if (o && !o.gone) r.fly = true; return r })
      scroll = p.list.scrollTop
      if (still) { rows = next; for (const r of rows) { r.has = spring(1); r.off = spring(0) } more.at = more.v = 0; if (id || held) { if (Math.abs(1 - u.at) < 0.01) end(); else go() } else rest(); return }
      // One that leaves stands where it stood, behind the one it followed.
      let after: string | null = null
      const out: Row[] = []
      for (const r of rows) {
        if (!r.gone && now.has(r.id) && stay.has(r)) { after = r.id; continue }
        const moved = !r.gone && now.has(r.id)
        if (r.gone && r.has.at * r.h < 1) { r.el?.remove(); continue }
        if (moved) { r.gone = true; r.to = 0; r.el = r.card = r.shade = r.words = null; r.id = `${r.id}~${++made}`; r.off = spring(0) }
        else if (!r.gone && r.el) { if (r.fly) { r.fly = false; r.has = spring(1) } r.gone = true; r.to = 0; r.el.removeAttribute("id"); r.el.setAttribute("aria-hidden", "true"); for (const a of ["role", "aria-selected", "data-lit"]) r.el.removeAttribute(a); r.el.querySelectorAll("[id], [data-part]").forEach((x) => { x.removeAttribute("id"); x.removeAttribute("data-part") }); r.el.removeAttribute("data-part"); r.el.style.position = "absolute"; r.el.style.insetInline = "0"; r.el.style.top = "0"; r.el.style.height = `${r.h}px`; p.ghosts.append(r.el); const was = r.id; r.id = `${was}~${++made}`; seen.set(r.id, seen.get(was)!) }
        let i = after === null ? 0 : next.findIndex((n) => n.id === after) + 1
        while (i < next.length && next[i].gone) i++
        next.splice(i, 0, r); out.push(r)
      }
      rows = next
      // Whatever it stands on now, at this moment nothing has moved yet.
      at = 0
      const here = rooms()
      rows.forEach((r, i) => { const s = seen.get(r.id); if (s !== undefined) r.off.at = s + scroll - at; at += here.full[i] })
      more.at = before - (z.above + z.view + z.foot)
      const same = !out.length && rows.every((r) => !r.fly) && Math.abs(more.at) < 0.5 && rows.every((r) => Math.abs(r.off.at) < 0.5 && r.has.at > 0.99)
      if (same && !id) { more.at = 0; return rest() }
      go()
    },
    /** The page or the card has another size now. */
    fit(to?: Seat) { if (!p || !goal) return; if (to) seat = to; read(); for (const r of rows) if (r.el && !r.gone) { const t = r.el.style.transform; r.el.style.transform = ""; r.h = r.el.offsetHeight; r.top = r.el.offsetTop; r.el.style.transform = t; r.put = undefined } if (id) paint() },
    leave() { cancelAnimationFrame(id); id = 0; rest(); p?.list.removeEventListener("scroll", onScroll); p = null; rows = []; z = null; u.at = u.v = 0; goal = 0 },
    get moving() { return !!id }, get part() { return u.at }, get going() { return goal },
  }
}
export type Drawer = ReturnType<typeof drawer>
