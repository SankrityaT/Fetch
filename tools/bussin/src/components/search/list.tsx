"use client"

import { Fragment, memo, startTransition, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react"
import { Work } from "@/components/buttons/work"
import { Keys } from "@/components/menus/keys"
import type { Mark } from "./find"
import { ASK, picks, useSearch, type Kit, type Line } from "./kit"
import { SearchSeen } from "./seen"

/** Words with what matched lit in them. */
export function Lit({ text, marks }: { text: string; marks?: Mark[] }) {
  if (!marks?.length) return text
  const out: ReactNode[] = []
  let at = 0
  for (const [a, b] of marks) { if (a > at) out.push(<Fragment key={`t${a}`}>{text.slice(at, a)}</Fragment>); out.push(<mark key={a} className="rounded-[.2em] bg-ink/18 text-inherit">{text.slice(a, b)}</mark>); at = b }
  return <>{out}{text.slice(at)}</>
}
export function Lead({ children }: { children: ReactNode }) { return <span data-slot="lead" className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-[9px] bg-wash text-soft">{children}</span> }
const tight = "text-[.8125rem] leading-[18px]"

/** Bare edges of what is still in the drawer. There are fewer of them as you type. */
function Pack({ n }: { n: number }) {
  const edges = Math.min(7, 1 + Math.floor(Math.log2(Math.max(1, n)) / 1.4))
  return <span aria-hidden className="flex w-[18px] flex-col-reverse gap-[2px]">{Array.from({ length: edges }, (_, i) => <span key={i} className="h-px rounded-full bg-current" style={{ marginInline: i * 0.9, opacity: 1 - i * 0.1 }} />)}</span>
}

/** The drawer, pulled out, with nothing in it. */
function Emptied() {
  return (
    <svg aria-hidden width="112" height="72" viewBox="0 0 112 72" fill="none" className="text-ink">
      <path d="M22 12h68l12 28H10Z" fill="currentColor" opacity=".05" /><path d="M28 17h56l8 19H20Z" fill="currentColor" opacity=".08" />
      <path d="M22 12h68l12 28v0H10v0Z" stroke="currentColor" strokeOpacity=".24" strokeLinejoin="round" />
      <rect x="8.500" y="38.500" width="95" height="25" rx="7" fill="var(--color-shell)" stroke="currentColor" strokeOpacity=".24" /><rect x="45" y="48" width="22" height="6" rx="3" fill="currentColor" opacity=".2" />
    </svg>
  )
}

/** All that a row wants to know. While none of it changes, a row isn't drawn again. */
type Bits = Pick<Kit, "icons" | "kinds" | "picture" | "said" | "wide" | "moves" | "setPeek"> & { deep: boolean; /** Nothing at all was found, not even something near. */ alone: boolean }
const Inside = memo(function Inside({ line: l, lit, bits: k }: { line: Line; lit: boolean; bits: Bits }) {
  const I = k.icons.icons
  if (l.is === "head") return <div data-part="head" className="flex h-7 items-end gap-1.5 px-2 pb-1 text-xs font-medium text-dim"><span className="truncate">{l.name}</span>{l.count !== undefined && <span className="font-normal tabular-nums">{l.count.toLocaleString("en")}</span>}</div>
  if (l.is === "none" && k.alone) return <div data-part="none" className="grid h-[var(--list,220px)] place-content-center justify-items-center gap-3 px-6 pb-4 text-center"><Emptied /><p className="text-[.9375rem] font-medium text-balance text-ink">{l.says}</p></div>
  if (l.is === "none") return <div data-part="none" className="px-2 pt-4 pb-3"><p className="text-[.9375rem] font-medium text-pretty text-ink">{l.says}</p>{l.note && <p className={`mt-0.5 ${tight} text-soft`}>{l.note}</p>}</div>
  if (l.is === "look") return <SearchSeen flat />
  const row = (lead: ReactNode, name: ReactNode, note?: ReactNode, end?: ReactNode, tall = "min-h-12") => <div className={`flex ${tall} items-center gap-2.5 px-2 py-1.5`}>{lead}<div className="min-w-0 flex-1"><div data-slot="name" className="truncate text-sm leading-5 font-medium text-ink">{name}</div>{note && <div data-slot="note" className={`truncate ${tight} text-soft`}>{note}</div>}</div>{end}</div>
  if (l.is === "thing") {
    const { thing: t, line, name, note } = l.hit, kind = k.kinds.find((x) => x.id === t.kind), Icon = I[t.icon ?? kind?.icon ?? "file"], drawn = k.picture?.(t, 32), Next = I.next, done = k.said[t.id], deeper = !!(t.into || t.asks)
    return row(
      drawn ? <span data-slot="lead" data-part="picture" className="grid size-8 shrink-0 place-items-center">{drawn}</span> : <Lead><Icon size={17} /></Lead>,
      t.name ? <bdi><Lit text={t.name} marks={name} /></bdi> : <span className="text-soft">No name</span>,
      l.why ? <span className="text-ink">{l.why}</span> : line ? <bdi data-part="match" className="inline-block max-w-full truncate align-bottom"><Lit text={line.says} marks={line.marks} /></bdi> : t.note ? <bdi><Lit text={t.note} marks={note} /></bdi> : null,
      <span className="flex shrink-0 items-center gap-2">
        {done ? <span className="flex items-center gap-1 text-[.8125rem] font-medium text-ink"><I.done size={14} />{done}</span> : t.keys ? <Keys keys={t.keys} className="pointer-coarse:hidden" /> : t.when ? <span className="text-xs text-dim tabular-nums">{t.when}</span> : null}
        {deeper ? <span className="grid w-5 place-items-center text-dim rtl:-scale-x-100"><Next size={14} /></span>
          : !k.wide && !k.deep && <span role="presentation" data-slot="peek" aria-hidden onClick={(e) => { e.stopPropagation(); k.setPeek(l.id) }} className={`relative -me-1 grid size-7 place-items-center rounded-[8px] text-dim after:absolute after:-inset-2 hover:bg-ink/10 hover:text-ink rtl:-scale-x-100 ${lit ? "" : "pointer-fine:invisible"}`}><Next size={14} /></span>}
      </span>)
  }
  if (l.is === "more") return <div className="flex h-9 items-center gap-2.5 px-2 text-[.8125rem] text-soft pointer-coarse:h-11"><span data-slot="lead" className="grid w-8 shrink-0 place-items-center text-dim"><Pack n={l.n} /></span><span><span className="tabular-nums">{l.n.toLocaleString("en")}</span> more</span></div>
  if (l.is === "answer") return row(<Lead>{k.said.answer ? <I.done size={17} /> : <I.equals size={17} />}</Lead>, <span className="text-[1.0625rem] leading-6 font-semibold tabular-nums">{l.answer.says}</span>, l.answer.asked, <span className="flex shrink-0 items-center gap-1.5 text-[.8125rem] text-soft">{k.said.answer ?? <>Copy<Keys keys="enter" className="pointer-coarse:hidden" /></>}</span>, "min-h-15")
  if (l.is === "drop") return row(<Lead><I.filter size={17} /></Lead>, l.filter ? `Without ${l.filter.name}` : "Without any of them", `${l.n.toLocaleString("en")} ${l.n === 1 ? "result" : "results"}`)
  if (l.is === "back") return <div className="flex h-10 items-center gap-2.5 px-2 text-sm font-medium"><span className="grid w-8 place-items-center text-soft rtl:-scale-x-100"><I.back size={16} /></span><span className="truncate">Results</span></div>
  if (l.is === "do") { const Icon = I[l.asks.icon]; return row(<Lead><Icon size={17} /></Lead>, l.text ? <bdi>{l.text}</bdi> : <span className="text-dim">{l.asks.hint}</span>, l.wrong ?? l.asks.name, l.text && !l.wrong && <Keys keys="enter" className="pointer-coarse:hidden" />) }
  if (l.is !== "late") return null
  const { late } = l, busy = late.state === "looking", Icon = I[late.icon]
  return <div data-part="late" className="flex min-h-11 items-center gap-2.5 px-2 text-[.8125rem] text-soft"><span data-slot="lead" className="grid w-8 shrink-0 place-items-center">{busy && k.moves.work ? <Work name="search" icons={k.icons} size={16} /> : <Icon size={16} />}</span><span className="min-w-0 flex-1">{busy ? late.says ?? `Looking through ${late.name.toLowerCase()}` : late.state === "offline" ? `Offline. ${late.name} can be searched once you are back.` : `${late.name} didn’t answer.`}</span>{late.state === "failed" && late.retry && <span className="font-medium text-ink">Try again</span>}</div>
})
/** As tall as the row that is about to stand here. */
const Blank = ({ line: l }: { line: Line & { is: "thing" } }) => <div style={{ height: l.why || l.hit.line || l.hit.thing.note ? 50 : 48 }} />
/** So many rows are drawn at once. That is more than can be seen, and the rest follow when nothing moves. */
const FIRST = 16

/** All that was found, in groups. One light goes along with you. */
export function SearchResults({ className = "", soon = false, list, ghosts }: { className?: string; /** It is just being opened, so what is out of sight may follow. */ soon?: boolean; list?: Ref<HTMLDivElement>; ghosts?: Ref<HTMLDivElement> }) {
  const k = useSearch(), box = useRef<HTMLDivElement>(null), light = useRef<HTMLDivElement>(null), at = useRef({ x: -1, y: -1 }), was = useRef(0), looks = useRef("")
  const [whole, setWhole] = useState(soon ? "" : k.key), peeks = useRef(k.setPeek), { icons, kinds, picture, said, wide, moves, level, key } = k, deep = !!level, alone = k.lines.length === 1 && k.lines[0].is === "none"
  useEffect(() => { peeks.current = k.setPeek })
  const bits = useMemo<Bits>(() => ({ icons, kinds, picture, said, wide, moves, deep, alone, setPeek: (id) => peeks.current(id) }), [icons, kinds, picture, said, wide, deep, alone, Object.values(moves).join()]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (whole === key) return; const id = setTimeout(() => startTransition(() => setWhole(key)), 260); return () => clearTimeout(id) }, [whole, key])
  // After the drawer has measured its cards, so the page is laid out once for each letter and not twice.
  useEffect(() => {
    const b = box.current, el = b?.querySelector<HTMLElement>("[data-lit]"), g = light.current
    if (!g || !b) return
    // Other results: the light is simply there. It only glides from one line to the next.
    const same = looks.current === k.key
    looks.current = k.key
    g.style.transitionDuration = same && k.moves.glide && g.style.opacity === "1" ? "" : "0s"
    g.style.opacity = el ? "1" : "0"
    if (el) { g.style.transform = `translateY(${el.offsetTop + 1}px)`; g.style.height = `${el.offsetHeight - 2}px` }
    if (k.keyed === was.current || !el) return
    was.current = k.keyed
    const first = el.previousElementSibling?.previousElementSibling === g || el.offsetTop < 60, top = first ? 0 : el.offsetTop - 4, end = el.offsetTop + el.offsetHeight + 8
    if (top < b.scrollTop) b.scrollTop = top; else if (end > b.scrollTop + b.clientHeight) b.scrollTop = end - b.clientHeight
  })
  return (
    <div ref={(el) => { box.current = el; if (typeof list === "function") list(el); else if (list) list.current = el }} id={`${k.uid}list`} role="listbox" aria-label="Results" aria-owns={k.onAsk && !k.asks ? `${k.uid}${ASK}` : undefined} data-slot="scroll" data-part="list"
      onPointerMove={(e) => { if (e.pointerType === "touch" || (at.current.x === e.clientX && at.current.y === e.clientY)) return; const first = at.current.x < 0; at.current = { x: e.clientX, y: e.clientY }; if (first) return; const id = (e.target as Element).closest<HTMLElement>("[role=option]")?.dataset.line; if (id && id !== k.lit) k.light(id) }}
      onPointerLeave={() => { at.current = { x: -1, y: -1 } }} onScroll={(e) => { if (whole !== key && e.currentTarget.scrollTop) setWhole(key) }}
      className={`hold-scroll fade-more fade-gently relative overflow-x-clip overflow-y-auto [scrollbar-width:thin] ${className}`} style={{ paddingInline: k.look.gap, paddingBottom: k.look.gap }}>
      <div ref={light} aria-hidden data-slot="light" style={{ insetInline: k.look.gap, borderRadius: k.look.radius - k.look.gap, opacity: 0 }} className="absolute top-0 bg-ink/7 transition-[transform,height] duration-140 ease-out group-data-moving/card:invisible motion-reduce:transition-none" />
      {k.lines.map((l, i) => {
        const can = picks(l), lit = can && l.id === k.lit
        return (
          <div key={l.id} data-line={l.id} id={can ? `${k.uid}${l.id}` : undefined} role={can ? "option" : "presentation"} aria-selected={can ? lit : undefined} aria-disabled={(l.is === "do" && (!l.text || !!l.wrong)) || undefined} data-lit={(lit && l.is !== "look") || undefined} data-part={l.is === "thing" ? "row" : l.is === "more" ? "more" : l.is === "answer" ? "answer" : undefined}
            onPointerDown={(e) => { if (can) e.preventDefault() }} onClick={(e) => { if (can) k.press(l.id, e.metaKey || e.ctrlKey) }} className={`relative origin-top py-px ${can ? "cursor-pointer" : ""}`}>
            <div aria-hidden data-slot="card" style={{ borderRadius: picks(l) ? k.look.radius - k.look.gap : 0 }} className="absolute inset-0 bg-shell opacity-0 shadow-[0_-1px_0_var(--color-edge),0_-7px_12px_-5px_rgb(20_14_8/.2),inset_0_1px_0_light-dark(#fff,rgb(255_250_240/.12))]"></div>
            {/* The light stands still while the cards move, and this one goes with its card. */}
            {lit && l.is !== "look" && <div aria-hidden style={{ borderRadius: k.look.radius - k.look.gap }} className="invisible absolute inset-x-0 inset-y-px bg-ink/7 group-data-moving/card:visible" />}
            <div data-slot="words" className="relative">{l.is === "thing" && i >= FIRST && whole !== key && !lit ? <Blank line={l} /> : <Inside line={l} lit={lit} bits={bits} />}</div>
            <div aria-hidden data-slot="shade" className="pointer-events-none absolute inset-0 bg-linear-to-b from-[rgb(40_30_18/.02)] to-[light-dark(rgb(40_30_18/.2),rgb(0_0_0/.5))] opacity-0" />
          </div>
        )
      })}
      <div ref={ghosts} aria-hidden className="pointer-events-none absolute top-0" style={{ insetInline: k.look.gap }} />
    </div>
  )
}

/** Always the last line, and always in the same place: what nothing here answers goes to the agent as it was typed. */
export function SearchAsk() {
  const k = useSearch(), lit = k.lit === ASK, q = k.query.trim(), I = k.icons.icons
  if (!k.onAsk || k.asks) return null
  return (
    <div id={`${k.uid}${ASK}`} role="option" aria-selected={lit} data-part="ask" data-lit={lit || undefined} onPointerDown={(e) => e.preventDefault()} onPointerMove={(e) => { if (e.pointerType !== "touch" && !lit && (e.movementX || e.movementY)) k.light(ASK) }} onClick={k.ask}
      style={{ borderRadius: k.look.radius - k.look.gap }} className={`flex h-11 cursor-pointer items-center gap-2.5 px-2 text-sm ${lit ? "bg-ink/7" : ""}`}>
      <span data-slot="lead" className="grid w-8 shrink-0 place-items-center">{k.agent.face?.(26) ?? <I.chat size={18} />}</span>
      <span className="min-w-0 flex-1 truncate text-soft"><span className="font-medium text-ink">Ask {k.agent.name}</span>{q && <> <bdi>“{q}”</bdi></>}</span>
      <Keys keys={lit ? "enter" : "shift+enter"} className="pointer-coarse:hidden" />
    </div>
  )
}
