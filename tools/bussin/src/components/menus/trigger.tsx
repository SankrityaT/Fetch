"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react"
import { FACE, LIT } from "@/components/buttons/button"
import { HEIGHT, ICON, rem, TEXT } from "@/components/buttons/look"
import type { Seen } from "./rows"

/** Open, going, or gone. While it goes it can still be seen, but not pressed. */
export function useOpen(root: RefObject<HTMLElement | null>) {
  const [now, setNow] = useState<"shut" | "open" | "out">("shut"), was = useRef<Element | null>(null), [takes, setTakes] = useState(true), held = useRef(true), [keys, setKeys] = useState(false)
  /** Opened by a script, such as a demo that plays, it leaves the keyboard where someone may be writing. */
  const show = useCallback((byHand = true, keys = false) => { was.current = document.activeElement; setKeys(keys); held.current = byHand; setTakes(byHand); setNow("open") }, [])
  /** `back`: the keyboard goes back to where it was, unless what was picked has taken it somewhere else. */
  const hide = useCallback((back = true) => {
    setNow((n) => (n === "open" ? "out" : n))
    const el = document.activeElement
    if (!back || !held.current || (el && el !== document.body && !el.closest("[data-panel]"))) return
    const to = was.current?.matches("input, textarea, [contenteditable]") && was.current.isConnected ? (was.current as HTMLElement) : root.current?.querySelector<HTMLElement>("[data-trigger]") ?? root.current
    to?.focus({ preventScroll: true })
  }, [root])
  const gone = useCallback(() => setNow((n) => (n === "out" ? "shut" : n)), [])
  useEffect(() => {
    if (now !== "open") return
    const away = (e: PointerEvent) => { const t = e.target as Element; if (!root.current?.contains(t)) hide(false) }
    const left = () => { if (document.activeElement?.tagName === "IFRAME") hide(false) }
    // Scrolled out of sight, what it belongs to is gone, and so is it.
    const off = () => { const r = root.current?.getBoundingClientRect(); if (r && (r.bottom < 0 || r.top > innerHeight)) hide(false) }
    addEventListener("pointerdown", away, true); addEventListener("blur", left); addEventListener("scroll", off, true)
    return () => { removeEventListener("scroll", off, true); removeEventListener("pointerdown", away, true); removeEventListener("blur", left) }
  }, [now, hide, root])
  return { open: now === "open", up: now !== "shut", takes, keys, out: now === "out", show, hide, gone }
}

/**
 * One gesture with a mouse: press, drag to a line, let go. Or press, look, press. A finger and the keyboard open it as any button.
 * `drop` gets the element the pointer was let go over.
 */
export function usePress(open: boolean, show: (byHand?: boolean, keys?: boolean) => void, hide: () => void, drop: (el: Element) => void) {
  const took = useRef(false), last = useRef(drop)
  useEffect(() => { last.current = drop })
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button || e.ctrlKey) return
      took.current = true
      if (open) return hide()
      show()
      const x = e.clientX, y = e.clientY, t = e.timeStamp
      const up = (u: PointerEvent) => {
        removeEventListener("pointerup", up, true); removeEventListener("pointercancel", stop, true)
        // Let go where it was pressed, it was a press, not a drag, whatever has opened under it.
        if (u.timeStamp - t < 260 || Math.hypot(u.clientX - x, u.clientY - y) < 6) return
        const el = document.elementFromPoint(u.clientX, u.clientY)
        if (el) last.current(el)
      }
      const stop = () => { removeEventListener("pointerup", up, true); removeEventListener("pointercancel", stop, true) }
      addEventListener("pointerup", up, true); addEventListener("pointercancel", stop, true)
    },
    // The browser would give the focus to the button after this, and take it from the list that has just opened.
    onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
    onClick: (e: React.MouseEvent) => { if (took.current) { took.current = false; return } if (open) hide(); else show(e.isTrusted, e.isTrusted && e.detail === 0) },
    onKeyDown: (e: React.KeyboardEvent) => { if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); show(true, true) } },
  }
}

type FaceProps = { look: Seen; open: boolean; icon?: ReactNode; big?: boolean; bare?: boolean; joined?: boolean; /** Drawn again on top of the open sheet. */ copy?: boolean; off?: boolean; wide?: boolean; children: ReactNode }
/** What the button looks like. A menu that is one piece with it draws the same once more, in the same place. */
export function Face({ look, open, icon, big, bare, joined, copy, off, wide, children }: FaceProps) {
  const { size, kind, finish, motion, icons } = look, Fold = icons.icons.fold, px = ICON[size], high = joined && big ? 44 : HEIGHT[size], corner = joined ? look.radius : Math.min(look.radius - look.pad, high / 2)
  return (
    <span data-slot={copy ? "copy" : "face"} style={{ height: rem(high), borderRadius: corner, ...(bare && { width: rem(high) }), ...(joined && big && { paddingInlineStart: look.pad + 10 }) }}
      className={`relative flex w-full items-center font-medium whitespace-nowrap ${TEXT[size]} ${big ? "gap-2.5" : "gap-2"} ${bare ? "justify-center" : joined && big ? "pe-3.5" : size === "small" ? "px-2.5" : size === "large" ? "px-4" : "px-3"} ${copy ? "" : off ? "bg-wash text-dim" : `${FACE[kind][finish]} ${LIT[kind]} ${open && !joined ? (kind === "main" ? "" : "bg-[color-mix(in_oklab,var(--color-ink)_10%,var(--color-shell))]!") : ""}`} forced-colors:border ${motion.swap && !off ? "transition-[scale] duration-200 ease-out group-active:scale-[.98] group-active:duration-75 motion-reduce:transition-none" : ""}`}>
      {copy && <span aria-hidden style={{ borderRadius: corner - look.pad, inset: look.pad }} className="absolute -z-1 bg-[color-mix(in_oklab,var(--color-ink)_6%,transparent)]" />}
      {icon && <span data-slot="lead" className={`grid shrink-0 place-items-center ${big ? (joined ? "size-7" : "size-[18px]") : ""}`} style={big ? undefined : { width: Math.max(px, 18) - (size === "small" ? 2 : 0), height: px }}>{icon}</span>}
      {!bare && children}
      {!bare && <span className={`-me-0.5 grid shrink-0 place-items-center opacity-60 ${wide || joined ? "ms-auto" : ""} ${motion.swap ? "transition-transform duration-260 ease-out motion-reduce:transition-none" : ""} ${open ? "-scale-y-100" : ""}`}><Fold size={px - 2} /></span>}
    </span>
  )
}
export const TOUCH = "relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:-translate-y-1/2"
