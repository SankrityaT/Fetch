"use client"

import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react"
import { iconSets, type IconSet, type IconSetName } from "@/components/icons"
import { useDock } from "@/lib/dock"
import { marks } from "./marks"
import taste from "./model-picker.taste.json"
import { amount, dollars, effortName, findModel, isNew, matches, money, rate, SENSES, shortName, toRead, usual } from "./models"
import type { Choice, Finish, Maker, Mark, Model, Motion } from "./types"
import { reveal } from "@/lib/sight"

export { findModel, shortName } from "./models"
const ALL: Motion = { open: true, glide: true }
const CARD: Record<Finish, string> = { compact: "bg-shell shadow-compact", soft: "bg-shell shadow-soft", outline: "bg-page shadow-outline" }

export type ModelPanelProps = {
  makers: Maker[]
  value: Choice
  onChange: (choice: Choice) => void
  /** Tokens in this chat. With it, each row says what the chat costs there and whether it fits. */
  tokens?: number
  /** Ids used lately, newest first. They get a group of their own at the top. */
  recent?: string[]
  /** Someone wants a maker that isn't connected. Ask for the key, then change its access. */
  onConnect?: (maker: Maker) => void
  /** The highlighted model, before it is chosen. Null when nothing is. */
  onLook?: (model: Model | null) => void
  /** Marks for makers of your own, by id. */
  logos?: Record<string, Mark>
  finish?: Finish
  icons?: IconSetName | IconSet
  motion?: Partial<Motion>
  /** Leave out for the full panel, or arrange the parts yourself. */
  children?: ReactNode
}

type Row = { key: string; maker: Maker; model: Model }
type Group = { id: string; name: string; maker?: Maker; rows: Row[] }
type State = Required<Pick<ModelPanelProps, "makers" | "finish">> & Pick<ModelPanelProps, "tokens" | "onConnect" | "logos" | "value"> & {
  icons: IconSet; motion: Motion; id: string
  groups: Group[]; all: Group[]; rows: Row[]; query: string; setQuery: (q: string) => void
  chosen?: Model; active?: Row; look: (key: string | null) => void; pick: (row: Row) => void
  effortOf: (m: Model) => string | undefined; setEffort: (m: Model, effort: string) => void
  /** The group the list is showing, and a way to go to one. */
  at: string; go: (group: string) => void; list: RefObject<HTMLDivElement | null>; follow: () => void; free: () => void
  many: boolean; searches: boolean
  input: RefObject<HTMLInputElement | null>
}
const Context = createContext<State | null>(null)
/** What is shown and what can be done with it, for parts of your own. */
export const useModels = () => {
  const c = useContext(Context)
  if (!c) throw new Error("Model picker parts must sit inside <ModelPanel> or <ModelPicker>.")
  return c
}

export function MakerMark({ maker, size = 16, logos }: { maker: Maker; size?: number; logos?: Record<string, Mark> }) {
  const Logo = logos?.[maker.id] ?? marks[maker.id]
  return Logo ? <Logo size={size} /> : <span aria-hidden className="grid shrink-0 place-items-center leading-none font-semibold" style={{ width: size, height: size, fontSize: size * 0.88 }}>{maker.name[0]}</span>
}

/** The list itself, open. Put it on a settings page, or let ModelPicker open it from a button. */
export function ModelPanel(props: ModelPanelProps) {
  return <Panel {...props} />
}

function Panel({ docked, dock, leave, focus, ...props }: ModelPanelProps & {
  docked?: { style: CSSProperties; free: boolean }; dock?: RefObject<HTMLDivElement | null>; leave?: () => void; focus?: boolean
}) {
  const { makers, value, onChange, tokens, recent = [], onConnect, onLook, finish = "compact", icons = "dots", motion, children } = props
  const f = taste.finishes[finish], id = useId(), moves = { ...ALL, ...motion }
  const [query, setQuery] = useState("")
  const [hot, setHot] = useState<string | null>(null)
  const [efforts, setEfforts] = useState<Record<string, string>>({})
  const [at, setAt] = useState("")
  const list = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), held = useRef(false), byKey = useRef(false)

  const chosen = findModel(makers, value.model)?.model
  // What was recent when it opened stays put, so the list doesn't shuffle under your hand.
  const [lately] = useState(() => recent.filter((r) => findModel(makers, r)?.model !== chosen))
  const all = useMemo<Group[]>(() => {
    const own = makers.map((maker) => ({ id: maker.id, name: maker.name, maker, rows: maker.models.map((model) => ({ key: model.id, maker, model })) }))
    const again = lately.flatMap((r) => { const m = findModel(makers, r); return m && m.maker.access !== "none" ? [{ key: `recent ${m.model.id}`, ...m }] : [] }).slice(0, 3)
    return again.length && makers.length > 1 ? [{ id: "recent", name: "Recent", rows: again }, ...own] : own
  }, [makers, lately])
  // Searching looks through everything once, so Recent would only repeat.
  const groups = query.trim() ? all.filter((g) => g.maker).map((g) => ({ ...g, rows: g.rows.filter((r) => matches(r.maker, r.model, query.trim())) })).filter((g) => g.rows.length) : all
  const rows = groups.flatMap((g) => g.rows)
  const active = rows.find((r) => r.key === hot) ?? rows.find((r) => r.key === chosen?.id) ?? rows[0]
  const count = all.reduce((n, g) => n + (g.maker ? g.rows.length : 0), 0), many = makers.length > 1, searches = count > 7

  const look = (key: string | null) => { if (key !== hot) { setHot(key); onLook?.(rows.find((r) => r.key === key)?.model ?? null) } }
  const effortOf = (m: Model) => { const e = m === chosen && value.effort ? value.effort : efforts[m.id]; return e && m.effort?.includes(e) ? e : usual(m) }
  const setEffort = (m: Model, effort: string) => { setEfforts((was) => ({ ...was, [m.id]: effort })); if (m === chosen) onChange({ model: m.id, effort }) }
  const pick = ({ maker, model }: Row) => {
    if (maker.access === "none") return onConnect?.(maker)
    const effort = effortOf(model)
    // Coming back to a model brings back the effort you last gave it.
    if (chosen && value.effort) setEfforts((was) => ({ ...was, [chosen.id]: value.effort! }))
    onLook?.(null)
    onChange({ model: model.id, ...(effort && { effort }) })
    leave?.()
  }

  // The rail shows the group at the top of the list. After a press it stays on what was pressed, even if the list ends first.
  const heads = () => [...(list.current?.querySelectorAll<HTMLElement>("[data-group]") ?? [])]
  const follow = () => {
    if (held.current) return
    const top = list.current!.scrollTop + 8
    setAt(heads().filter((h) => h.offsetTop <= top).at(-1)?.dataset.group ?? "")
  }
  const go = (group: string) => {
    const el = heads().find((h) => h.dataset.group === group)
    if (!el) return
    held.current = true
    setAt(group)
    list.current!.scrollTo({ top: el.offsetTop, behavior: moves.glide ? "smooth" : "instant" })
  }
  const show = groups.some((g) => g.id === at) ? at : groups[0]?.id ?? ""

  // Opens on the chosen one, with its group's name above it.
  const seen = !docked?.style.visibility
  useLayoutEffect(() => {
    const el = list.current, row = el?.querySelector<HTMLElement>("[data-chosen]")
    if (!el || !row || !seen) return
    const head = row.closest<HTMLElement>("[data-group]")!
    // With its group's name if both fit, above the fade. On a short screen the row itself matters more.
    const top = head.offsetTop + row.offsetTop, end = top + row.offsetHeight, room = el.clientHeight - 28
    if (end > el.scrollTop + room) el.scrollTop = end - head.offsetTop <= room ? head.offsetTop : top - (many ? 34 : 4)
    follow()
  }, [seen])
  useEffect(() => {
    if (!focus || !seen) return
    // On a phone the keyboard would cover half of what you came to see. Tap the search for it.
    if (input.current && !matchMedia("(pointer: coarse)").matches) input.current.focus({ preventScroll: true })
    else dock?.current?.focus({ preventScroll: true })
  }, [focus, seen, dock])
  useLayoutEffect(() => {
    if (byKey.current) reveal(list.current?.querySelector("[aria-selected=true]"))
    byKey.current = false
  }, [active?.key])
  useLayoutEffect(() => { if (query && list.current) list.current.scrollTop = 0 }, [query])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
    const i = rows.findIndex((r) => r.key === active?.key), move = { ArrowDown: 1, ArrowUp: -1 }[e.key], turn = { ArrowRight: 1, ArrowLeft: -1 }[e.key], page = { PageDown: 1, PageUp: -1 }[e.key]
    if (move && rows.length) { byKey.current = true; held.current = false; look(rows[(i + move + rows.length) % rows.length].key) }
    else if (page && groups.length) {
      const g = groups.findIndex((g) => g.rows.some((r) => r.key === active?.key)), to = groups[(g + page + groups.length) % groups.length]
      look(to.rows[0].key)
      go(to.id)
    }
    // Sideways belongs to the words while there are any.
    else if (turn && active?.model.effort && !query && !(e.target as Element).closest("[role=slider]")) {
      const steps = active.model.effort, now = steps.indexOf(effortOf(active.model)!)
      const next = steps[Math.max(0, Math.min(steps.length - 1, now + turn))]
      if (next !== steps[now]) setEffort(active.model, next)
    }
    else if (e.key === "Enter" && active && !(e.target as Element).closest("button")) pick(active)
    else if (e.key === "Escape" && query) setQuery("")
    else if (e.key === "Escape" && leave) leave()
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <Context value={{
      makers, finish, tokens, onConnect, logos: props.logos, value, icons: typeof icons === "string" ? iconSets[icons] : icons, motion: moves, id, groups, all, rows, query, input,
      setQuery: (q) => { held.current = false; setQuery(q); setHot(null); onLook?.(null) }, chosen, active, look, pick, effortOf, setEffort, at: show, go, list, follow, free: () => { held.current = false }, many, searches,
    }}>
      <div ref={dock} tabIndex={docked ? -1 : undefined} role={docked ? "dialog" : "group"} aria-label="Models" data-part="shell" data-slot={docked ? "menu" : undefined} data-models
        onKeyDown={onKeyDown}
        style={{ ...docked?.style, "--r": `${f.radius}px`, "--gap": `${f.gap}px`, "--rail": many ? "34px" : "0px", "--gutter": many ? "4px" : "0px", "--ground": `var(--color-${docked || finish !== "outline" ? "shell" : "page"})` } as CSSProperties}
        className={`@container/models flex flex-col overflow-hidden rounded-(--r) text-start text-sm text-ink outline-none [--line:calc(var(--gap)+var(--rail)+var(--gutter)+12px)] ${docked
          ? `absolute z-20 bg-shell shadow-soft ${docked.free ? "w-[min(420px,calc(100vw-16px))]" : many ? "w-[min(420px,calc(100%+16px))]" : "w-[min(330px,calc(100%+16px))]"} ${moves.open ? "animate-grow" : ""}`
          : `relative isolate w-full max-w-[420px] min-w-[288px] ${CARD[finish]}`}`}>
        {children ?? <>
          <ModelSearch />
          <ModelBody><ModelRail /><ModelList /></ModelBody>
          <ModelFacts />
        </>}
      </div>
    </Context>
  )
}

/** The makers beside their models. Keeps its height while you search, and gives way when the screen is short. */
export function ModelBody({ children }: { children: ReactNode }) {
  const { searches } = useModels()
  return <div className={`flex min-h-0 ${searches ? "h-[346px] shrink" : ""}`}>{children}</div>
}

/** Only there once there are more models than you can take in at a glance. */
export function ModelSearch() {
  const { query, setQuery, icons, id, active, searches, many, input } = useModels()
  const Search = icons.icons.search, Close = icons.icons.close
  if (!searches) return null
  return (
    <div className="shrink-0 p-(--gap)">
      <div data-slot="corner" data-part="search" className="relative flex h-9 items-center rounded-[calc(var(--r)-var(--gap))] bg-wash pointer-coarse:h-11">
        {many && <span className="grid w-(--rail) shrink-0 place-items-center text-dim"><Search size={15} /></span>}
        <input ref={input} type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a model" aria-label="Find a model" autoComplete="off" autoCorrect="off" spellCheck={false}
          role="combobox" aria-expanded aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={active && `${id}-${active.key}`} data-slot="col"
          className="h-full min-w-0 flex-1 bg-transparent pl-[calc(var(--gutter)+12px)] text-ink outline-none placeholder:text-dim pointer-coarse:text-base" />
        {query && <button type="button" aria-label="Clear" onClick={() => { setQuery(""); input.current?.focus() }} className="mr-1 grid size-7 shrink-0 place-items-center rounded-[8px] text-dim hover:bg-wash hover:text-ink"><Close size={12} /></button>}
      </div>
    </div>
  )
}

/** Every maker at once. Press one to go there. */
export function ModelRail() {
  const { all, groups, at, go, many, logos, icons, query } = useModels()
  const Again = icons.icons.again
  const nav = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { const n = nav.current, b = n?.querySelector<HTMLElement>("[aria-current=true]"); if (n && b) { if (b.offsetTop < n.scrollTop) n.scrollTop = b.offsetTop - 4; else if (b.offsetTop + b.offsetHeight > n.scrollTop + n.clientHeight) n.scrollTop = b.offsetTop + b.offsetHeight - n.clientHeight + 4 } }, [at])
  if (!many) return null
  return (
    <div ref={nav} role="group" aria-label="Makers" data-part="rail" className="relative ml-(--gap) flex w-(--rail) shrink-0 flex-col gap-1 fade-more overflow-y-auto hold-scroll pb-1.5 [scrollbar-width:none]">
      {all.map((g) => (
        // Arrow keys and Page Down reach everything here, so Tab doesn't stop at each one.
        <button key={g.id} type="button" tabIndex={-1} data-slot="row" title={g.name} aria-label={g.name} aria-current={at === g.id} disabled={!groups.some((x) => x.id === g.id)}
          onPointerDown={(e) => e.preventDefault()} onClick={() => go(g.id)}
          className="grid h-[34px] w-full shrink-0 place-items-center rounded-[max(6px,calc(var(--r)-var(--gap)))] text-soft transition-colors duration-150 not-disabled:not-aria-current:hover:bg-wash/60 not-disabled:hover:text-ink disabled:cursor-default disabled:opacity-35 aria-current:bg-wash aria-current:text-ink pointer-coarse:h-11">
          {g.maker ? <span className={g.maker.access === "none" ? "opacity-60 grayscale" : "text-ink"}><MakerMark maker={g.maker} size={18} logos={logos} /></span> : <Again size={16} />}
        </button>
      ))}
    </div>
  )
}

export function ModelList() {
  const { groups, active, look, pick, chosen, tokens, id, list, follow, free, many, searches, onConnect, icons, query, logos, at } = useModels()
  const Done = icons.icons.done
  const last = useRef({ x: 0, y: 0 })
  // Said once, by the first group in sight that has prices.
  const priced = tokens === undefined ? undefined : groups.slice(groups.findIndex((g) => g.id === at)).find((g) => g.rows.some((r) => r.model.price && !["plan", "none"].includes(r.maker.access ?? "")))
  // The list can slide under a still pointer. That is not someone pointing.
  const over = (e: PointerEvent, key: string) => { if (e.pointerType === "touch" || (e.clientX === last.current.x && e.clientY === last.current.y)) return; last.current = { x: e.clientX, y: e.clientY }; look(key) }
  return (
    <div ref={list} id={`${id}-list`} role="listbox" aria-label="Models" data-part="list" onScroll={follow} onWheel={free} onTouchMove={free}
      onPointerLeave={(e) => e.pointerType !== "touch" && look(null)} onPointerDown={(e) => { if (!(e.target as Element).closest("button")) e.preventDefault() }}
      className={`relative min-w-0 flex-1 fade-more scroll-pb-7 overflow-y-auto hold-scroll pr-(--gap) pb-1.5 [scrollbar-width:none] ${many ? "scroll-pt-[34px] pl-(--gutter)" : searches ? "pl-(--gap)" : "py-(--gap) pl-(--gap)"}`}>
      {groups.map((g) => (
        <div key={g.id} data-group={g.id} role="group" aria-label={g.name || "Models"} className="relative">
          {many && (
            <div className="sticky top-0 z-10 flex h-[34px] items-center justify-between gap-3 pr-2.5 pl-3 text-[13px] text-soft">
              {/* Hides the rows going under it, in the panel's own colour. */}
              <span aria-hidden className="absolute inset-0 -z-10 bg-(--ground)" />
              <span data-slot="col" className="truncate">{g.name}</span>
              <Access maker={g.maker} onConnect={onConnect} costs={g === priced} />
            </div>
          )}
          {g.rows.map((r) => {
            const on = r.key === active?.key, mine = r.model === chosen, off = r.maker.access === "none"
            const small = tokens !== undefined && tokens > r.model.window, cost = tokens !== undefined && r.maker.access !== "plan" && !off ? toRead(r.model, tokens) : undefined
            return (
              <div key={r.key} id={`${id}-${r.key}`} role="option" aria-selected={on} data-slot="row" data-chosen={mine || undefined}
                onPointerMove={(e) => over(e, r.key)} onClick={() => pick(r)}
                className="group/row flex h-[34px] cursor-pointer items-center gap-2 rounded-[max(6px,calc(var(--r)-var(--gap)))] pr-2.5 pl-3 aria-selected:bg-wash pointer-coarse:h-12 @max-[380px]/models:h-12">
                {r.maker.name && <span data-slot="col" className={`shrink-0 ${off ? "opacity-60 grayscale" : ""}`}><MakerMark maker={r.maker} size={16} logos={logos} /></span>}
                <span className="flex min-w-0 flex-1 items-baseline gap-2 @max-[380px]/models:flex-col @max-[380px]/models:items-start @max-[380px]/models:gap-0">
                  <span className={`flex max-w-full shrink-0 items-baseline gap-1.5 leading-5 font-medium whitespace-nowrap ${off ? "text-soft" : ""}`}>
                    <span data-slot={r.maker.name ? undefined : "col"} className="truncate">{shortName(r.maker, r.model)}</span>
                    {isNew(r.model) && <span className="rounded-[5px] bg-wash px-1.5 text-[11px] leading-[17px] text-soft" title={`Came out ${r.model.released}`}>New</span>}
                  </span>
                  {r.model.note && <span className="max-w-full truncate text-[13px] leading-5 text-dim @max-[380px]/models:leading-[18px]">{r.model.note}</span>}
                </span>
                {mine && <span className="shrink-0"><Done size={15} /></span>}
                {small ? <span className="shrink-0 leading-5 text-soft"><span className="text-[13px]">Too small</span></span>
                  : cost !== undefined && <span data-part="cost" className="shrink-0 leading-5 text-dim tabular-nums"><span className="text-[13px]">{money(cost)}</span></span>}
              </div>
            )
          })}
        </div>
      ))}
      {!groups.length && <p role="status" className="py-1.5 pl-3 leading-5 text-pretty text-soft">Nothing called “{query.trim()}”.</p>}
    </div>
  )
}

/** The right side of a group's name: how it is paid for, or how to connect it. */
function Access({ maker, onConnect, costs }: { maker?: Maker; onConnect?: (m: Maker) => void; costs: boolean }) {
  if (maker?.access === "none") return onConnect ? <button type="button" aria-label={`Add key for ${maker.name}`} onPointerDown={(e) => e.preventDefault()} onClick={() => onConnect(maker)} className="-mr-2 h-7 shrink-0 rounded-[8px] px-2 font-medium text-ink hover:bg-wash pointer-coarse:h-11">Add key</button> : <span className="shrink-0 text-dim">Not connected</span>
  if (maker?.access === "plan") return <span className="shrink-0 text-dim">In your plan</span>
  // One line to say what the numbers mean, right above them.
  return costs ? <span className="shrink-0 text-dim">To read this chat</span> : null
}

/** Everything about the highlighted one, in a place that never changes size. */
export function ModelFacts() {
  const { icons, active, tokens = 0, effortOf, setEffort, logos, many, rows, look } = useModels()
  const any = rows.some(({ model: m }) => m.effort || m.price || m.reads)
  if (!any && rows.length) return null
  const m = active?.model, r = m && rate(m, tokens), plan = active?.maker.access === "plan", effort = m && effortOf(m)
  return (
    // The list fades out above this. A line is drawn only where a browser can't do that.
    <div data-slot="facts" onPointerEnter={(e) => e.pointerType !== "touch" && look(null)} className="relative shrink-0 border-edge not-supports-[animation-timeline:scroll()]:border-t pt-2 pr-[calc(var(--gap)+10px)] pb-2.5 pl-(--line) text-[13px] leading-5 text-soft">
      {many && active && <span className="absolute left-(--gap) grid h-7 w-(--rail) place-items-center text-ink"><MakerMark maker={active.maker} size={18} logos={logos} /></span>}
      {m?.effort && effort ? <Effort steps={m.effort} value={effort} set={(e) => setEffort(m, e)} name={m.name} /> : <p className="flex h-7 items-center truncate" data-slot="col">{m ? "No effort setting" : "\u00a0"}</p>}
      <div data-part="facts" className="mt-1.5 flex min-h-5 content-start items-center gap-3 @max-[380px]/models:min-h-10 @max-[380px]/models:flex-wrap @max-[380px]/models:gap-y-0">
      <p className="min-w-0 flex-1 truncate tabular-nums @max-[380px]/models:basis-full" data-slot="col">{!m ? "\u00a0" : plan ? "In your plan" : r ? <>{dollars(r.in)} in, {dollars(r.out)} out<span title={r.dearer ? "This maker charges more once a chat is long" : undefined}>{r.dearer ? " (long chat)" : " per million"}</span></> : "No price given"}</p>
      {/* All four, always in the same place. What it can't take in is faint, so models compare at a glance. */}
      {m?.reads && <span role="img" aria-label={`Reads words${SENSES.filter((s) => m.reads!.includes(s.id)).map((s) => `, ${s.name.toLowerCase()}`).join("")}`} className="flex shrink-0 gap-2">
        {SENSES.map((s) => { const Icon = icons.icons[s.icon], can = m.reads!.includes(s.id); return <span key={s.id} title={can ? `Reads ${s.name.toLowerCase()}` : `Can’t read ${s.name.toLowerCase()}`} className={can ? "text-ink" : "opacity-30"}><Icon size={15} /></span> })}
      </span>}
      {m && Number.isFinite(m.window) && <span className="shrink-0 tabular-nums" title={`Holds ${m.window.toLocaleString("en")} tokens`}>{amount(m.window)}</span>}
      </div>
    </div>
  )
}

/** How hard it thinks. As many steps as the model has, called whatever its maker calls them. */
export function Effort({ steps, value, set, name }: { steps: string[]; value: string; set: (e: string) => void; name: string }) {
  const { motion } = useModels()
  const track = useRef<HTMLDivElement>(null)
  const now = steps.indexOf(value)
  const from = (e: PointerEvent) => { const b = track.current!.getBoundingClientRect(); set(steps[Math.max(0, Math.min(steps.length - 1, Math.floor(((e.clientX - b.left) / b.width) * steps.length)))]) }
  const to = (i: number) => set(steps[Math.max(0, Math.min(steps.length - 1, i))])
  return (
    <div data-part="effort" className="flex h-7 items-center gap-3">
      <span data-slot="col" className="shrink-0">Effort</span>
      <div ref={track} role="slider" tabIndex={0} aria-label={`Effort for ${name}`} aria-valuemin={0} aria-valuemax={steps.length - 1} aria-valuenow={now} aria-valuetext={effortName(value)}
        onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); from(e) }} onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && from(e)}
        onKeyDown={(e) => { const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; const end = { Home: 0, End: steps.length - 1 }[e.key]; if (by || end !== undefined) { e.preventDefault(); e.stopPropagation(); to(end ?? now + by!) } }}
        className="group/effort relative flex h-7 min-w-0 flex-1 cursor-pointer touch-pan-y items-center gap-[3px] rounded-[6px] pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:-translate-y-1/2">
        {steps.map((s, i) => <span key={s} title={effortName(s)} className="flex h-full flex-1 items-center"><span className={`h-1.5 w-full rounded-full ${motion.glide ? "transition-colors duration-150" : ""} ${i <= now ? "bg-ink" : "bg-line"}`} /></span>)}
      </div>
      {/* As wide as its longest word, so the steps never move. */}
      <span className="grid min-w-[52px] shrink-0 text-end font-medium whitespace-nowrap text-ink">{steps.map((s) => <span key={s} className={`col-start-1 row-start-1 ${s === value ? "" : "invisible"}`}>{effortName(s)}</span>)}</span>
    </div>
  )
}

export type ModelPickerProps = ModelPanelProps & {
  align?: "start" | "end"
  /** Classes for the button. */
  className?: string
}

/** The button: whose it is, which one, and how hard it thinks. Opens the panel. */
export function ModelPicker({ align = "start", className, children, ...props }: ModelPickerProps) {
  const { makers, value, icons = "dots", motion, onLook } = props
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null), button = useRef<HTMLButtonElement>(null)
  const Fold = (typeof icons === "string" ? iconSets[icons] : icons).icons.fold
  const now = findModel(makers, value.model), effort = value.effort && now?.model.effort?.includes(value.effort) ? value.effort : now && usual(now.model)
  const shut = () => { setOpen(false); onLook?.(null) }
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => { if (!root.current?.contains(e.target as Node)) shut() }
    addEventListener("pointerdown", away)
    return () => removeEventListener("pointerdown", away)
  })
  return (
    <span ref={root} data-picker className="contents" onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) shut() }}>
      <button ref={button} type="button" data-part="model" aria-label={now ? `Model: ${now.model.name}${effort ? `, ${effortName(effort)} effort` : ""}` : "Choose a model"} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => (open ? shut() : setOpen(true))} onKeyDown={(e) => { if (!open && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); setOpen(true) } }}
        className={className ?? "flex h-9 min-w-0 items-center gap-2 rounded-[10px] px-2.5 text-sm font-medium text-ink hover:bg-wash aria-expanded:bg-wash pointer-coarse:h-11"}>
        {now ? <>
          {now.maker.name && <MakerMark maker={now.maker} size={16} logos={props.logos} />}
          <span className="truncate">{shortName(now.maker, now.model)}</span>
          {effort && <span className="shrink-0 font-normal text-dim @max-md/composer:hidden">{effortName(effort)}</span>}
        </> : <span className="truncate">Choose a model</span>}
        <span className={`shrink-0 text-dim @max-[300px]/composer:[:has(>[data-slot=meter])_&]:hidden ${motion?.open !== false ? "transition-transform duration-200" : ""} ${open ? "rotate-180" : ""}`}><Fold size={12} /></span>
      </button>
      {open && <Docked {...props} align={align} anchor={() => button.current?.getBoundingClientRect()} leave={() => { shut(); button.current?.focus() }}>{children}</Docked>}
    </span>
  )
}

function Docked({ anchor, align, leave, children, ...props }: ModelPanelProps & { anchor: () => DOMRect | undefined; align: "start" | "end"; leave: () => void }) {
  const { box, style } = useDock(anchor, align, taste.limits.tall.px)
  const [free, setFree] = useState(false)
  useLayoutEffect(() => { setFree(!!box.current?.closest("[data-composer], [data-dock]")?.hasAttribute("data-dock")) }, [box])
  return <Panel {...props} docked={{ style, free }} dock={box} leave={leave} focus>{children}</Panel>
}
