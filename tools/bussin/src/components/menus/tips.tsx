"use client"

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { Keys } from "./keys"
import { useMenuLook } from "./rows"
import { useSkin } from "./roll"
import type { Look } from "./types"

type Now = { el: Element; words: string; keys?: string; slid: boolean }
const FIRST = 450, WARM = 600

const Words = ({ words, keys, moves }: { words: string; keys?: string; moves?: boolean }) => <span className={`flex items-center gap-2.5 px-2.5 py-1.5 ${moves ? "[animation:tick-up_.18s_var(--ease-out)] motion-reduce:animate-none" : ""}`}><span className="text-pretty">{words}</span>{keys && <Keys keys={keys} />}</span>
/** One tip laid in the page, to look at. */
export function TipStill({ words, keys, ...own }: Look & { words: string; keys?: string; "data-part"?: string }) {
  const look = useMenuLook(own), skin = useRef<HTMLSpanElement>(null), s = useSkin(skin, look.material, look.clear)
  return <div data-part={own["data-part"]} className="relative isolate w-max text-[13px] leading-[18px] font-medium text-ink" style={{ borderRadius: Math.min(10, look.radius - look.pad) }}><span aria-hidden ref={skin} style={s.style} className="absolute inset-0 -z-1 rounded-[inherit] shadow-soft" /><Words words={words} keys={keys} />{s.filter}</div>
}

/**
 * Put it round an app, once. Every `title` in it, or `data-tip`, becomes a tip: with `data-keys` its keys too.
 * There is one tip, and it goes with you from button to button.
 */
export function Tips({ children, className = "", ...own }: Look & { children: ReactNode; className?: string }) {
  const look = useMenuLook(own), root = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), skin = useRef<HTMLSpanElement>(null), [now, setNow] = useState<Now | null>(null), [at, setAt] = useState<CSSProperties>({ visibility: "hidden" })
  const s = useSkin(skin, look.material, look.clear), open = useRef(false), glide = look.motion.glide
  useEffect(() => { open.current = !!now })
  useEffect(() => {
    const el = root.current!
    let timer = 0, left = 0, here: Element | null = null
    const take = (t: EventTarget | null) => {
      const x = (t as Element | null)?.closest?.("[title], [data-tip]")
      if (!x || !el.contains(x)) return null
      // The browser's own would come on top of it. Its words stay for a screen reader.
      const title = x.getAttribute("title")
      if (title) { x.setAttribute("data-tip", title); x.removeAttribute("title"); if (!x.textContent?.trim() && !x.getAttribute("aria-label")) x.setAttribute("aria-label", title) }
      return x.getAttribute("data-tip") ? x : null
    }
    const hide = () => { clearTimeout(timer); here = null; if (open.current) left = Date.now(); setNow(null) }
    const show = (x: Element, wait: number) => {
      clearTimeout(timer); here = x
      const go = () => { if (x.isConnected && x.getAttribute("aria-expanded") !== "true") setNow({ el: x, words: x.getAttribute("data-tip")!, keys: x.closest("[data-keys]")?.getAttribute("data-keys") ?? undefined, slid: open.current }) }
      if (wait) timer = window.setTimeout(go, wait); else go()
    }
    const over = (e: PointerEvent) => { if (e.pointerType !== "mouse" || e.buttons) return; const x = take(e.target); if (x === here) return; // Between two buttons is a gap. The tip waits for the hand to cross it.
      if (!x) { clearTimeout(timer); here = null; timer = window.setTimeout(hide, open.current ? 140 : 0); return }
      show(x, open.current || Date.now() - left < WARM ? 0 : FIRST) }
    const focus = (e: FocusEvent) => { const x = take(e.target); if (x && (e.target as Element).matches(":focus-visible")) show(x, 0) }
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && open.current) { e.stopPropagation(); hide() } }
    const down = () => { const x = here; hide(); left = 0; here = x }
    el.addEventListener("pointerover", over); el.addEventListener("pointerleave", hide); el.addEventListener("focusin", focus); el.addEventListener("focusout", hide); el.addEventListener("pointerdown", down, true); addEventListener("keydown", key, true); addEventListener("scroll", hide, true)
    return () => { clearTimeout(timer); el.removeEventListener("pointerover", over); el.removeEventListener("pointerleave", hide); el.removeEventListener("focusin", focus); el.removeEventListener("focusout", hide); el.removeEventListener("pointerdown", down, true); removeEventListener("keydown", key, true); removeEventListener("scroll", hide, true) }
  }, [])
  useLayoutEffect(() => {
    const el = box.current
    if (!now || !el) return
    if (!el.matches(":popover-open")) el.showPopover?.()
    const f = now.el.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, x = Math.round(Math.max(8, Math.min((f.left + f.right) / 2 - w / 2, innerWidth - 8 - w))), over = f.top - 8 - h >= 8
    setAt({ transform: `translate(${x}px, ${Math.round(over ? f.top - 7 - h : f.bottom + 7)}px)`, transformOrigin: `${Math.round((f.left + f.right) / 2 - x)}px ${over ? "100%" : "0"}` })
  }, [now])
  return (
    <div ref={root} data-tips className={className || "contents"}>
      {children}
      {now && (
        <div ref={box} popover="manual" role="tooltip" data-slot="tip" style={{ ...at, borderRadius: Math.min(10, look.radius - look.pad) }}
          className={`pointer-events-none fixed inset-auto top-0 left-0 isolate z-50 m-0 w-max max-w-[260px] overflow-visible border-0 bg-transparent p-0 text-[13px] leading-[18px] font-medium text-ink ${now.slid && glide ? "transition-transform duration-180 ease-out motion-reduce:transition-none" : ""}`}>
          <span aria-hidden ref={skin} style={s.style} className={`absolute inset-0 -z-1 rounded-[inherit] shadow-soft contrast-more:bg-shell! forced-colors:border ${!now.slid && look.motion.swap ? "animate-grow motion-reduce:animate-none" : ""}`} />
          <Words key={now.words} words={now.words} keys={now.keys} moves={look.motion.swap} />
          {s.filter}
        </div>
      )}
    </div>
  )
}
