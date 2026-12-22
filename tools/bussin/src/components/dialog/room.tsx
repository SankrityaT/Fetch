"use client"

import { createContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import type { Rect } from "./morph"

/** What lies behind a dialog: the page, or the dialog it was opened from. */
export type Behind = {
  /** How far it has stepped back, from 0 to 1. */
  step: (k: number) => void
  /** Where something that lies at `r` is, once it has stepped back by `k`. */
  place: (r: Rect, k: number) => Rect
  /** Measures something as if it hadn't stepped back. */
  flat: <T>(f: () => T) => T
  /** It can't be used while something is over it. */
  hold: (on: boolean) => void
}
export type Room = Behind & {
  /** Dialogs stay inside it, and the rest of the page goes on. */
  own: boolean
  over: HTMLElement | null
  /** Someone has just touched it, so the keyboard may follow. A demo that plays by itself takes nothing. */
  touched: () => boolean
}
export const RoomContext = createContext<Room | null>(null)

/**
 * What steps back when a dialog opens. Put it round your page, inside anything that is fixed to the screen.
 * With `own`, dialogs open inside it instead of over the page: a preview, a phone in a frame, one half of a split screen.
 */
export function DialogRoom({ own = false, className = "", inside = "", children }: { own?: boolean; className?: string; /** For the part that steps back. */ inside?: string; children: ReactNode }) {
  const back = useRef<HTMLDivElement>(null), [over, setOver] = useState<HTMLElement | null>(null), hand = useRef(0), turn = useRef({ x: 0, y: 0 })
  const room = useMemo<Room>(() => ({
    own, over, touched: () => performance.now() - hand.current < 1500,
    hold(on) { if (own && back.current) back.current.inert = on },
    step(k) {
      const el = back.current
      if (!el) return
      if (k && !el.style.scale) { const r = el.getBoundingClientRect(), x = own ? (r.left + r.right) / 2 : innerWidth / 2, y = own ? (r.top + r.bottom) / 2 : innerHeight / 2; turn.current = { x: x - r.left, y: y - r.top }; el.style.transformOrigin = `${x - r.left}px ${y - r.top}px` }
      el.style.scale = k ? `${1 - 0.04 * k}` : ""
    },
    place(r, k) {
      const el = back.current
      if (!el || !k) return r
      // Read as it is now, so it stays right when someone scrolls meanwhile.
      const b = el.getBoundingClientRect(), z = parseFloat(el.style.scale) || 1, x = b.left + turn.current.x * z, y = b.top + turn.current.y * z, s = 1 - 0.04 * k
      return { left: x + (r.left - x) * s, right: x + (r.right - x) * s, top: y + (r.top - y) * s, bottom: y + (r.bottom - y) * s }
    },
    flat(f) {
      const el = back.current, s = el?.style.scale
      if (!el || !s) return f()
      el.style.scale = ""
      const out = f()
      el.style.scale = s
      return out
    },
  }), [own, over])
  useEffect(() => {
    if (!own) return
    const el = back.current!.parentElement!, on = (e: Event) => { if (e.isTrusted) hand.current = performance.now() }
    el.addEventListener("pointerdown", on, true); el.addEventListener("keydown", on, true)
    return () => { el.removeEventListener("pointerdown", on, true); el.removeEventListener("keydown", on, true) }
  }, [own])
  return (
    <RoomContext value={room}>
      <div data-room={own ? "own" : ""} className={`${own ? "relative isolate" : ""} ${className}`}>
        <div ref={back} data-slot="behind" className={`${own ? "h-full overflow-clip rounded-[inherit]" : ""} ${inside}`}>{children}</div>
        {/* Its corners aren't cut here: Chrome would then blur a box behind a bent glass, and not its shape. The veil has them. */}
        {own && <div ref={setOver} data-slot="over" className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] *:pointer-events-auto empty:hidden" />}
      </div>
    </RoomContext>
  )
}

let locks = 0, was = { overflow: "", gutter: "" }
/** Holds the page where it is. Its scrollbar keeps its room, so nothing moves aside. */
export function hold() {
  const s = document.documentElement.style
  if (!locks++) { was = { overflow: s.overflow, gutter: s.scrollbarGutter }; if (innerWidth > document.documentElement.clientWidth) s.scrollbarGutter = "stable"; s.overflow = "hidden" }
  let on = true
  return () => { if (!on) return; on = false; if (!--locks) { s.overflow = was.overflow; s.scrollbarGutter = was.gutter } }
}
