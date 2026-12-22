"use client"

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react"

type Rect = { left: number; top: number; right: number; bottom: number }
/** under: below what opened it, or above where there is no room. over: the picked line right on top of what opened it. joined: one piece with what opened it. beside: a further level. at: where the pointer was. */
export type How = "under" | "over" | "beside" | "at" | "joined"
const EDGE = 8, TALL = 400

/** Puts a panel where it belongs, above everything else on the page, so no scrolling list or rounded frame can cut it off. */
export function usePlace(from: () => Element | Rect | null | undefined, how: How, { gap = 6, right = false, wide = false, still = false }: { gap?: number; /** Laid in the page, to look at. */ still?: boolean; right?: boolean; /** At least as wide as what opened it. */ wide?: boolean } = {}) {
  const box = useRef<HTMLDivElement>(null), get = useRef(from), first = useRef(true), held = useRef<{ top: number; left: number; f: { left: number; top: number } } | null>(null), side = useRef<boolean | null>(null), [style, setStyle] = useState<CSSProperties & { "--pin"?: string }>({ visibility: "hidden" })
  useLayoutEffect(() => { get.current = from })
  useLayoutEffect(() => {
    const el = box.current!
    if (still) return setStyle({})
    if (!el.matches(":popover-open")) el.showPopover?.()
    const put = () => {
      const a = get.current()
      if (!a) return
      const f = a instanceof Element ? a.getBoundingClientRect() : a, list = el.querySelector<HTMLElement>("[data-slot=rows]"), most = innerHeight - 2 * EDGE
      const least = wide && how !== "over" ? f.right - f.left : undefined
      const w = Math.max(el.offsetWidth, least ?? 0), rest = el.offsetHeight - (list?.clientHeight ?? 0), h = Math.min(how === "over" ? most : Math.min(most, TALL), rest + (list?.scrollHeight ?? 0))
      const inX = (n: number) => Math.max(EDGE, Math.min(n, innerWidth - EDGE - w)), inY = (n: number, tall = h) => Math.max(EDGE, Math.min(n, innerHeight - EDGE - tall))
      const rtl = getComputedStyle(a instanceof Element ? a : el).direction === "rtl"
      const set = (s: CSSProperties & { "--pin"?: string }) => { const next = { ...s, minWidth: least }; setStyle((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next)) }
      // It keeps its side while the page moves, unless there is next to nothing left on it.
      const choose = (fits: boolean, one: number, two: number) => { const need = Math.min(h, 200), keep = side.current; return (side.current = keep === null ? fits || one >= two : (keep ? one : two) < need && (keep ? two : one) > (keep ? one : two) ? !keep : keep) }
      // It lies on what was pressed, so it goes with it.
      if (how === "at" && held.current) return set({ left: held.current.left + f.left - held.current.f.left, top: held.current.top + f.top - held.current.f.top, maxHeight: Math.min(most, TALL), "--pin": `${Math.round(held.current.f.top - held.current.top)}px` })
      if (how === "at" && el.offsetWidth) held.current = { left: f.left + w > innerWidth - EDGE ? inX(f.left - w) : f.left, top: inY(f.top), f: { left: f.left, top: f.top } }
      if (how === "at") return set({ left: f.left + w > innerWidth - EDGE ? inX(f.left - w) : f.left, top: inY(f.top), maxHeight: Math.min(most, TALL), "--pin": `${Math.round(f.top - inY(f.top))}px` })
      if (how === "beside") {
        const after = rtl ? f.left - gap - w < EDGE : f.right + gap + w <= innerWidth - EDGE
        // Its first line stands level with the line it came from.
        return set({ left: inX(after ? f.right + gap : f.left - gap - w), top: inY(f.top - 5), maxHeight: Math.min(most, TALL), "--pin": `${Math.round((f.top + f.bottom) / 2 - inY(f.top - 5))}px` })
      }
      const row = how === "over" && el.querySelector<HTMLElement>("[data-slot=row][aria-selected=true]")
      if (row && list && a instanceof Element) {
        const lead = (x: Element) => { const r = (x.querySelector("[data-slot=lead]") ?? x.querySelector("[data-slot=name]") ?? x).getBoundingClientRect(); return rtl ? r.right : r.left }, b = el.getBoundingClientRect()
        const inset = lead(row) - (rtl ? b.right : b.left), left = inX(lead(a) - inset - (rtl ? w : 0))
        // Its own place in the whole list, then the list is scrolled and cut so that line stays where your eye is.
        const at = rest / 2 + row.offsetTop + row.offsetHeight / 2, mid = (f.top + f.bottom) / 2, over = Math.max(0, EDGE - (mid - at)), top = Math.max(EDGE, mid - at)
        const tall = Math.min(h - over, innerHeight - EDGE - top), short = Math.min(h, 160)
        if (tall >= short) {
          if (first.current) { el.style.maxHeight = `${tall}px`; list.scrollTop = over }
          return set({ left, top, maxHeight: tall, "--pin": `${Math.round(mid - top)}px` })
        }
      }
      if (how === "joined") {
        const down = innerHeight - f.top - EDGE, up = f.bottom - EDGE, falls = choose(h <= down, down, up)
        return set({ left: f.left, width: f.right - f.left, ...(falls ? { top: f.top, maxHeight: down } : { bottom: innerHeight - f.bottom, maxHeight: up, flexDirection: "column-reverse" }), "--pin": falls ? "0px" : "100%" })
      }
      const below = innerHeight - f.bottom - gap - EDGE, above = f.top - gap - EDGE, under = choose(h <= below, below, above), tall = Math.min(TALL, under ? below : above)
      if (first.current && list) { const pick = el.querySelector<HTMLElement>("[data-slot=row][aria-selected=true]"); if (pick) { el.style.maxHeight = `${tall}px`; list.scrollTop = pick.offsetTop + pick.offsetHeight / 2 - list.clientHeight / 2 } }
      const end = right !== rtl || f.left + w > innerWidth - EDGE, left = inX(end ? f.right - w : f.left)
      set({ left, ...(under ? { top: f.bottom + gap, maxHeight: tall } : { bottom: innerHeight - f.top + gap, maxHeight: tall }), "--pin": under ? "0px" : "100%" })
    }
    put()
    first.current = false
    const ro = new ResizeObserver(put)
    ro.observe(el)
    const scrolled = (e: Event) => { if (!el.contains(e.target as Node)) put() }
    addEventListener("resize", put)
    addEventListener("scroll", scrolled, true)
    return () => { ro.disconnect(); removeEventListener("resize", put); removeEventListener("scroll", scrolled, true) }
  }, [how, gap, right, wide, still])
  return { box, style }
}
