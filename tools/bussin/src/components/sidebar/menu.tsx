"use client"

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react"
import type { IconSet } from "@/components/icons"
import type { Action } from "./types"

/** Puts something against what it belongs to, above everything else on the page, so no scrolling list or rounded frame can cut it off. */
export function useFloat(anchor: Element | null, side: "under" | "beside", gap = 6, /** Line up with its right edge. */ right = false) {
  const box = useRef<HTMLDivElement>(null), [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" })
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !anchor) return
    if (!el.matches(":popover-open")) el.showPopover?.()
    const put = () => {
      const from = anchor.getBoundingClientRect(), w = el.offsetWidth, h = Math.min(el.scrollHeight, innerHeight - 16), edge = 8
      const clamp = (n: number, size: number, all: number) => Math.max(edge, Math.min(n, all - edge - size))
      if (side === "beside") return setStyle({ left: clamp(from.right + gap, w, innerWidth), top: clamp(from.top + from.height / 2 - h / 2, h, innerHeight), transformOrigin: "0 50%" })
      const under = from.bottom + gap + h <= innerHeight - edge || from.top < innerHeight - from.bottom
      // It grows from the side its button is nearer to.
      const end = right || from.left + w > innerWidth - edge
      const left = clamp(end ? from.right - w : from.left, w, innerWidth)
      setStyle({ left, ...(under ? { top: from.bottom + gap, maxHeight: innerHeight - from.bottom - gap - edge } : { bottom: innerHeight - from.top + gap, maxHeight: from.top - gap - edge }), transformOrigin: `${Math.round(from.left + from.width / 2 - left)}px ${under ? "0" : "100%"}` })
    }
    put()
    addEventListener("resize", put)
    addEventListener("scroll", put, true)
    return () => { removeEventListener("resize", put); removeEventListener("scroll", put, true) }
  }, [anchor, side, gap, right])
  return { box, style }
}

type MenuProps = { label: string; actions: Action[]; anchor: Element; icons: IconSet; radius: number; grow: boolean; /** Line up with the right edge of what opened it. */ right?: boolean; /** `back`: the keyboard goes back to what opened it. */ onClose: (back: boolean) => void }

/** A short list of things to do, out of the button that opened it. */
export function ActionMenu({ label, actions, anchor, icons, radius, grow, right, onClose }: MenuProps) {
  const { box, style } = useFloat(anchor, "under", 6, right), [said, setSaid] = useState<string | null>(null), close = useRef(onClose), marks = actions.some((a) => a.on !== undefined)
  useEffect(() => { close.current = onClose })
  const seen = style.visibility !== "hidden"
  useEffect(() => { if (seen) box.current?.querySelector("button")?.focus({ preventScroll: true }) }, [seen, box])
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) close.current(false) }
    addEventListener("pointerdown", away, true)
    return () => removeEventListener("pointerdown", away, true)
  }, [anchor, box])
  useEffect(() => { if (!said) return; const id = setTimeout(() => close.current(true), 1100); return () => clearTimeout(id) }, [said])
  const onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); return onClose(true) }
    const all = [...box.current!.querySelectorAll("button")], at = all.indexOf(document.activeElement as HTMLButtonElement)
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    all[(to + all.length) % all.length]?.focus()
  }
  const Done = icons.icons.done
  return (
    <div ref={box} popover="manual" role="menu" aria-label={label} data-slot="menu" onKeyDown={onKeyDown} onContextMenu={(e) => e.preventDefault()} style={{ ...style, borderRadius: radius }}
      className={`fixed inset-auto z-50 m-0 w-max max-w-[min(300px,calc(100vw-16px))] min-w-[196px] overflow-y-auto border-0 bg-shell p-[5px] text-start text-sm text-ink shadow-soft [scrollbar-width:none] ${grow ? "animate-grow" : ""}`}>
      {actions.map((a) => {
        const Icon = said === a.id ? Done : a.icon && icons.icons[a.icon]
        return (
          <button key={a.id} type="button" role={a.on === undefined ? "menuitem" : "menuitemradio"} aria-checked={a.on} onPointerEnter={(e) => e.pointerType === "mouse" && e.currentTarget.focus({ preventScroll: true })}
            onClick={async () => { if (!a.said) onClose(true); if ((await a.go()) !== false && a.said) setSaid(a.id) }} style={{ borderRadius: Math.max(5, radius - 5) }}
            className={`flex w-full items-center text-start outline-none ${a.mark ? "min-h-11 gap-3 py-2 pr-3 pl-2" : "min-h-9 gap-2.5 px-2.5 py-1.5"} focus:bg-wash focus-visible:inset-ring-2 focus-visible:inset-ring-ink/70 pointer-coarse:min-h-11`}>
            {/* A logo or a letter keeps the 28px it has everywhere else. Only an icon fits the small place. */}
            {(Icon || a.mark) && <span data-slot="mark" className={`grid shrink-0 place-items-center ${a.mark ? "size-7 text-ink" : "size-[18px] text-soft"}`}>{Icon ? <Icon size={16} /> : a.mark}</span>}
            <span className="min-w-0 flex-1 leading-5"><span aria-live="polite" className="block truncate font-medium">{said === a.id ? a.said : a.name}</span>{a.note && <span className="block truncate text-[13px] text-soft">{a.note}</span>}</span>
            {marks && <span className={a.on ? "" : "invisible"}><Done size={15} /></span>}
          </button>
        )
      })}
    </div>
  )
}

/** The words a folded sidebar covers. They are the answer, so they don't wait. */
export function Tip({ anchor, name, says, radius }: { anchor: Element; name: string; says?: string; radius: number }) {
  const { box, style } = useFloat(anchor, "beside", 10)
  return (
    <div ref={box} popover="manual" aria-hidden data-slot="peek" style={{ ...style, borderRadius: Math.min(12, radius) }} className="pointer-events-none fixed inset-auto z-50 m-0 max-w-[260px] border-0 bg-shell px-3 py-2 text-sm leading-[18px] text-ink shadow-soft">
      <span className="block truncate font-medium">{name}</span>{says && <span className="block truncate text-[13px] text-soft">{says}</span>}
    </div>
  )
}
