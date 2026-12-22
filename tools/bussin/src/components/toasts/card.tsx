"use client"

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { Button } from "@/components/buttons/button"
import { useGlass } from "@/components/buttons/glass"
import { Work } from "@/components/buttons/work"
import { iconSets, type IconSet } from "@/components/icons"
import { pull } from "./fold"
import { timeOf } from "./pile"
import taste from "./toasts.taste.json"
import type { Finish, Item, Leaving, Look, Material, Motion, Thing } from "./types"

const ALL: Motion = { arrive: true, home: true, fan: true, swap: true, heat: true }
const FACE: Record<Finish, string> = { compact: "bg-shell shadow-[0_0_0_1px_var(--color-edge),0_1px_2px_rgb(30_20_10/.06),0_10px_28px_-10px_rgb(30_20_10/.3)]", soft: "bg-shell shadow-soft", outline: "bg-page shadow-[inset_0_0_0_1px_var(--color-line),0_10px_24px_-14px_rgb(30_20_10/.28)]" }
/** A bright line round glass, brightest where light from the top left comes in and where it leaves. */
export const RIM = "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:p-px after:bg-[linear-gradient(135deg,var(--rim),color-mix(in_oklab,var(--rim)_30%,transparent)_35%_65%,color-mix(in_oklab,var(--rim)_80%,transparent))] after:[mask:linear-gradient(#000_0_0)_content-box_exclude,linear-gradient(#000_0_0)] [--rim:light-dark(rgb(255_255_255/.95),rgb(255_255_255/.38))]"
/** Glass is clearer at its rim, where it bends, and calmer behind the words. */
const CALM = "before:pointer-events-none before:absolute before:inset-[9px] before:-z-10 before:rounded-[inherit] before:bg-[var(--calm)] before:blur-[7px] contrast-more:before:hidden [@media(prefers-reduced-transparency:reduce)]:before:hidden"
export const PIC = 48

export type Full = { finish: Finish; icons: IconSet; motion: Motion; material: Material; clear: number; radius: number; gap: number; see: boolean }
export function useToastLook({ finish = "compact", icons = "dots", motion, material = "solid", clear = 0.25 }: Look): Full {
  return { finish, icons: typeof icons === "string" ? iconSets[icons] : icons, motion: { ...ALL, ...motion }, material, clear: Math.max(0, Math.min(1, clear)), ...taste.finishes[finish], see: material !== "solid" }
}
/** What a surface looks like in each material. The card and its tab wear the same. */
export function useSurface(ref: React.RefObject<HTMLElement | null>, v: Full) {
  const glass = v.material === "glass", bent = useGlass(ref, glass, { rim: 18, by: 14, blur: 3, split: 0.15 }, `${v.finish}`)
  const tint = (n: number) => `color-mix(in oklab, var(--color-shell) ${Math.round(n * 100)}%, transparent)`, rim = (1 - v.clear) * 0.55
  const style: CSSProperties = !v.see ? {} : { ...(glass ? bent.style : { backdropFilter: "blur(16px) saturate(1.6)", WebkitBackdropFilter: "blur(16px) saturate(1.6)" }), background: tint(glass ? rim : 1 - v.clear), ...(glass && { "--calm": tint(1 - v.clear / (1 - rim)) }) } as CSSProperties
  const className = v.see ? `${RIM} ${glass ? `${CALM} shadow-[0_10px_30px_-10px_rgb(20_15_10/.4),0_1px_3px_rgb(20_15_10/.16)]` : "shadow-[0_0_0_.5px_var(--color-edge),0_10px_28px_-12px_rgb(20_15_10/.34)]"} contrast-more:bg-shell! contrast-more:backdrop-filter-none! [@media(prefers-reduced-transparency:reduce)]:bg-shell! [@media(prefers-reduced-transparency:reduce)]:backdrop-filter-none!` : FACE[v.finish]
  return { style, className: `${className} forced-colors:border`, filter: bent.filter }
}

type Ctx = { item: Item; v: Full; close: (how: Leaving) => void; runs: boolean; left: number; posed?: boolean }
const Now = createContext<Ctx | null>(null)
export const useToast = () => {
  const c = useContext(Now)
  if (!c) throw new Error("This part goes inside a ToastCard")
  return c
}
const say = (s: Item["title"] | Item["says"], n: number) => (typeof s === "function" ? s(n) : s)
export const titleOf = (t: Item) => say(t.title, t.count) ?? "", saysOf = (t: Item) => say(t.says, t.count)
export const thingsOf = (t: Item): Thing[] => (t.about ? [t.about].flat() : [])

/** One of the things, drawn at 48px and shown at any size. */
export function Picture({ thing, size, icons, radius }: { thing: Thing; size: number; icons: IconSet; radius: number }) {
  const Icon = icons.icons[thing.icon ?? "bell"]
  return (
    <span className="relative block shrink-0 overflow-hidden" style={{ width: size, height: size, borderRadius: radius }}>
      <span aria-hidden inert className="pointer-events-none absolute top-0 left-0 grid origin-top-left place-items-center overflow-hidden bg-[light-dark(color-mix(in_oklab,var(--color-ink)_7%,var(--color-shell)),color-mix(in_oklab,var(--color-ink)_20%,var(--color-shell)))] text-ink [&>img]:size-full [&>img]:object-cover [&>[data-face]]:rounded-none" style={{ width: PIC, height: PIC, scale: size / PIC }}>{thing.picture ?? <Icon size={size < 24 ? 30 : 21} />}</span>
    </span>
  )
}

/** The thing itself. While it is on its way it is uncovered as far as it has come. */
const moved = (t: Item, first: string) => `${t.state}${t.count}` !== first
export function ToastPicture() {
  const { item, v } = useToast(), [first] = useState(`${item.state}${item.count}`), things = thingsOf(item), corner = v.radius - v.gap, n = Math.min(3, things.length), { state, far, count } = item, set = v.icons.icons
  const mark = state === "done" ? "done" : state === "failed" ? "trouble" : null, Mark = mark && set[mark], moves = v.motion.swap && moved(item, first), small = n === 3 ? 25 : 31, spots = n === 3 ? [[11.5, 0], [0, 23], [23, 23]] : [[0, 0], [17, 17]]
  return (
    <span data-part="picture" data-slot="well" className="relative block shrink-0" style={{ width: PIC, height: PIC, borderRadius: corner }}>
      {n < 2 ? <span data-thing="0" className="block motion-reduce:animate-none!" style={{ borderRadius: corner, transformOrigin: "50% 100%", animation: !moves ? undefined : state === "done" ? "toast-land .42s var(--ease-out)" : state === "failed" ? "toast-sag .46s ease-out" : count > 1 ? `toast-hop${count % 2 ? "" : "-too"} .4s ease-out` : undefined }}><Picture thing={things[0] ?? {}} size={PIC} icons={v.icons} radius={corner} /></span>
        : things.slice(0, 3).map((t, i) => { const [left, top] = spots[i]; return <span key={i} data-thing={i} className="absolute shadow-[0_0_0_1.5px_var(--color-shell),0_1px_4px_rgb(20_15_10/.22)]" style={{ left, top, width: small, height: small, borderRadius: corner * 0.6 }}><Picture thing={t} size={small} icons={v.icons} radius={corner * 0.6} /></span> })}
      {(state === "work" || state === "failed") && far !== undefined && (
        <span aria-hidden data-slot="veil" className="absolute inset-0 overflow-hidden" style={{ borderRadius: corner }}>
          <span className="absolute inset-0 origin-top bg-shell/75 transition-transform duration-300 ease-out" style={{ transform: `scaleY(${1 - far})` }} />
          {/* Hot: this is where it is at, now. */}
          {state === "work" && <span className="absolute inset-x-0 top-0 h-full transition-transform duration-300 ease-out" style={{ transform: `translateY(${(1 - far) * 100}%)` }}><span className={`absolute inset-x-0 -top-px h-0.5 bg-hot ${far > 0.99 ? "opacity-0" : ""}`} /></span>}
        </span>
      )}
      {(state === "work" && far === undefined || Mark || count > 1 || things.length > 3) && (
        <span key={state} data-slot="badge" className={`absolute grid ${count < 2 && things.length > 3 && !Mark && state !== "work" ? "-end-1.5 -top-0.5" : "-end-1 -bottom-1"} h-[18px] min-w-[18px] place-items-center rounded-full text-[11px] leading-none font-semibold tabular-nums shadow-[0_0_0_2px_var(--color-shell)] ${state === "work" || state === "failed" ? "bg-shell text-ink" : "bg-ink text-shell"} ${v.motion.swap && Mark ? "[animation:pop_.34s_var(--ease-out)]" : ""}`}>
          {state === "work" ? <Work name="think" icons={v.icons} size={12} moves={v.motion.heat} /> : Mark ? <Mark size={state === "failed" ? 14 : 11} /> : <span key={count} className={`px-1 ${v.motion.swap && count > 1 ? "[animation:tick-up_.3s_var(--ease-out)]" : ""}`}>{count > 1 ? (count > 99 ? "99+" : count) : `+${things.length - 3}`}</span>}
        </span>
      )}
    </span>
  )
}
/** What happened, and a little more. */
export function ToastWords() {
  const { item, v } = useToast(), title = titleOf(item), says = saysOf(item), [first] = useState(`${item.state}${item.count}`), moved = v.motion.swap && first !== `${item.state}${item.count}`
  return (
    <span data-part="words" data-slot="words" className="flex min-h-12 min-w-0 flex-[1_1_max-content] flex-col justify-center py-1 text-ink [&:has(+[data-slot=end])]:-mb-1">
      <span key={`${item.state}${item.count}`} className={`block ${moved ? "animate-swap" : ""}`}>
        <span data-slot="title" title={title.length > 44 ? title : undefined} className="line-clamp-2 group-data-tight/toast:line-clamp-1 text-[.875rem] leading-[1.125rem] font-semibold wrap-anywhere">{title}</span>
        {says && <span data-slot="says" title={says.length > 60 ? says : undefined} className={`mt-0.5 line-clamp-2 group-data-tight/toast:line-clamp-1 text-pretty text-[.8125rem] leading-[1.0625rem] wrap-anywhere tabular-nums ${v.see ? "text-[color-mix(in_oklab,var(--color-ink)_86%,var(--color-shell))]" : "text-soft"}`}>{says}</span>}
      </span>
    </span>
  )
}

/** How long it can still be taken back. It stops while you point at it. Held still, it counts in seconds. */
function TimeLeft() {
  const { item, runs, left, v, posed } = useToast(), all = timeOf(item), [secs, setSecs] = useState(Math.ceil(left / 1000)), still = useRef(left)
  useEffect(() => {
    if (!runs) return
    const from = performance.now(), had = still.current, id = setInterval(() => { still.current = Math.max(0, had - (performance.now() - from)); setSecs(Math.ceil(still.current / 1000)) }, 200)
    return () => clearInterval(id)
  }, [runs])
  return <>
    <svg aria-hidden data-slot="left" viewBox="0 0 16 16" className={`size-3.5 fill-none stroke-current ${v.motion.heat ? "motion-reduce:hidden" : "hidden"}`}>
      <circle cx="8" cy="8" r="6" strokeWidth="2.200" className="opacity-25" />
      <circle cx="8" cy="8" r="6" strokeWidth="2.200" pathLength="100" strokeDasharray="100 100" strokeLinecap="butt" className="origin-center -rotate-90" style={posed ? { strokeDashoffset: 35 } : { animation: `toast-left ${all}ms linear both`, animationDelay: `${left - all}ms`, animationPlayState: runs ? "running" : "paused" }} />
    </svg>
    <span className={`min-w-[1ch] tabular-nums ${v.motion.heat ? "hidden motion-reduce:inline" : ""}`}>{secs}</span>
  </>
}

/** The one thing to do with it now: take it back, stop it, try again, or go there. */
export function ToastEnd() {
  const { item, v, close } = useToast(), look = { finish: v.finish, icons: v.icons, motion: { press: v.motion.swap, swap: v.motion.swap }, size: "small" as const }, [over, setOver] = useState(false)
  const kind = item.answers?.length ? null : item.state === "failed" && item.again ? "again" : item.state === "work" && item.stop ? "stop" : item.undo ? "undo" : item.go ? "go" : null
  const [shown, setShown] = useState(kind), now = over && shown ? shown : kind, stale = now !== kind
  // What you point at stays what it is. The next thing to do waits until you have gone.
  if (!over && shown !== kind) setShown(kind)
  if (!now) return null
  const press = (does?: () => void) => () => { if (!stale) does?.() }
  return (
    <span data-slot="end" className="relative z-1 mt-[9px] mb-[3px] flex shrink-0" onPointerEnter={(e) => e.pointerType === "mouse" && setOver(true)} onPointerLeave={() => setOver(false)}>
      {now === "undo" ? <Button {...look} data-part="end" icon="undo" end={<span className="flex items-center"><TimeLeft key={item.at} /></span>} onPress={press(() => close({ by: "undo" }))}>Undo</Button>
        : now === "stop" ? <Button {...look} data-part="end" icon="stopped" onPress={press(item.stop)}>Stop</Button>
        : now === "again" ? <Button {...look} data-part="end" icon="again" onPress={press(item.again)}>Try again</Button>
        : <Button {...look} data-part="end" icon={item.go?.icon ?? "next"} onPress={press(() => close({ by: "go" }))}>{item.go?.name ?? "Open"}</Button>}
    </span>
  )
}

export function ToastAnswers() {
  const { item, v, close } = useToast()
  if (!item.answers?.length) return null
  return (
    <span data-slot="row-low" className="relative z-1 mt-1 flex ps-[60px] pb-1.5 max-[340px]:ps-0.5"><span data-part="answers" data-slot="answers" className="flex flex-wrap gap-1">
      {item.answers.slice(0, 2).map((a) => <Button key={a.name} finish={v.finish} icons={v.icons} size="small" kind={a.main ? "main" : "quiet"} icon={a.icon} onPress={() => { if (a.go?.() !== false) close({ by: "answer" }) }}>{a.name}</Button>)}
    </span></span>
  )
}

export function ToastClose() {
  const { item, v, close } = useToast()
  // A question is put away by answering it.
  if (item.answers?.length) return null
  return <span data-slot="close" className={`relative z-1 -ms-1 flex h-12 shrink-0 items-center ${v.see ? "[&_[data-slot=face]]:text-ink" : ""}`}><Button finish={v.finish} icons={v.icons} size="small" kind="plain" bare icon="close" onPress={() => close({ by: "hand" })}>Close</Button></span>
}

const FAST = 0.45
export type CardProps = Look & {
  item: Item
  close: (how: Leaving) => void
  runs?: boolean
  /** A hand is near, so it keeps its height. */
  still?: boolean
  /** The time it has left, in ms. */
  left?: number
  /** Which ways it can be thrown: -1 to the left, 1 to the right, 0 both. */
  way?: -1 | 0 | 1
  posed?: boolean
  part?: string
  /** Leave it out for the usual ones, or put its parts where you want them. */
  children?: ReactNode
}
/** One toast. It works by itself too, in a list of news for example. */
export function ToastCard({ item, close, runs = false, still = false, left, way = 0, posed, part, children, ...look }: CardProps) {
  const v = useToastLook(look), box = useRef<HTMLElement>(null), face = useSurface(box, v), drag = useRef<{ x: number; y: number; on: boolean; at: [number, number][] }>(null), back = useRef({ at: 0, speed: 0, id: 0 }), threw = useRef(false), asks = !!item.answers?.length
  const swipe = (x: number) => { back.current.at = x; box.current!.style.translate = x ? `${x.toFixed(2)}px 0` : "" }
  /** Let go too soon, it swings back with the speed your hand had. It can be caught again on the way. */
  const swing = (speed: number) => {
    const s = back.current
    s.speed = speed * 1000
    if (!v.motion.arrive || matchMedia("(prefers-reduced-motion: reduce)").matches) return swipe(0)
    let last = performance.now()
    const step = (now: number) => { const n = Math.max(1, Math.round(Math.min(50, now - last) / 4)), dt = Math.min(50, now - last) / n / 1000; last = now; for (let i = 0; i < n; i++) pull(s, 0, 21, 0.62, dt); if (Math.abs(s.at) < 0.3 && Math.abs(s.speed) < 8) { s.id = 0; return swipe(0) } swipe(s.at); s.id = requestAnimationFrame(step) }
    cancelAnimationFrame(s.id); s.id = requestAnimationFrame(step)
  }
  useEffect(() => { const s = back.current; return () => cancelAnimationFrame(s.id) }, [])
  const down = (e: PointerEvent) => { if (e.button !== 0 || posed) return; threw.current = false; const s = back.current, caught = s.id !== 0; cancelAnimationFrame(s.id); s.id = 0; drag.current = { x: e.clientX - (caught ? s.at : 0), y: e.clientY, on: false, at: [[e.timeStamp, e.clientX]] } }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    if (!e.buttons) return up(e)
    const by = e.clientX - d.x
    if (!d.on) { if (Math.abs(by) < 6 || Math.abs(by) < Math.abs(e.clientY - d.y)) return; d.on = true; box.current!.setPointerCapture(e.pointerId); box.current!.dataset.held = "" }
    d.at.push([e.timeStamp, e.clientX]); while (d.at.length > 2 && e.timeStamp - d.at[0][0] > 90) d.at.shift()
    // The way that leads nowhere gives a little and holds.
    swipe(asks || (way && Math.sign(by) !== way) ? Math.sign(by) * Math.min(18, Math.abs(by) ** 0.6) : by)
  }
  const up = (e: PointerEvent) => {
    const d = drag.current, el = box.current!
    drag.current = null
    if (!d) return
    if (!d.on) { if (back.current.at) swing(0); return }
    threw.current = true
    setTimeout(() => (threw.current = false))
    delete el.dataset.held
    const by = e.clientX - d.x, [t, x] = d.at[0], speed = e.type === "pointercancel" ? 0 : (e.clientX - x) / Math.max(1, e.timeStamp - t), to = Math.sign(Math.abs(speed) > 0.15 ? speed : by)
    // Thrown back towards where it was, it stays.
    if (!asks && e.type !== "pointercancel" && (!way || to === way) && to === Math.sign(by) && (Math.abs(speed) > FAST || Math.abs(by) > el.offsetWidth * 0.42)) return close({ by: "swipe", x: by, speed: to * Math.max(FAST, Math.abs(speed)) })
    swing(asks || (way && Math.sign(by) !== way) ? 0 : speed)
  }
  // Under your hand it stays as tall as it was, whatever it has to say by now, so nothing beside it moves. Only a question may ask for more room.
  const tall = useRef({ px: 0, still: false, says: "" }), told = `${titleOf(item)}|${saysOf(item)}|${item.state}`
  useLayoutEffect(() => {
    const el = box.current!, t = tall.current, high = () => parseFloat(getComputedStyle(el).height)
    if (!still || (!t.still && t.says === told)) { el.style.minHeight = ""; delete el.dataset.tight; t.px = high() }
    if (still && t.px) { delete el.dataset.tight; el.style.minHeight = `${t.px}px`; if (!asks && high() > t.px + 0.5) el.dataset.tight = "" }
    t.still = still; t.says = told
  })
  const go = item.go && !asks
  const onKeyDown = (e: KeyboardEvent) => { if (e.target !== e.currentTarget) return; if (e.key === "Enter" && go) { e.preventDefault(); close({ by: "go" }) } else if (!asks && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); close({ by: "hand" }) } }
  return (
    <Now value={{ item, v, close, runs, left: left ?? timeOf(item), posed }}>
      <article ref={box} role="group" aria-label={titleOf(item)} tabIndex={0} data-toast={item.id} data-toast-card data-state={item.state ?? "news"} data-material={v.material} data-calm={v.motion.heat ? undefined : ""} data-dense={v.see ? Math.round((1 - v.clear) * 100) : undefined} data-line={v.finish === "outline" ? "var(--color-line)" : undefined} data-part={part} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={onKeyDown}
        onClickCapture={(e) => { if (threw.current) { e.stopPropagation(); e.preventDefault() } }} onClick={(e) => { if (go && !(e.target as Element).closest("button")) close({ by: "go" }) }}
        style={{ ...face.style, borderRadius: v.radius, padding: v.gap, paddingInlineEnd: v.gap + 3 }}
        className={`group/toast relative isolate w-full content-center touch-pan-y text-start transition-[scale] duration-150 select-none data-held:cursor-grabbing motion-reduce:transition-none ${v.motion.swap && go ? "[&:active:not(:has(button:active),[data-held])]:scale-[.985]" : ""} ${go ? "cursor-pointer" : "cursor-default"} ${face.className}`}>
        {go && <span aria-hidden className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] transition-colors duration-150 group-hover/toast:bg-ink/4" />}
        {children ?? <>
          {/* Words that would be squeezed beside the button get the whole width, and the button goes beneath. */}
          <span className="flex items-start gap-3"><ToastPicture /><span className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3 group-data-tight/toast:flex-nowrap"><ToastWords /><ToastEnd /></span><ToastClose /></span>
          <ToastAnswers />
        </>}
        {face.filter}
      </article>
    </Now>
  )
}
