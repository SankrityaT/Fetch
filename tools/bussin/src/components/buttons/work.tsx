"use client"

import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react"
import type { IconName, IconSet } from "@/components/icons"

/** What an icon does while its work is going on. The same act goes with every set of icons, yours too. */
type Act = "fly" | "rise" | "land" | "turn" | "drop" | "ring" | "wind" | "write" | "seek" | "tick" | "grow" | "muse" | "fill"
const ACTS: Partial<Record<IconName, Act>> = {
  send: "fly", share: "fly", up: "fly", upload: "rise", download: "land", down: "land", web: "turn", bin: "drop", archive: "drop",
  bell: "ring", history: "wind", again: "wind", edit: "write", note: "tick", shorter: "tick", search: "seek", done: "tick", good: "tick", add: "grow", think: "muse",
}
export const actOf = (name: IconName): Act => ACTS[name] ?? "fill"

/** From one arrow to the next, in parts of the icon. */
const STEP = 0.86
const cut = (top: number, end: number): CSSProperties => ({ clipPath: `inset(${top}% -20% ${end}% -20%)` })

/**
 * An icon at work: the letter is in the air, the file climbs out of its tray, the globe turns, the lid lets things in.
 * No ring. What moves is what is happening. Hot, as everything that happens now.
 */
export function Work({ name, icons, size, moves = true }: { name: IconName; icons: IconSet; size: number; moves?: boolean }) {
  const act = actOf(name), Icon = icons.icons[name], Globe = icons.parts?.globe, one = <Icon size={size} />
  const layer = (part: string, style: CSSProperties | undefined, child: ReactNode) => <span data-w={part} className="absolute inset-0 block" style={style}>{child}</span>
  // Where it comes apart. A set of your own can say where (parts).
  const at = act === "drop" ? (icons.parts?.lid ?? (name === "archive" ? 41 : 35.5)) : (icons.parts?.tray ?? 73)
  return (
    <span aria-hidden data-work={act} data-grid={icons.parts?.grid || undefined} data-still={!moves || undefined} className="relative block text-hot" style={{ width: size, height: size, "--s": `${size}px`, "--step": `${size * STEP}px` } as CSSProperties}>
      {act === "rise" || act === "land" ? <>
        {layer("tray", cut(at, -10), one)}
        {/* As one arrow leaves the next is already coming, so there is always one to see, and it stays in the icon's own room. */}
        <span className="absolute inset-x-[-20%] block overflow-clip" style={{ top: "-6%", bottom: `${100 - at}%` }}><span data-w="arrow" className="absolute block" style={{ left: "calc(var(--s) * .2)", top: "calc(var(--s) * .06)" }}>{[0, act === "rise" ? 1 : -1].map((i) => <span key={i} className="absolute block" style={{ top: `calc(var(--s) * ${i * STEP})`, ...cut(-10, 102.5 - at) }}>{one}</span>)}</span></span>
      </> : act === "turn" ? <>
        {layer("it", undefined, Globe ? <Globe size={size} /> : one)}
      </> : act === "drop" ? <>
        <span className="absolute inset-x-[-45%] block overflow-clip" style={{ top: "-40%", bottom: `${100 - at - 3}%` }}><span data-w="bit" className="absolute block rounded-[1px] bg-current" /></span>
        {layer("can", cut(at, -10), one)}{layer("lid", cut(-10, 102 - at), one)}
      </> : act === "fly" ? <>
        {name === "send" && [0, 1].map((i) => <span key={i} data-w="wind" style={{ "--i": i } as CSSProperties} className="absolute block rounded-full bg-current" />)}
        {layer("it", undefined, one)}
      </> : layer("it", undefined, one)}
    </span>
  )
}

/** How it ends, once: the letter shoots off over the button, the lid claps shut, the globe calls out. Failed, it tips over and falls. */
export function useEnding(line: React.RefObject<HTMLElement | null>, name: IconName | undefined, how: "done" | "failed" | null, on: boolean) {
  const was = useRef(how)
  useLayoutEffect(() => {
    const before = was.current
    was.current = how
    const work = line.current?.querySelector<HTMLElement>("[data-work]")
    if (!work || !name || !how || before === how || !on || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const q = (w: string) => work.querySelector<HTMLElement>(`[data-w=${w}]`), act = actOf(name), all: Animation[] = [], face = work.closest("[data-slot=face]")?.getBoundingClientRect(), r = work.getBoundingClientRect()
    const play = (el: Element | null, frames: Keyframe[], duration: number, easing = "ease-out", delay = 0) => { if (el) all.push(el.animate(frames, { duration, easing, delay, fill: "both" })) }
    const s = r.width, way = getComputedStyle(work).direction === "rtl" ? -1 : 1
    // The work is over, so nothing starts again. Each part goes home from where it is.
    const at = new Map<string, string>()
    work.querySelectorAll<HTMLElement>("[data-w]:not([data-w=line], [data-w=frame])").forEach((el) => {
      const c = getComputedStyle(el), { transform, translate, rotate, opacity } = c, part = el.dataset.w!
      at.set(part, transform); el.style.animation = "none"
      if (part === "bit" || part === "wind") return play(el, [{ opacity }, { opacity: 0 }], 80)
      if (part !== "arrow" && [transform, translate, rotate].some((x) => x !== "none")) play(el, [{ transform, translate, rotate }, { transform: "none", translate: "none", rotate: "none" }], 120)
    })
    if (how === "failed") play(work, [{ transform: "none", opacity: 1 }, { transform: `translateY(-2px) rotate(${-14 * way}deg)`, opacity: 1, offset: 0.3 }, { transform: `translate(${-way * s * 0.35}px,${s * 1.3}px) rotate(${-70 * way}deg)`, opacity: 0 }], 320, "ease-in")
    else if (act === "fly") {
      // It bends over and crosses the button, and the words come out behind it.
      const far = way * (face ? (way > 0 ? face.right - r.left : r.right - face.left) + s : s * 5), high = face ? r.top - face.top + s : s * 2
      play(work, [
        { transform: "translate(0,0) rotate(0deg) scale(1)", easing: "ease-out" },
        { transform: `translate(${-way}px,${s * 0.22}px) rotate(${28 * way}deg) scale(1.06,.9)`, offset: 0.2, easing: "cubic-bezier(.5,0,.8,.5)" },
        { transform: `translate(${far * 0.3}px,${s * 0.12}px) rotate(${84 * way}deg) scale(.9,1.25)`, offset: 0.52, easing: "linear" },
        { transform: `translate(${far * 0.66}px,${-s * 0.1}px) rotate(${72 * way}deg) scale(.86,1.3)`, offset: 0.76, easing: "linear" },
        { transform: `translate(${far}px,${-high}px) rotate(${50 * way}deg) scale(.8,1.3)` },
      ], 520, "linear")
    } else if (act === "rise") { play(q("arrow"), [{ transform: at.get("arrow") }, { transform: `translateY(${-s * STEP * 2}px)` }], 300, "ease-in"); play(work, [{ opacity: 1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], 380) }
    else if (act === "land") { play(q("arrow"), [{ transform: at.get("arrow") }, { transform: `translateY(${s * STEP}px)` }], 130, "ease-in"); play(work, [{ transform: "none", opacity: 1 }, { transform: "translateY(1.5px) scale(1.12,.86)", opacity: 1, offset: 0.35 }, { transform: "none", opacity: 1, offset: 0.7 }, { transform: "none", opacity: 0 }], 380) }
    else if (act === "drop") { play(q("lid"), [{ transform: at.get("lid") }, { transform: "none", offset: 0.4 }, { transform: "translateY(-1px)", offset: 0.6 }, { transform: "none" }], 300); play(work, [{ transform: "none", opacity: 1 }, { transform: "none", opacity: 1, offset: 0.28 }, { transform: "translateY(1px) scale(1.12,.84)", opacity: 1, offset: 0.42 }, { transform: "none", opacity: 1, offset: 0.75 }, { transform: "none", opacity: 0 }], 420) }
    else if (act === "turn" || act === "ring") {
      for (const d of [0, 110]) { const o = document.createElement("span"); o.setAttribute("aria-hidden", ""); o.style.cssText = "position:absolute;inset:0;border-radius:99px;border:1.5px solid currentColor;opacity:0"; work.append(o); const a = o.animate([{ transform: "scale(.9)", opacity: 0.9 }, { transform: "scale(1.6)", opacity: 0 }], { duration: 420, delay: d, easing: "ease-out" }); a.onfinish = a.oncancel = () => o.remove(); all.push(a) }
      play(q("it"), [{ transform: at.get("it"), opacity: 1 }, { transform: "scale(1.16)", opacity: 1, offset: 0.35 }, { transform: "scale(.6)", opacity: 0 }], 420)
    } else play(work, [{ transform: "none", opacity: 1 }, { transform: "scale(1.18)", opacity: 1, offset: 0.4 }, { transform: "scale(.7)", opacity: 0 }], 320)
    return () => all.forEach((a) => a.cancel())
  }, [line, name, how, on])
}
