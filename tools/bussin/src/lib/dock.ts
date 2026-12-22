"use client"

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react"

/**
 * Keeps a panel in line with what opened it. `clear` puts it outside the whole composer, for lists that open while
 * you type and must not cover your words. Otherwise it sits right on the button, so you see what it belongs to.
 * On a screen too short for either side, such as a phone on its side, it opens beside the button and uses the full height.
 * It never covers the button: a second press there has to close it, not choose something.
 * Menus start 10px further out, so their icons line up with the one that was pressed. Set `shift` to 0 for a panel that starts where its cause starts.
 * It stays as wide as the nearest [data-composer], or may use the whole screen inside a [data-dock].
 */
export function useDock(anchor: () => DOMRect | undefined, align: "start" | "end" = "start", most = 300, clear = false, shift = 10) {
  const box = useRef<HTMLDivElement>(null)
  const tall = useRef(0) // its height before any limit
  const [place, setPlace] = useState<{ left: number; top?: number; bottom?: number; from: string; room: number }>()

  useLayoutEffect(() => {
    const put = () => {
      const el = box.current, from = anchor(), parent = el?.offsetParent?.getBoundingClientRect(), home = el?.closest<HTMLElement>("[data-composer], [data-dock]"), whole = clear ? home?.getBoundingClientRect() : from
      if (!el || !from || !parent || !home || !whole) return
      const w = el.offsetWidth, edge = 8, free = home.hasAttribute("data-dock")
      const x = align === "end" ? from.right - w : from.left - shift
      const [min, max] = free ? [edge, innerWidth - edge] : [Math.max(edge, parent.left - edge), Math.min(innerWidth - edge, parent.right + edge)]
      const left = Math.max(min, Math.min(x, max - w)) - parent.left
      const above = whole.top - 14, below = innerHeight - whole.bottom - 14
      // Judged by its full height, so a list that gets shorter as you type doesn't change sides.
      tall.current = Math.max(tall.current, el.scrollHeight)
      const need = Math.min(most, tall.current), up = above >= need || above > below
      const right = from.right + 6 + w <= innerWidth - edge, beside = !clear && Math.max(above, below) < Math.min(need, 280) && (right || from.left - 6 - w >= edge)
      if (beside) {
        const room = Math.min(most, innerHeight - 2 * edge), top = Math.max(edge, Math.min(from.top + from.height / 2 - Math.min(need, room) / 2, innerHeight - edge - Math.min(need, room)))
        const next = { left: (right ? from.right + 6 : from.left - 6 - w) - parent.left, top: top - parent.top, room, from: `${right ? "0" : "100%"} ${Math.round(from.top + from.height / 2 - top)}px` }
        return setPlace((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next))
      }
      const originX = Math.round((align === "end" ? from.right - 14 : from.left + 6) - parent.left - left)
      const next = {
        left, room: Math.max(120, Math.min(most, up ? above : below)), from: `${originX}px ${up ? "100%" : "0"}`,
        ...(up ? { bottom: parent.bottom - whole.top + 6 } : { top: whole.bottom - parent.top + 6 }),
      }
      setPlace((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next))
    }
    put()
    addEventListener("resize", put)
    addEventListener("scroll", put, true)
    return () => { removeEventListener("resize", put); removeEventListener("scroll", put, true) }
  })
  return { box, style: { left: place?.left ?? 0, top: place?.top, bottom: place?.bottom, transformOrigin: place?.from, maxHeight: place?.room, visibility: place ? undefined : "hidden" } as CSSProperties }
}
