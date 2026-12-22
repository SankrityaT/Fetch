"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react"
import { useGlass } from "@/components/buttons/glass"
import type { Material } from "./types"

/** How far the eye is, in px. Nearer swells more. */
const EYE = 820
const OPEN = 520, SHUT = 200, TIGHT = 13
/**
 * What the eye follows is the lower edge coming down, so that is what moves evenly: it sets off softly and slows for
 * longer than it sped up. The angle of the roll is worked out from it.
 */
const fall = (t: number) => { const k = 1 - (1 - t) ** 4; return k * (1 - (1 - t) ** 9) }
/** How much of a sheet shows when it goes round this angle, and the angle for how much shows. */
const shows = (a: number) => (a < 1e-3 ? 1 : a < Math.PI ? Math.sin(a / 2) / (a / 2) : 2 / a)
const angle = (part: number) => { let lo = 0, hi = TIGHT; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (shows(m) > part) lo = m; else hi = m } return (lo + hi) / 2 }

/**
 * A menu is a sheet rolled up in its button. One number says how: the angle the whole sheet goes round, `a`, in radians.
 * At 0 it is flat. `mid` is the line nearest to you, `pin` the line that stays where it is.
 */
export function bend(a: number, high: number, mid: number, pin: number, one = false) {
  const r = high / Math.max(Math.abs(a), 1e-4), turn = (y: number) => Math.max(-Math.PI / 2, Math.min(Math.PI / 2, (y - mid) / r))
  const far = Math.max(Math.abs(turn(0)), Math.abs(turn(high))), away = pin - r * Math.sin(turn(pin))
  // The rim of the drum lies on the page, so all between comes towards you.
  // One piece with its button, it hangs from it: as wide as the button up there, and going away from you further down.
  const near = (t: number) => { const z = one ? Math.max(-EYE / 4, r * (Math.cos(t) - 1)) : Math.min(EYE / 3, r * (Math.cos(t) - Math.cos(far))); return EYE / (EYE - z) }
  return { /** Where a line of the sheet is now, how large, and how much it faces you. */ at: (y: number) => { const t = turn(y); return { y: away + r * Math.sin(t), big: near(t), face: Math.cos(t), hid: Math.abs((y - mid) / r) >= Math.PI / 2 - 0.02 } }, /** How wide it is at a height, as seen from the front. */ wide: (seen: number) => near(Math.asin(Math.max(-1, Math.min(1, (seen - away) / r)))) }
}

type Parts = { panel: HTMLElement; skin: HTMLElement; line: SVGPathElement; shade: HTMLElement; shadow: HTMLElement; ink: HTMLElement[]; rows: HTMLElement }
const parts = (panel: HTMLElement): Parts => { const q = <T extends Element>(s: string) => panel.querySelector<T & HTMLElement>(`:scope > [data-slot=${s}]`)!; return { panel, skin: q("skin"), line: panel.querySelector(":scope > [data-slot=line] path")!, shade: panel.querySelector<HTMLElement>(":scope > [data-slot=skin] > [data-slot=shade]")!, shadow: q("shadow"), rows: q("rows"), ink: [...panel.querySelectorAll<HTMLElement>("[data-ink]")].filter((x) => x.closest("[data-panel]") === panel) } }

const ROOM = 48
/** The outline of the drum seen from the front: its sides swell where it is nearest, and its corners stay round. */
function outline(wide: (y: number) => number, w: number, top: number, end: number, radius: number, shift: number) {
  const c = Math.min(radius, (end - top) / 2), ys: number[] = [], x = ROOM + w / 2, up: string[] = [], down: string[] = []
  for (let i = 0; i <= 7; i++) ys.push(top + c * (1 - Math.cos((i / 7) * Math.PI / 2)))
  for (let i = 1; i < 12; i++) ys.push(top + c + ((end - top - 2 * c) * i) / 12)
  for (let i = 7; i >= 0; i--) ys.push(end - c * (1 - Math.cos((i / 7) * Math.PI / 2)))
  for (const y of ys) {
    const d = Math.min(y - top, end - y), cut = d < c ? c - Math.sqrt(Math.max(0, c * c - (c - d) ** 2)) : 0, half = (w / 2) * wide(y) - cut, at = (y + ROOM + shift).toFixed(1)
    down.push(`${(x + half).toFixed(1)} ${at}`); up.unshift(`${(x - half).toFixed(1)} ${at}`)
  }
  return `M${down.join("L")}L${up.join("L")}Z`
}

function paint(p: Parts, a: number, o: { head: number; high: number; w: number; r: number; mid: number; pin: number; ys: number[]; tail: boolean; /** Where the list begins and ends, if there is more of it than fits. */ part?: [number, number] }, alpha: number) {
  const h = o.head, up = o.tail, b = bend(a, o.high, o.mid, o.pin, h > 0), start = up ? 0 : h
  p.ink.forEach((el, i) => {
    const y = o.ys[i], s = b.at(y)
    el.style.transform = `translateY(${(s.y - y).toFixed(2)}px) scale(${s.big.toFixed(4)},${(s.big * s.face).toFixed(4)})`
    el.style.opacity = s.hid ? "0" : (alpha * Math.min(1, s.face * 1.5)).toFixed(3)
  })
  // What there is no room for is still on the roll. It is not drawn beyond the edge of the sheet.
  if (o.part) p.rows.style.clipPath = `inset(${(b.at(o.part[0]).y - o.part[0]).toFixed(1)}px -${ROOM}px ${(o.part[1] - b.at(o.part[1]).y).toFixed(1)}px)`
  const top = b.at(0).y + start, end = b.at(o.high).y + start
  // With a head, the outline goes round both. There is no seam, because there are not two things.
  const from = h && !up ? 0 : top, to = h && up ? o.high + h : end, d = outline((y) => (h && (up ? y > o.high : y < 0) ? 1 : b.wide(y)), o.w, from - start, to - start, o.r, start)
  Object.assign(p.skin.style, { inset: `${-ROOM}px`, borderRadius: "0", clipPath: `path("${d}")`, opacity: String(Math.min(1, alpha * 1.6)) })
  p.line.setAttribute("d", d)
  // The shadow of the flat sheet has an edge of its own. This one is gone when that is all there is.
  p.line.parentElement!.style.opacity = String(alpha * Math.min(1, Math.abs(a) / 1.4))
  Object.assign(p.shadow.style, { top: `${from}px`, bottom: "auto", height: `${to - from}px`, opacity: String(alpha) })
  const dark = "light-dark(rgb(40 30 20/.24),rgb(0 0 0/.5))"
  Object.assign(p.shade.style, { top: `${top + ROOM}px`, height: `${end - top}px`, opacity: String(Math.min(1, Math.abs(a) / 2.6) * alpha), ...(h && { background: `linear-gradient(${up ? "to top" : "to bottom"},transparent 45%,${dark})` }) })
}
function rest(p: Parts) {
  for (const el of p.ink) { el.style.transform = ""; el.style.opacity = "" }
  for (const el of [p.skin, p.shadow, p.shade]) for (const k of ["inset", "top", "bottom", "height", "border-radius", "clip-path", "opacity"]) el.style.removeProperty(k)
  p.shade.style.removeProperty("background")
  p.rows.style.removeProperty("clip-path")
  p.line.setAttribute("d", "")
  delete p.panel.dataset.rolling
}

/** Rolled up it only blurs. On its way out it clears, until what is behind it looks the same as through the lens it becomes. */
const lens = (p: Parts, still: number) => { const rest = p.skin.dataset.lens; if (rest !== undefined) { const f = `blur(${(7 + 15 * Math.min(1, still * 2)).toFixed(1)}px) saturate(${(1.15 + 0.55 * Math.min(1, still * 2)).toFixed(2)})${rest}`; p.skin.style.backdropFilter = f; p.skin.style.setProperty("-webkit-backdrop-filter", f) } }
/** A list that scrolls keeps its frame, or it would lose its place. */
const long = (panel: HTMLElement) => { const l = panel.querySelector<HTMLElement>("[data-slot=rows]")!; return l.scrollHeight > l.clientHeight + 1 ? "long" : "" }
/** Rolls the sheet out once it is in its place, and up again when it goes. */
export function useRoll(box: RefObject<HTMLElement | null>, { ready, on, out, onGone, onFlat }: { ready: boolean; onFlat?: () => void; on: boolean; /** On its way out. */ out: boolean; onGone: () => void }) {
  const gone = useRef(onGone), flat = useRef(onFlat), now = useRef<{ part: number; alpha: number } | null>(null)
  useEffect(() => { gone.current = onGone; flat.current = onFlat })
  const measure = useCallback((p: Parts) => {
    const list = p.panel.querySelector<HTMLElement>("[data-slot=rows]")!, headEl = p.panel.querySelector<HTMLElement>(":scope > [data-slot=head]"), box = p.panel.getBoundingClientRect(), head = headEl?.offsetHeight ?? 0, tail = !!headEl && headEl.getBoundingClientRect().top > list.getBoundingClientRect().top
    const high = box.height - head, start = tail ? 0 : head, pinned = getComputedStyle(p.panel).getPropertyValue("--pin"), pin = pinned.endsWith("%") ? high : Math.max(0, Math.min(high, (parseFloat(pinned) || 0) - 0))
    // Pulled down, the middle of the sheet is nearest. Over a pick, the pick is.
    const mid = head ? (tail ? high : 0) : pin > 1 && pin < high - 1 ? pin : high / 2
    for (const el of p.ink) { el.style.transform = "" }
    const l = list.getBoundingClientRect(), part: [number, number] | undefined = long(p.panel) ? [l.top - box.top - start, l.bottom - box.top - start] : undefined
    return { part, head, tail, high, w: box.width, r: parseFloat(getComputedStyle(p.panel).borderTopLeftRadius) || 14, mid, pin, ys: p.ink.map((el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 - box.top - start }) }
  }, [])
  useLayoutEffect(() => {
    if (!ready || out || !box.current) return
    if (!on || matchMedia("(prefers-reduced-motion: reduce)").matches) { flat.current?.(); return }
    const p = parts(box.current), o = measure(p), was = now.current, least = was?.part ?? shows(TIGHT), faint = was?.alpha ?? 0.2, half = o.head ? 2 : 1, t0 = performance.now()
    p.panel.dataset.rolling = long(p.panel)
    let id = 0
    const step = (n: number) => {
      const t = Math.max(0, Math.min(1, (n - t0) / OPEN)), part = least + (1 - least) * fall(t), alpha = Math.min(1, faint + Math.max(0, n - t0) / 110)
      now.current = t >= 1 ? { part: 1, alpha: 1 } : { part, alpha }
      if (t >= 1) { rest(p); return flat.current?.() }
      paint(p, angle(part) / half, o, alpha)
      lens(p, 1 - part)
      id = requestAnimationFrame(step)
    }
    step(t0)
    return () => { cancelAnimationFrame(id); rest(p) }
  }, [ready, out, on, box, measure])
  useLayoutEffect(() => {
    if (!out) return
    const el = box.current
    if (!el || !on || matchMedia("(prefers-reduced-motion: reduce)").matches) { gone.current(); return }
    const p = parts(el), o = measure(p), t0 = performance.now(), was = now.current ?? { part: 1, alpha: 1 }, half = o.head ? 2 : 1
    p.panel.dataset.rolling = long(p.panel)
    let id = 0
    const step = (n: number) => {
      const t = Math.max(0, Math.min(1, (n - t0) / SHUT))
      if (t >= 1) return gone.current()
      const part = was.part + (Math.min(0.3, was.part) - was.part) * t * t * (3 - 2 * t), alpha = was.alpha * (1 - t ** 3)
      now.current = { part, alpha }
      paint(p, angle(part) / half, o, alpha)
      id = requestAnimationFrame(step)
    }
    step(t0)
    return () => cancelAnimationFrame(id)
  }, [out, on, box, measure])
}

/** What a long list hasn't shown yet is still on the roll: its rows go round the edge, and lie flat at the end of the list. */
export function useEdges(list: RefObject<HTMLElement | null>, on: boolean, key: string) {
  useLayoutEffect(() => {
    const el = list.current
    if (!el || !on) return
    // In a short window most of it stays flat, or there would be nothing left to read.
    const reach = () => Math.min(74, el.clientHeight / 5)
    let bent: HTMLElement[] = [], id = 0, since = -Infinity
    const read = () => {
      const more = el.scrollHeight - el.clientHeight, above = el.scrollTop, below = more - above
      // Straight out of its roll the sheet lies flat, and its ends curl up from there.
      if (el.closest("[data-rolling]")) { since = 0; return }
      if (since === 0) since = performance.now()
      const k = Math.min(1, (performance.now() - since) / 240), curl = k * k * (3 - 2 * k)
      const next: HTMLElement[] = []
      if (more > 1) {
        const b = el.getBoundingClientRect(), all = [...el.querySelectorAll<HTMLElement>("[data-ink]")], REACH = reach(), put: [HTMLElement, number, number][] = []
        for (const ink of all) {
          const r = ink.parentElement!.getBoundingClientRect(), y = r.top + r.height / 2
          if (r.bottom < b.top - 4 || r.top > b.bottom + 4) continue
          const up = Math.max(0, 1 - (y - b.top) / REACH) * Math.min(1, above / 30), down = Math.max(0, 1 - (b.bottom - y) / REACH) * Math.min(1, below / 30), t = Math.min(1.15, Math.max(up, down)) * curl
          if (t > 0.01) put.push([ink, t, up > down ? 1 : -1])
        }
        for (const [ink, t, way] of put) { const c = Math.cos(t * 1.25); ink.style.transform = `translateY(${(way * t * t * 9).toFixed(1)}px) scale(${(1 - t * 0.05).toFixed(3)},${c.toFixed(3)})`; ink.style.opacity = (1 - t * 0.72).toFixed(2); next.push(ink) }
      }
      for (const x of bent) if (!next.includes(x)) { x.style.transform = ""; x.style.opacity = "" }
      bent = next
      if (k < 1) id = requestAnimationFrame(read)
    }
    read()
    const soon = () => { cancelAnimationFrame(id); id = requestAnimationFrame(read) }
    el.addEventListener("scroll", soon, { passive: true })
    const size = new ResizeObserver(soon), done = new MutationObserver(soon), panel = el.closest("[data-panel]")
    size.observe(el)
    if (panel) done.observe(panel, { attributes: true, attributeFilter: ["data-rolling"] })
    return () => { cancelAnimationFrame(id); el.removeEventListener("scroll", soon); size.disconnect(); done.disconnect(); for (const x of bent) { x.style.transform = ""; x.style.opacity = "" } }
  }, [list, on, key])
}

/**
 * The clearer it gets, the more it evens out what is behind it: sunglasses on dark, a milky pane on light. So its words
 * can be read over anything, at any setting. 85 and 178 are the lightest and the darkest ground they still stand out from.
 */
function even(c: number, dark: boolean) {
  if (c <= 0.05) return ""
  if (dark) { const b = (85 - 35 * (1 - c)) / (250 * c); return b < 1 ? ` brightness(${b.toFixed(3)})` : "" }
  const low = Math.max(0, (178 - 251 * (1 - c)) / c), k = (255 - low) / (255 + low)
  return low > 0 ? ` contrast(${k.toFixed(3)}) brightness(${(2 / (1 + k)).toFixed(3)})` : ""
}
/** What the sheet is made of. */
export function useSkin(ref: RefObject<HTMLElement | null>, material: Material, clear = 0.25, /** While it rolls it is only blurred. */ flat = true, /** What its words stand in. */ words: RefObject<HTMLElement | null> = ref) {
  const c = Math.max(0, Math.min(1, clear)), see = material !== "solid", [dark, setDark] = useState(false), bends = material === "glass", glass = useGlass(ref, bends && flat, { rim: 18, by: 22, blur: 7, split: 0.12 })
  useLayoutEffect(() => { if (!see || !words.current) return; const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!; c.fillStyle = getComputedStyle(words.current).color; c.fillRect(0, 0, 1, 1); const [r, g, b] = c.getImageData(0, 0, 1, 1).data; setDark(r + g + b > 380) })
  const calm = see ? even(c, dark) : "", plain = `blur(22px) saturate(1.7)${calm}`, bent = glass.style.backdropFilter && `${glass.style.backdropFilter}${calm}`
  return { filter: glass.filter, see, lens: bends && see ? calm : undefined, style: see ? { background: `color-mix(in oklab, var(--color-shell) ${Math.round((1 - c) * 100)}%, transparent)`, ...(bent ? { backdropFilter: bent, WebkitBackdropFilter: bent } : { backdropFilter: plain, WebkitBackdropFilter: plain }) } : { background: "var(--color-shell)" } }
}
