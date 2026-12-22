"use client"

import { useLayoutEffect, useRef, type ReactNode } from "react"
import taste from "./composer.taste.json"

/**
 * Follows the height of what is inside it, smoothly. Past `most` it scrolls instead.
 * What is inside is laid out at once and only revealed over time, so typing is never held back.
 */
export function Grow({ children, most = Infinity, smooth, keep = "end" }: { children: ReactNode; most?: number; smooth: boolean; /** Which end stays in sight on reaching `most`. */ keep?: "start" | "end" }) {
  const box = useRef<HTMLDivElement>(null), inside = useRef<HTMLDivElement>(null)
  const full = useRef(false)

  const edges = () => {
    const el = box.current!
    if (!full.current) {
      if (el.hasAttribute("data-above")) el.removeAttribute("data-above")
      if (el.hasAttribute("data-below")) el.removeAttribute("data-below")
      return
    }
    el.toggleAttribute("data-above", el.scrollTop > 2)
    el.toggleAttribute("data-below", inside.current!.offsetHeight - el.clientHeight - el.scrollTop > 2)
  }
  useLayoutEffect(() => {
    const el = box.current!, fit = () => {
      const tall = inside.current!.offsetHeight, limit = Math.min(most, Math.round(innerHeight * 0.4)), was = full.current
      full.current = most !== Infinity && tall > limit
      el.style.height = `${full.current ? limit : tall}px`
      // Clip when not scrolling: setting only overflow-y: hidden computes overflow-x: auto, which promotes a composited scroll layer.
      if (full.current) {
        el.style.overflowX = "hidden"
        el.style.overflowY = "auto"
      } else {
        if (was) el.scrollTop = 0
        el.style.overflow = "clip"
      }
      // While you type, the last line is where the hand is, so arriving at the limit keeps it in sight.
      if (full.current && !was) el.scrollTop = keep === "end" ? tall : 0
      edges()
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(inside.current!)
    addEventListener("resize", fit)
    return () => { ro.disconnect(); removeEventListener("resize", fit) }
  }, [most, keep])

  return (
    <div ref={box} onScroll={edges} style={{ transition: smooth ? `height ${taste.motion.settle.ms}ms var(--ease-out)` : undefined }}
      className="hold-scroll [scrollbar-width:none] data-above:mask-[linear-gradient(transparent,#000_28px)] data-below:mask-[linear-gradient(to_top,transparent,#000_28px)] data-above:data-below:mask-[linear-gradient(transparent,#000_28px,#000_calc(100%-28px),transparent)]">
      <div ref={inside} className="flow-root">{children}</div>
    </div>
  )
}
