/** Where things live on the page, and the way there. An element says so with data-home="file-7". */
export type Ids = string | string[] | undefined

/** What can really be seen of it: not in a folded list, nor scrolled out of one. */
function seen(el: Element) {
  if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
  if (!r.width || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false
  for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
    if (getComputedStyle(up).overflow === "visible") continue
    const b = up.getBoundingClientRect()
    if (x < b.left || x > b.right || y < b.top || y > b.bottom) return false
  }
  return true
}
/** The first of its homes that is on the screen. The panel the toasts are in is asked first. */
export function homeOf(ids: Ids, near?: Element | null) {
  for (const id of ids === undefined ? [] : [ids].flat()) for (const root of [near, document.body]) {
    const el = root && [...root.querySelectorAll(`[data-home~="${CSS.escape(id)}"]`)].find(seen)
    if (el) return el
  }
}

/** Where in it the picture belongs, if it says so with data-spot: the face in a row, the icon in a menu. */
export const spot = (home: Element) => home.querySelector("[data-spot]") ?? home

const EASE = "cubic-bezier(.2,.8,.2,1)"
const at = (box: HTMLElement, r: DOMRect) => { box.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;margin:0;pointer-events:none` }

/** A line round a home: once when something lands there, or for as long as someone points at its toast. */
export function ring(sky: HTMLElement, home: Element, stay = false, moves = true) {
  const el = spot(home), r = el.getBoundingClientRect(), box = document.createElement("div"), round = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 6
  at(box, new DOMRect(r.left - 3, r.top - 3, r.width + 6, r.height + 6))
  box.dataset.ring = stay ? "points" : "landed"
  box.style.borderRadius = `${Math.min(round + 3, (r.height + 6) / 2)}px`
  box.style.boxShadow = "inset 0 0 0 1.5px var(--color-ink)"
  sky.append(box)
  const gone = () => box.remove()
  if (!stay) { if (moves) box.animate([{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0, transform: `scale(${1 + 10 / r.width}, ${1 + 10 / r.height})` }], { duration: 900, easing: EASE }).onfinish = gone; else setTimeout(gone, 900) }
  else if (moves) box.animate([{ opacity: 0 }, { opacity: 1 }], 140)
  return gone
}

/** Something landed here: a line round it, and the thing itself gives under it. */
export function arrived(sky: HTMLElement, home: Element, moves: boolean, land?: (el: Element) => void) {
  if (!home.isConnected) return
  ring(sky, home, false, moves)
  if (moves) spot(home).animate([{ scale: 1 }, { scale: 0.86, offset: 0.28 }, { scale: 1.07, offset: 0.62 }, { scale: 1 }], { duration: 340, easing: "ease-out" })
  land?.(home)
}

/** Takes something from one place to another, in an arc, and ends in its new size. `paper`: what is round the picture goes on the way. */
function carry(sky: HTMLElement, what: HTMLElement, from: DOMRect, to: DOMRect, land: () => void, { speed = 0, fades = true, paper = false } = {}) {
  const x = document.createElement("div"), y = document.createElement("div")
  at(x, from); y.style.cssText = "position:absolute;inset:0"
  x.dataset.flight = ""
  what.style.cssText += ";position:absolute;left:0;top:0;transform-origin:0 0;visibility:visible;opacity:1;margin:0"
  y.append(what); x.append(y); sky.append(x)
  const w = parseFloat(what.style.width), h = parseFloat(what.style.height), rim = paper ? (w - 48) / w : 0, begin = Math.min(from.width / w, from.height / h), small = Math.min(1.2, Math.max(0.3, Math.min(to.width, to.height) / (w * (1 - rim))))
  const dx = to.left + to.width / 2 - from.left - (w * small) / 2, dy = to.top + to.height / 2 - from.top - (h * small) / 2, far = Math.hypot(dx, dy), duration = Math.max(240, Math.min(400, 220 + far * 0.24)), push = Math.max(-120, Math.min(120, speed * 60))
  // Sideways first, up later: that is what bends the way.
  x.animate([{ transform: "none" }, ...(push ? [{ transform: `translateX(${push}px)`, offset: 0.2, easing: "ease-in-out" }] : []), { transform: `translateX(${dx}px)` }], { duration, easing: "cubic-bezier(.35,.1,.3,1)", fill: "forwards" })
  y.animate([{ transform: "none" }, { transform: `translateY(${dy}px)` }], { duration, easing: "cubic-bezier(.55,-.1,.6,1)", fill: "forwards" })
  what.animate([{ transform: `scale(${begin})`, opacity: 1 }, { opacity: 1, offset: 0.86 }, { transform: `scale(${small})`, opacity: fades ? 0 : 1 }], { duration, easing: "cubic-bezier(.4,0,.4,1)", fill: "forwards" }).onfinish = () => { x.remove(); land() }
}
/** A copy that keeps its size, wherever it is put. */
const drawing = (el: HTMLElement) => { const c = el.cloneNode(true) as HTMLElement; for (const e of [c, ...c.querySelectorAll("*")]) { e.removeAttribute("data-part"); e.removeAttribute("data-thing"); e.removeAttribute("id") } c.style.width = `${el.offsetWidth}px`; c.style.height = `${el.offsetHeight}px`; return c }

/** Sends it to a home that is on the screen. */
export const fly = (sky: HTMLElement, what: HTMLElement, from: DOMRect, home: Element, { speed, paper, land }: { speed?: number; paper?: boolean; land: () => void }) => carry(sky, paper ? what : drawing(what), from, spot(home).getBoundingClientRect(), land, { speed, paper })

/** Sends a picture home. Where that is, is asked a moment later, when the page has made room for it. */
export function sendHome(sky: HTMLElement, picture: Element | null | undefined, ids: Ids, near: Element | null | undefined, { moves, land }: { moves: boolean; land?: (el: Element) => void }) {
  if (!ids) return
  const from = picture?.getBoundingClientRect(), copy = picture ? drawing(picture as HTMLElement) : undefined
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const home = homeOf(ids, near)
    if (!home) return
    if (!moves || !from?.width || !copy) return arrived(sky, home, moves, land)
    carry(sky, copy, from, spot(home).getBoundingClientRect(), () => arrived(sky, home, true, land))
  }))
}
/** Brings a picture from where it was into the toast that has just come. `twin`: the same one in the drawing that folds. */
export function bring(sky: HTMLElement, picture: HTMLElement, from: DOMRect, twin?: HTMLElement) {
  const to = picture.getBoundingClientRect(), side = Math.min(from.width, from.height, to.width), copy = drawing(picture)
  const both = [picture, twin].filter((x) => x !== undefined)
  for (const p of both) p.style.visibility = "hidden"
  carry(sky, copy, new DOMRect(from.left + (from.width - side) / 2, from.top + (from.height - side) / 2, side, side), to, () => { for (const p of both) p.style.visibility = "" }, { fades: false })
}
