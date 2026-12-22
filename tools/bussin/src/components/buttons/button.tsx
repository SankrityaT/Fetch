"use client"

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react"
import type { IconName } from "@/components/icons"
import { useFloat } from "@/components/sidebar/menu"
import { ICON, rem, TEXT, useLook } from "./look"
import type { ButtonProps, Phase } from "./types"
import { actOf, useEnding, Work } from "./work"

export const FACE = {
  main: { compact: "bg-ink text-page shadow-[inset_0_1px_0_rgb(255_255_255/.14),0_1px_2px_rgb(30_20_10/.18)]", soft: "bg-ink text-page shadow-[inset_0_1px_0_rgb(255_255_255/.14),0_1px_2px_rgb(30_20_10/.12),0_6px_12px_-5px_rgb(30_20_10/.35)]", outline: "bg-ink text-page" },
// Its edge is drawn inside, so it starts where every other shape starts.
  quiet: { compact: "bg-shell shadow-[inset_0_0_0_1px_var(--color-edge),0_1px_1.5px_rgb(30_20_10/.07)]", soft: "bg-shell shadow-[inset_0_0_0_1px_var(--color-edge),0_1px_2px_rgb(30_20_10/.05),0_5px_10px_-5px_rgb(30_20_10/.14)]", outline: "shadow-outline" },
  plain: { compact: "", soft: "", outline: "" },
}
export const LIT = { main: "group-hover:bg-[color-mix(in_oklab,var(--color-ink)_84%,var(--color-page))]", quiet: "group-hover:bg-[color-mix(in_oklab,var(--color-ink)_7%,var(--color-shell))]", plain: "group-hover:bg-wash" }
/** A press this soon after the words changed was meant for what stood there before. */
const TOO_SOON = 350

/** Follows what it was asked to do, from the press to how it went, and back to rest once you have moved on. */
export function useStory({ onPress, onUndo, stops, says, onPhase }: Pick<ButtonProps, "onPress" | "onUndo" | "stops" | "says" | "onPhase">) {
  const [phase, setPhase] = useState<Phase>("rest"), [far, setFar] = useState<number | null>(null), [left, setLeft] = useState(4500)
  const now = useRef<Phase>("rest"), calm = useRef(0), run = useRef(0), over = useRef(false), due = useRef(false), slow = useRef(false), stop = useRef<AbortController>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), last = useRef({ onPress, onUndo, onPhase, stops })
  useEffect(() => { last.current = { onPress, onUndo, onPhase, stops } })
  // Taken away while it works, the work goes on, unless it is one that can be stopped.
  useEffect(() => () => { clearTimeout(timer.current); if (last.current.stops) stop.current?.abort(); run.current++ }, [])
  const go = useCallback((p: Phase, stays?: number, quick = false) => {
    clearTimeout(timer.current)
    if (!quick) calm.current = performance.now() + TOO_SOON
    due.current = false
    if (now.current !== p) { now.current = p; last.current.onPhase?.(p) }
    setPhase(p)
    if (!stays) return
    // Without a mouse, reaching it takes longer.
    const ms = slow.current ? stays * 2 : stays
    if (p === "undo") setLeft(ms)
    // Its first words come back only when nobody is about to press what stands there now.
    timer.current = setTimeout(() => { if (p === "done" && last.current.onUndo) go("undo", 4500); else if (over.current) due.current = true; else go("rest") }, ms)
  }, [])
  const begin = useCallback(async () => {
    const id = ++run.current, c = new AbortController(), since = performance.now()
    stop.current = c
    setFar(null)
    try {
      const r = last.current.onPress?.({ signal: c.signal, progress: (n) => { if (run.current === id) setFar(Math.max(0, Math.min(1, n))) } })
      if (r instanceof Promise) {
        go("busy")
        const kept = await r
        // A flash of “Sending” reads as a fault.
        const rest = 450 - (performance.now() - since)
        if (rest > 0) await new Promise((ok) => setTimeout(ok, rest))
        if (run.current !== id) return
        if (kept === false) throw 0
      } else if (r === false) throw 0
      // One that is done at once and says nothing about it, such as Bold, can be pressed as fast as you like.
      if (says?.done || last.current.onUndo) go("done", last.current.onUndo ? 1000 : 1500)
      else go("rest", undefined, !(r instanceof Promise))
    } catch { if (run.current === id) go(says?.failed || says?.busy ? "failed" : "rest") }
  }, [go, says?.done, says?.failed, says?.busy])
  /** `sure`: it was held, so there is nothing to doubt. `keys`: without a mouse or a finger. */
  const press = useCallback((sure = false, keys = false) => {
    if (!sure && performance.now() < calm.current) return
    slow.current = keys
    if (now.current === "busy") { if (stops) { run.current++; stop.current?.abort(); go("rest") } return }
    // It still says Sent. A press brings its first words back, and the next one does it again.
    if (now.current === "done") { if (due.current) go("rest"); return }
    if (now.current === "undo") { last.current.onUndo?.(); go("rest"); return }
    void begin()
  }, [begin, go, stops])
  const point = useCallback((on: boolean) => { over.current = on; if (!on && due.current) go("rest") }, [go])
  /** The hand is no longer still, so what was kept for it can go. */
  const stir = useCallback(() => { if (due.current) go("rest") }, [go])
  return { phase, far, left, go, press, point, stir, now }
}

/** One thing to do. It says that it is at it, how it went, and takes it back, all in one place and without changing its width. */
export function Button(props: ButtonProps) {
  const { children: name, icon, bare, says = {}, onUndo, stops, hold, on, off, end, room = [], className = "", id, type = "button" } = props
  const { finish, size, kind, icons, motion, group, height, corner } = useLook(props), set = icons.icons
  const s = useStory(props), { phase } = s, ms = hold === true ? 900 : hold || 0, held = useRef<{ t: ReturnType<typeof setTimeout>; at: number }>(null), took = useRef(false), root = useRef<HTMLButtonElement>(null), [why, setWhy] = useState(false), told = useId()

  // Held: it fills while you hold, and drains if you let go. One that failed has to be held again.
  const waits = phase === "rest" || phase === "hint" || phase === "failed"
  const take = (keys = false) => { if (!ms || off || !waits || held.current) return; took.current = false; held.current = { at: performance.now(), t: setTimeout(() => { held.current = null; took.current = true; s.press(true, keys) }, ms) }; s.go("holding") }
  const letGo = () => { const h = held.current; if (!h) return; clearTimeout(h.t); held.current = null; s.go("hint", 1800) }
  const drop = useRef(letGo)
  useEffect(() => { drop.current = letGo })
  useEffect(() => {
    // Another window, or the button taken away half way: nobody is holding any more.
    const out = () => drop.current(), hidden = () => { if (document.hidden) drop.current() }
    addEventListener("blur", out)
    document.addEventListener("visibilitychange", hidden)
    return () => { removeEventListener("blur", out); document.removeEventListener("visibilitychange", hidden); if (held.current) clearTimeout(held.current.t); held.current = null }
  }, [])
  const onClick = () => {
    if (off) return setWhy(true)
    if (ms) {
      if (took.current) { took.current = false; return }
      // A screen reader can't hold: its first press asks, the second does it.
      if (byVoice.current && (phase === "rest" || phase === "failed")) return s.go("hint", 6000)
      if (phase === "holding" || (waits && !byVoice.current)) return
    }
    s.press(false, byVoice.current)
  }
  const byVoice = useRef(false), key = (e: KeyboardEvent) => e.key === "Enter" || e.key === " "
  const onKeyDown = (e: KeyboardEvent) => {
    if (why && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return setWhy(false) }
    if (ms && !off && key(e) && (waits || phase === "holding")) { e.preventDefault(); if (!e.repeat) take(true) }
  }
  const onKeyUp = (e: KeyboardEvent) => { if (!ms || off || !key(e)) return; if (held.current || took.current) e.preventDefault(); letGo(); took.current = false }
  const mouse = (over: boolean) => (e: PointerEvent) => { if (e.pointerType === "mouse") s.point(over); if (!over) { letGo(); setWhy(false) } }

  const lines: [Phase, string, IconName | undefined][] = [
    ["rest", name, icon],
    ...(ms ? [["holding", says.hint ?? "Keep holding", icon], ["hint", says.hint ?? "Keep holding", icon]] as [Phase, string, IconName | undefined][] : []),
    ...(says.busy ? [["busy", says.busy, icon]] as [Phase, string, IconName | undefined][] : []),
    ...(says.done || onUndo ? [["done", says.done ?? "Done", "done"]] as [Phase, string, IconName][] : []),
    ...(onUndo ? [["undo", "Undo", "undo"]] as [Phase, string, IconName][] : []),
    ...(says.failed || says.busy ? [["failed", says.failed ?? "Try again", "again"]] as [Phase, string, IconName][] : []),
  ]
  const has = lines.some(([p]) => p === phase), shown: Phase = has ? phase : "rest", spins = phase === "busy" && !has, order = lines.map(([p]) => p)
  const words = lines.find(([p]) => p === shown)![1], px = ICON[size]
  // While it works its own icon does it. When it is done or fails, that one ends what it was doing before the next takes its place.
  const [turn, setTurn] = useState<[Phase, Phase]>(["rest", "rest"]), busyLine = useRef<HTMLSpanElement>(null)
  if (turn[0] !== phase) setTurn([phase, turn[0]])
  const ends = motion.heat && motion.swap && !!icon && turn[0] === phase && turn[1] === "busy" && (phase === "done" || phase === "failed") && has ? phase : null, flies = ends === "done" && actOf(icon!) === "fly" && !bare
  useEnding(busyLine, icon, ends, !!ends)
  return (
    <>
      <button ref={root} id={id} data-part={props["data-part"]} type={type} data-button={kind} data-phase={phase} aria-label={bare || shown !== "rest" ? `${words}${phase === "undo" ? ` ${name}` : phase === "busy" && stops ? ", stop" : ""}` : undefined} title={bare && !off ? words : undefined}
        aria-pressed={on} aria-disabled={off ? true : undefined} aria-busy={phase === "busy" || undefined} aria-describedby={off ? told : undefined} aria-haspopup={props["aria-haspopup"]} aria-expanded={props["aria-expanded"]}
        onPointerDown={(e) => { byVoice.current = false; if (e.button === 0) take() }} onPointerUp={letGo} onPointerCancel={letGo} onPointerMove={(e) => { if (e.pointerType === "mouse" && (e.movementX || e.movementY)) s.stir() }} onPointerEnter={mouse(true)} onPointerLeave={mouse(false)} onContextMenu={ms ? (e) => e.preventDefault() : undefined}
        onKeyDown={onKeyDown} onKeyUp={onKeyUp} onBlur={() => { letGo(); setWhy(false) }} onClick={(e) => { byVoice.current = e.detail === 0; onClick() }}
        style={{ height: rem(height), borderRadius: corner }}
        className={`group relative inline-flex max-w-full shrink-0 font-medium whitespace-nowrap select-none [-webkit-touch-callout:none] pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:-translate-y-1/2 ${TEXT[size]} ${off ? "cursor-default" : ""} ${ms ? "touch-manipulation" : ""} ${className}`}>
        <span data-slot="face" style={{ borderRadius: corner }}
          className={`relative grid h-full w-full items-center overflow-clip forced-colors:border ${bare ? "" : size === "small" ? "px-2.5" : size === "large" ? "px-4" : "px-3"} ${off ? `${kind === "plain" ? "" : "bg-wash"} text-dim ${group ? "opacity-60" : ""}` : `${FACE[kind][finish]} ${group && motion.glide ? "" : LIT[kind]} ${on ? "bg-[color-mix(in_oklab,var(--color-ink)_17%,transparent)]! forced-colors:border-2!" : ""} ${kind === "plain" && !on ? "text-soft group-hover:text-ink" : ""}`} ${motion.press && !off ? "transition-[scale] duration-200 ease-out group-active:scale-[.97] group-active:duration-75 motion-reduce:transition-none" : ""}`}>
          {/* Hot, because it is happening while you hold. */}
          {!!ms && <span aria-hidden data-slot="fill" style={{ transitionDuration: phase === "holding" ? `${ms}ms` : "260ms" }} className={`absolute inset-0 origin-left rtl:origin-right bg-hot/30 ease-linear ${phase === "holding" ? "scale-x-100 transition-transform" : `scale-x-0 ${phase === "hint" ? "transition-transform" : ""}`}`} />}
          {phase === "busy" && s.far !== null && <span aria-hidden data-slot="far" style={{ transform: `scaleX(${s.far})` }} className="absolute inset-0 origin-left rtl:origin-right bg-current/12 transition-transform duration-200 ease-out" />}
          {phase === "undo" && <span aria-hidden style={{ animationDuration: `${s.left}ms` }} className={`absolute inset-x-0 bottom-0 h-0.5 origin-left rtl:origin-right bg-current/45 ${motion.heat ? "[animation:leave_linear_forwards] motion-reduce:hidden" : "hidden"}`} />}
          {room.map((w, i) => <span key={i} aria-hidden data-slot="room" className="invisible col-start-1 row-start-1 flex h-0 items-center gap-2 overflow-hidden">{w.icon && <span className="shrink-0" style={{ width: px }} />}{w.name}</span>)}
          {lines.map(([p, text, mark], i) => {
            const Icon = mark ? set[mark] : null, is = p === shown, works = is && phase === "busy", over = p === "busy" && !!ends
            // Holding and its hint say the same, so the words stand still between them.
            if (p === "hint") return null
            const seen = is || (p === "holding" && shown === "hint"), gone = order.indexOf(shown) > i
            return (
              <span key={p} ref={p === "busy" ? busyLine : undefined} data-slot="say" data-say={p} data-now={seen || undefined} aria-hidden={!seen} style={bare ? { width: rem(height) } : undefined}
                className={`col-start-1 row-start-1 flex min-w-0 items-center gap-2 ${kind === "plain" && !bare ? "justify-start" : "justify-center"} ${seen || over ? "" : "invisible opacity-0"} ${over ? "" : motion.swap ? `transition-[opacity,translate,visibility] duration-260 ease-out motion-reduce:transition-none ${seen ? "" : gone ? "-translate-y-2.5" : "translate-y-2.5"}` : ""}`}>
                {mark && <span data-slot="icon" className={`relative grid shrink-0 place-items-center ${mark === "next" || mark === "back" ? "rtl:-scale-x-100" : ""} ${p === ends ? "[animation:w-pop_.3s_var(--ease-spring)_both] motion-reduce:animate-none" : ""}`} style={{ width: px, height: px, animationDelay: p === ends ? (flies ? "160ms" : "300ms") : undefined }}>
                  {works || over ? <Work name={mark} icons={icons} size={px} moves={motion.heat} /> : Icon && <Icon size={px} />}
                </span>}
                {!bare && <span style={works && !mark ? { "--said": kind === "main" ? "var(--color-page)" : "var(--color-ink)" } as CSSProperties : undefined}
                  className={`truncate ${works && !mark ? (motion.heat ? "words-lit" : "text-hot-ink") : ""} ${over ? `opacity-0 ${flies ? "transition-opacity" : "-translate-y-2 transition-[opacity,translate]"} duration-100` : ""} ${p === ends ? (flies ? "[animation:w-show_.26s_.24s_ease-in_both] rtl:[animation-name:w-show-back] motion-reduce:animate-none" : "[animation:w-words_.2s_.09s_var(--ease-out)_both] motion-reduce:animate-none") : ""}`}>{text}</span>}
                {stops && !bare && (p === "busy" || spins && p === "rest") && <span aria-hidden data-slot="stop" className={`size-2 shrink-0 rounded-[2px] bg-current ${over ? "opacity-0" : "opacity-70 group-hover:opacity-100"}`} />}
                {!bare && p === "rest" && end !== undefined && <span className="-mr-0.5 opacity-60 tabular-nums">{end}</span>}
              </span>
            )
          })}
        </span>
      </button>
      <span role="status" className="sr-only">{phase === "rest" || phase === "holding" || phase === "undo" ? "" : phase === "hint" ? `${words}. Press again to do it.` : phase === "done" && onUndo ? `${words}. You can undo it now.` : has ? words : ""}</span>
      {off && <span id={told} hidden>{off}</span>}
      {off && why && root.current && <Why anchor={root.current} says={off} radius={corner} grows={motion.swap} />}
    </>
  )
}

/** Why it can't be pressed, against the button that was. */
function Why({ anchor, says, radius, grows }: { anchor: Element; says: string; radius: number; grows: boolean }) {
  const { box, style } = useFloat(anchor, "under")
  return <div ref={box} popover="manual" role="status" data-slot="peek" style={{ ...style, borderRadius: Math.min(12, radius) }} className={`pointer-events-none fixed inset-auto z-50 m-0 max-w-[260px] border-0 bg-shell px-3 py-2 text-sm leading-[18px] text-ink shadow-soft ${grows ? "animate-grow motion-reduce:animate-none" : ""}`}>{says}</div>
}
