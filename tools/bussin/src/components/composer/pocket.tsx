"use client"

import { useId, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react"
import type { IconSet } from "@/components/icons"
import taste from "./composer.taste.json"
import type { Paper } from "./drop"

/** How far the cloth stands up in front of the files, and how deep it gives under what you hold. */
export const LIP = 34
const DEEP = 13, KNOTS = 48, FALL = taste.motion.drop.ms, AFTER = 60, MOST = 5
/** When the nth one is in. Tiles come up from there. */
export const landed = (i: number) => FALL + Math.min(i, MOST - 1) * AFTER
export type PocketHandle = { /** Where the hand is, on the screen. Null when it has gone. */ point: (at: { x: number; y: number } | null) => void; fall: (papers: Paper[], from: { x: number; y: number }, row: number) => void }
type Flying = Paper & { id: number; i: number; born: number; x0: number; y0: number; x1: number; turn: number; hit?: number }
let made = 0

/**
 * The front of the card is a cloth pocket. It stands up when something comes near, gives under what you hold, and what you
 * let go of is thrown up, turns and drops in behind it. The cloth is a row of knots on springs, so each one that lands
 * sends a wave along it, and it can be stopped or called back at any moment.
 */
export function Pocket({ ref, open, moves, says, icons, ground }: { ref: Ref<PocketHandle>; open: boolean; moves: boolean; says: string; icons: IconSet; ground: string }) {
  const box = useRef<HTMLDivElement>(null), front = useRef<SVGPathElement>(null), edge = useRef<SVGPathElement>(null), glow = useRef<SVGLinearGradientElement>(null), label = useRef<HTMLSpanElement>(null), back = useRef<HTMLDivElement>(null)
  const glowId = useId(), [papers, setPapers] = useState<Flying[]>([]), live = useRef<Flying[]>([])
  const s = useRef({ up: 0, rush: 0, y: new Float32Array(KNOTS + 1), v: new Float32Array(KNOTS + 1), hand: null as { x: number; y: number } | null, last: 0, id: 0, open: false, warm: 0, at: 0 }).current
  // What it says stays readable on its way down.
  const words = useRef(says)
  if (open) words.current = says

  const draw = (now: number) => {
    const el = box.current
    s.id = 0
    if (!el) return
    const w = el.clientWidth, h = el.clientHeight, b = el.getBoundingClientRect()
    let left = s.last ? Math.min(0.05, (now - s.last) / 1000) : 1 / 60
    s.last = now
    const x = s.hand ? Math.max(24, Math.min(w - 24, s.hand.x - b.left)) : s.at
    if (s.hand) s.at = x
    // The nearer the hand, the further it gives.
    const far = s.hand ? Math.max(0, b.top - s.hand.y, s.hand.y - b.bottom - 90) : 0, deep = s.hand && s.open ? DEEP * Math.max(0.35, 1 - far / 320) : 0, wide = Math.min(110, w * 0.22)
    if (!moves) { s.up = s.open ? 1 : 0; s.rush = 0; s.y.fill(0); s.v.fill(0) }
    else while (left > 0) {
      const dt = Math.min(left, 1 / 240)
      left -= dt
      s.rush += ((+s.open - s.up) * 420 - s.rush * (s.open ? 27 : 36)) * dt
      s.up += s.rush * dt
      for (let i = 0; i <= KNOTS; i++) {
        const at = (i / KNOTS) * w, hold = Math.min(1, Math.min(i, KNOTS - i) / 5), goal = deep * hold * Math.exp(-(((at - x) / wide) ** 2))
        const pull = (s.y[Math.max(0, i - 1)] + s.y[Math.min(KNOTS, i + 1)] - 2 * s.y[i]) * 2600
        s.v[i] += ((goal - s.y[i]) * 260 + pull - s.v[i] * 15) * dt
      }
      for (let i = 1; i < KNOTS; i++) s.y[i] += s.v[i] * dt
    }
    s.warm += ((s.hand && s.open ? 1 : 0) - s.warm) * (moves ? 0.18 : 1)
    const rise = Math.max(0, s.up) * LIP, lip = (at: number) => { const k = Math.max(0, Math.min(KNOTS, (at / w) * KNOTS)), i = Math.min(KNOTS - 1, Math.floor(k)); return h - rise + (s.y[i] + (s.y[i + 1] - s.y[i]) * (k - i)) * Math.min(1, Math.max(0, s.up)) }
    let line = `M0 ${lip(0).toFixed(2)}`
    for (let i = 1; i <= KNOTS; i++) line += `L${((i / KNOTS) * w).toFixed(2)} ${lip((i / KNOTS) * w).toFixed(2)}`
    front.current!.setAttribute("d", `${line}V${h + 1}H0Z`)
    edge.current!.setAttribute("d", line)
    glow.current!.setAttribute("x1", `${s.at - 130}`); glow.current!.setAttribute("x2", `${s.at + 130}`)
    glow.current!.style.setProperty("--warm", s.warm.toFixed(3))
    const shown = Math.max(0, Math.min(1, s.up))
    back.current!.style.opacity = `${shown}`
    // On top of the card it has the card's own corners. Under a quote or a tag it has none.
    back.current!.style.borderRadius = el.parentElement!.offsetTop < 1 ? "var(--r) var(--r) 0 0" : ""
    label.current!.style.transform = `translateY(${(lip(w / 2) * 0.5 + (h - rise) * 0.5 - h).toFixed(2)}px)`
    label.current!.style.opacity = `${Math.max(0, shown * 1.6 - 0.6)}`
    el.style.visibility = shown > 0.004 || live.current.length ? "visible" : "hidden"

    let done = false
    for (const p of live.current) {
      const t = (now - p.born) / FALL, both = el.querySelectorAll<HTMLElement>(`[data-paper="${p.id}"]`)
      if (t < 0) { both.forEach((n, k) => { n.style.visibility = k ? "visible" : "hidden"; n.style.transform = `translate(${p.x0}px,${p.y0}px) rotate(${p.turn}deg)` }); continue }
      // Up against its weight, then down. Both halves take the time their height asks for.
      const top = Math.min(p.y0 - 18, -30), end = p.refused ? lip(p.x1) - 16 : h + 26, a = Math.sqrt(p.y0 - top), z = Math.sqrt(end - top), peak = a / (a + z)
      let px: number, py: number, turn: number, fade = 1, over = t < peak, size = 1
      if (p.hit !== undefined) {
        const q = (now - p.hit) / 620, out = p.x1 > w / 2 ? 1 : -1
        px = p.x1 + out * q * 120; py = end - 150 * q + 330 * q * q; turn = out * q * 150; fade = Math.min(1, (1 - q) * 2.5); over = true
        if (q >= 1) { p.id = -1; done = true; both.forEach((n) => (n.style.visibility = "hidden")); continue }
      } else {
        const k = Math.min(1, t)
        px = p.x0 + (p.x1 - p.x0) * (k * k * (3 - 2 * k)); py = top + (end - top) * ((k - peak) / (1 - peak)) ** 2
        if (k < peak) py = top + (p.y0 - top) * (1 - k / peak) ** 2
        turn = p.turn * (1 - k) + Math.sin(k * Math.PI) * (p.i % 2 ? 16 : -16); size = 1 + 0.12 * Math.sin(k * Math.PI)
        if (t >= 1) {
          const at = Math.round((p.x1 / w) * KNOTS)
          for (let i = 0; i <= KNOTS; i++) s.v[i] += (p.refused ? 260 : 330) * Math.exp(-(((i - at) / 3.2) ** 2))
          if (p.refused) p.hit = now
          else { p.id = -1; done = true; both.forEach((n) => (n.style.visibility = "hidden")); continue }
        }
      }
      both.forEach((n, layer) => {
        n.style.visibility = (layer === 1) === over ? "visible" : "hidden"
        n.style.transform = `translate(${px.toFixed(2)}px,${py.toFixed(2)}px) rotate(${turn.toFixed(2)}deg) scale(${size.toFixed(3)})`
        n.style.opacity = `${fade}`
        n.style.setProperty("--shut", `${Math.min(1, Math.max(0, t * 1.5 - 0.35))}`)
      })
    }
    if (done) { live.current = live.current.filter((p) => p.id !== -1); setPapers([...live.current]) }
    let busy = live.current.length > 0 || Math.abs(+s.open - s.up) > 0.002 || Math.abs(s.rush) > 0.01 || Math.abs((s.hand && s.open ? 1 : 0) - s.warm) > 0.01
    for (let i = 0; i <= KNOTS && !busy; i++) busy = Math.abs(s.v[i]) > 0.6
    if (busy) go(); else s.last = 0
  }
  const go = () => { if (!s.id) s.id = requestAnimationFrame((t) => draw(t)) }
  useLayoutEffect(() => { s.open = open; go() })
  // The card grows while the cloth stands up, and it follows its lower edge.
  useLayoutEffect(() => { const ro = new ResizeObserver(go); ro.observe(box.current!); return () => { ro.disconnect(); cancelAnimationFrame(s.id); s.id = 0 } }, [])
  useImperativeHandle(ref, () => ({
    point: (at) => { s.hand = at; go() },
    fall: (list, from, row) => {
      s.hand = null
      if (!moves) return
      const b = box.current!.getBoundingClientRect(), now = performance.now(), some = list.slice(0, MOST), x = from.x - b.left, y = from.y - b.top
      const start = Math.max(30, Math.min(row + 22, b.width - 40)), step = Math.min(74, (b.width - 40 - start) / Math.max(1, some.length - 1))
      live.current = [...live.current, ...some.map((p, i): Flying => ({ ...p, id: ++made, i, born: now + i * AFTER, x0: x + (i - (some.length - 1) / 2) * 13, y0: y + Math.abs(i - (some.length - 1) / 2) * 3, x1: start + i * step, turn: (i - (some.length - 1) / 2) * 11 }))]
      setPapers(live.current)
      go()
    },
  }))
  const sheets = papers.map((p) => <Sheet key={p.id} paper={p} icons={icons} />)
  return (
    <div ref={box} data-pocket={open || undefined} aria-hidden style={{ visibility: "hidden" }} className="pointer-events-none absolute inset-0 select-none">
      <div ref={back} data-slot="inside" className="absolute inset-0 bottom-1 -z-1 bg-panel shadow-[inset_0_2px_5px_light-dark(rgb(30_20_10/.13),rgb(0_0_0/.5)),inset_0_0_0_1px_var(--color-edge)]" />
      <div className="absolute inset-0 z-1 [clip-path:inset(-400px_-100vw_0)]">{sheets}</div>
      <svg className="absolute inset-0 z-2 size-full overflow-visible [clip-path:inset(-24px_0_-1px)]" style={{ color: ground, ...(ground === "var(--color-page)" && { clipPath: "inset(-24px 1px -1px)" }) }}>
        <defs><linearGradient ref={glow} id={glowId} gradientUnits="userSpaceOnUse" y1="0" y2="0">
          {[0, 0.5, 1].map((at) => <stop key={at} offset={at} style={{ stopColor: at === 0.5 ? "color-mix(in oklab, var(--color-hot) calc(var(--warm,0) * 100%), var(--color-line))" : "var(--color-line)" }} />)}
        </linearGradient></defs>
        <path ref={front} data-slot="cloth" fill="currentColor" style={{ filter: "drop-shadow(0 -1.5px 3px light-dark(rgb(30 20 10 / .13), rgb(0 0 0 / .45)))" }} />
        <path ref={edge} fill="none" stroke={`url(#${glowId})`} strokeWidth="1.5" />
      </svg>
      <span ref={label} data-slot="held" className="absolute inset-x-0 top-full z-3 mt-[9px] truncate px-4 text-center text-[13px] leading-[18px] font-medium text-hot-ink opacity-0">{words.current}</span>
      <div className="absolute inset-0 z-4">{sheets}</div>
    </div>
  )
}

const Sheet = ({ paper, icons }: { paper: Flying; icons: IconSet }) => <span data-paper={paper.id} style={{ visibility: "hidden" }} className="absolute top-0 left-0 block size-0 text-soft will-change-transform"><Drawn paper={paper} icons={icons} /></span>
/** A file or a folder as a thing you could hold. It stands round the middle of a box of no size. `--shut` closes the folder. */
export function Drawn({ paper, icons }: { paper: Paper; icons: IconSet }) {
  const Icon = icons.icons[paper.icon], line = "stroke-line [stroke-width:1]"
  return (
    paper.folder ? (
        <svg width="52" height="44" viewBox="-26 -22 52 44" className="absolute -top-[22px] -left-[26px] overflow-visible drop-shadow-[0_3px_5px_rgb(30_20_10/.2)]">
          <path d="M-24 -14q0-4 4-4h11q2.4 0 3.8 1.8l2 2.6q.8 1 2 1H20q4 0 4 4V15q0 4-4 4h-40q-4 0-4-4Z" className={`fill-bubble ${line}`} />
          {/* What is inside slips down as the front shuts over it. */}
          {[[-13, -4], [1, 5]].map(([x, turn], i) => <rect key={i} x={x} y={-20 + i * 2} width="15" height="26" rx="2" className={`fill-well ${line}`} style={{ transform: `translateY(calc(var(--shut,0) * 15px)) rotate(${turn}deg)` }} />)}
          <path d="M-24 -5q0-3 3-3h42q3 0 3 3V15q0 4-4 4h-40q-4 0-4-4Z" className={`fill-[color-mix(in_oklab,var(--color-shell),var(--color-ink)_5%)] ${line}`} style={{ transformOrigin: "0 19px", transform: "skewX(calc((1 - var(--shut,0)) * -14deg)) scaleY(calc(.72 + var(--shut,0) * .28))" }} />
        </svg>
      ) : paper.preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={paper.preview} alt="" className="absolute -top-[21px] -left-[21px] size-[42px] max-w-none rounded-[6px] border-2 border-well object-cover shadow-[0_0_0_1px_var(--color-line),0_4px_8px_rgb(30_20_10/.2)]" />
      ) : (
        <span className="absolute -top-[23px] -left-[18px] grid h-[46px] w-9 place-items-center rounded-[5px] bg-well shadow-[0_0_0_1px_var(--color-line),0_4px_8px_rgb(30_20_10/.2)]"><Icon size={17} /></span>
      )
  )
}
