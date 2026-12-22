"use client"

import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react"
import { iconSets, type IconName, type IconSet, type IconSetName } from "@/components/icons"
import { useDock } from "@/lib/dock"
import taste from "./connectors.taste.json"
import { marks } from "./marks"
import type { Ability, Connector, Finish, Mark, May, Motion } from "./types"

export { ConnectorAsk, ConnectorSteps } from "./in-answer"
export const ALL: Motion = { open: true, heat: true, unfold: true }
export const CARD: Record<Finish, string> = { compact: "bg-shell shadow-compact", soft: "bg-shell shadow-soft", outline: "bg-page shadow-outline" }

export type ConnectorsPanelProps = {
  connectors: Connector[]
  /** Something about one was changed: on or off, or what it may do. */
  onChange: (connector: Connector) => void
  /** Start signing in. Set its state to joining, then to on or failed. */
  onConnect?: (connector: Connector) => void
  /** Stop waiting for a sign-in. */
  onCancel?: (connector: Connector) => void
  onDisconnect?: (connector: Connector) => void
  /** Someone pasted the address of an MCP server. Leave out, and only what is listed can be connected. */
  onAdd?: (address: string) => void
  /** The one that is unfolded at first. */
  shows?: string
  /** Marks for connectors of your own, by id. */
  logos?: Record<string, Mark>
  finish?: Finish
  icons?: IconSetName | IconSet
  motion?: Partial<Motion>
  /** Leave out for the full panel, or arrange the parts yourself. */
  children?: ReactNode
}

type State = Omit<ConnectorsPanelProps, "icons" | "motion" | "children" | "shows"> & {
  icons: IconSet; motion: Motion; id: string; query: string; setQuery: (q: string) => void; address: string | null
  groups: { id: string; name: string; rows: Connector[] }[]
  shown: string | null; show: (id: string | null) => void; input: RefObject<HTMLInputElement | null>
}
const Context = createContext<State | null>(null)
/** The connectors and what can be done with them, for parts of your own. */
export const useConnectors = () => {
  const c = useContext(Context)
  if (!c) throw new Error("Connector parts must sit inside <ConnectorsPanel> or <Connectors>.")
  return c
}

export const mayOf = (a: Ability): May => a.may ?? (a.changes ? "ask" : "always")
const mine = (c: Connector) => c.state === "on" || c.state === "off" || c.state === "expired"

/** An address someone may connect to: encrypted, or on their own machine. */
export const readAddress = (text: string) => {
  const t = text.trim()
  if (!/^https?:\/\//i.test(t)) return null
  try { const u = new URL(t); return u.protocol === "https:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname) ? u.href : null } catch { return null }
}

export function ConnectorMark({ id, name, size = 18, logos }: { id: string; name: string; size?: number; logos?: Record<string, Mark> }) {
  const Logo = logos?.[id] ?? (Object.hasOwn(marks, id) ? marks[id] : undefined)
  return Logo ? <Logo size={size} /> : <span aria-hidden className="grid shrink-0 place-items-center leading-none font-semibold" style={{ width: size, height: size, fontSize: size * 0.88 }}>{name[0]?.toUpperCase()}</span>
}

/** Everything the agent can reach, on one card. For a settings page, or let <Connectors> open it from a button. */
export function ConnectorsPanel(props: ConnectorsPanelProps) { return <Panel {...props} /> }

function Panel({ docked, dock, leave, shows = undefined, ...props }: ConnectorsPanelProps & { docked?: CSSProperties; dock?: RefObject<HTMLDivElement | null>; leave?: () => void }) {
  const { connectors, finish = "compact", icons = "dots", motion, children } = props
  const f = taste.finishes[finish], id = useId(), moves = { ...ALL, ...motion }
  const [query, setQuery] = useState(""), [shown, show] = useState<string | null>(shows ?? null)
  const input = useRef<HTMLInputElement>(null)
  // Where each one stood when this opened. Connecting one doesn't pull its row from under your hand.
  const [home] = useState(() => new Set(connectors.filter((c) => !mine(c)).map((c) => c.id)))
  const typed = query.trim().toLowerCase(), address = readAddress(query)
  const fits = connectors.filter((c) => typed.split(/\s+/).every((w) => `${c.name} ${c.does ?? ""}`.toLowerCase().includes(w)))
  const groups = [{ id: "yours", name: "Yours", rows: fits.filter((c) => !home.has(c.id)) }, { id: "more", name: "More", rows: fits.filter((c) => home.has(c.id)) }].filter((g) => g.rows.length)

  const seen = !docked?.visibility
  useEffect(() => {
    if (!docked || !seen) return
    // On a phone the keyboard would cover half of what you came to see.
    if (input.current && !matchMedia("(pointer: coarse)").matches) input.current.focus({ preventScroll: true })
    else dock?.current?.focus({ preventScroll: true })
  }, [!!docked, seen, dock]) // eslint-disable-line react-hooks/exhaustive-deps
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.nativeEvent.isComposing) return
    if (query) setQuery(""); else if (leave) leave(); else return
    e.preventDefault()
    e.stopPropagation()
  }
  return (
    <Context value={{ ...props, icons: typeof icons === "string" ? iconSets[icons] : icons, motion: moves, id, query, setQuery, address, groups, shown, show, input }}>
      <div ref={dock} role={docked ? "dialog" : "group"} aria-label="Connectors" tabIndex={docked ? -1 : undefined} data-part="shell" data-slot={docked ? "menu" : undefined} data-connectors onKeyDown={onKeyDown}
        style={{ ...docked, "--r": `${f.radius}px`, "--gap": `${f.gap}px`, "--ground": `var(--color-${docked || finish !== "outline" ? "shell" : "page"})` } as CSSProperties}
        className={`@container/connectors flex flex-col overflow-hidden rounded-(--r) text-start text-sm text-ink outline-none ${docked
          ? `absolute z-20 h-[440px] w-[min(400px,calc(100%+16px))] bg-shell shadow-soft ${moves.open ? "animate-grow" : ""}` : `relative isolate h-[480px] w-full max-w-[440px] min-w-[288px] ${CARD[finish]}`}`}>
        {children ?? <><ConnectorsSearch /><ConnectorsList /></>}
      </div>
    </Context>
  )
}

/** Finds one, or takes the address of your own. One box for both, because both begin with "I want to connect…". */
export function ConnectorsSearch() {
  const { query, setQuery, icons, input, address, onAdd } = useConnectors(), Search = icons.icons.search, Close = icons.icons.close
  return (
    <div className="shrink-0 p-(--gap)">
      <div data-slot="corner" data-part="search" className="relative flex h-9 items-center rounded-[calc(var(--r)-var(--gap))] bg-wash pointer-coarse:h-11">
        <span className="grid w-14 shrink-0 place-items-center text-dim"><Search size={15} /></span>
        <input ref={input} type="text" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && address && onAdd) { e.preventDefault(); onAdd(address); setQuery("") } }} placeholder={onAdd ? "Find or paste an address" : "Find an app"} aria-label={onAdd ? "Find an app, or paste the address of an MCP server" : "Find an app"} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
          className="h-full min-w-0 flex-1 bg-transparent pl-[2px] text-ellipsis text-ink outline-none placeholder:text-dim pointer-coarse:text-base" />
        {query && <button type="button" aria-label="Clear" onClick={() => { setQuery(""); input.current?.focus() }} className="mr-1 grid size-7 shrink-0 place-items-center rounded-[8px] text-dim hover:bg-wash hover:text-ink pointer-coarse:size-10"><Close size={12} /></button>}
      </div>
    </div>
  )
}

export function ConnectorsList() {
  const { groups, query, setQuery, address, onAdd, icons, connectors } = useConnectors(), Web = icons.icons.web
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (query) list.current!.scrollTop = 0 }, [query])
  return (
    <div ref={list} data-part="list" className="relative min-h-0 flex-1 fade-more overflow-y-auto hold-scroll px-(--gap) pb-(--gap) [scrollbar-width:none]">
      {address && onAdd ? (
        <Line mark={<Web size={18} />} name={new URL(address).host} says="Your own server" end={<Do onClick={() => { onAdd(address); setQuery("") }}>Connect</Do>} />
      ) : !groups.length && <p role="status" className="px-2.5 py-2 leading-5 text-pretty text-soft">{/^https?:/i.test(query.trim()) && onAdd ? "Use an address that starts with https, or one on this computer." : !connectors.length ? "Nothing to connect yet." : `Nothing called “${query.trim()}”.${onAdd ? " If you know its address, paste it above." : ""}`}</p>}
      {groups.map((g) => (
        <div key={g.id} role="group" aria-label={g.name}>
          <h3 className="fade-under sticky top-0 z-20 flex h-8 items-center bg-(--ground) px-2.5 text-[13px] text-soft">{g.name}</h3>
          <ul>{g.rows.map((c) => <Row key={c.id} c={c} />)}</ul>
        </div>
      ))}
    </div>
  )
}

const Do = ({ onClick, label, children }: { onClick: () => void; label?: string; children: ReactNode }) => (
  <button type="button" aria-label={label} onClick={onClick} className="relative h-8 rounded-[max(6px,calc(var(--r)-var(--gap)-4px))] bg-wash px-3 text-[13px] font-medium whitespace-nowrap hover:bg-edge pointer-coarse:after:absolute pointer-coarse:after:-inset-y-1.5 pointer-coarse:after:inset-x-0">{children}</button>
)

/** A mark, a name, what matters about it now, and one thing to press. */
function Line({ mark, name, says, end, busy, open, onOpen, controls, part }: { mark: ReactNode; name: string; says: ReactNode; end: ReactNode; busy?: boolean; open?: boolean; onOpen?: () => void; controls?: string; part?: string }) {
  const { motion } = useConnectors()
  return (
    <div data-slot="row" className="lit-row relative flex h-14 items-center gap-3 rounded-[max(6px,calc(var(--r)-var(--gap)))] px-2.5 has-[>button:hover]:bg-wash">
      {onOpen && <button type="button" aria-expanded={open} aria-controls={open ? controls : undefined} data-slot="press" aria-label={`What ${name} may do`} onClick={onOpen} className="absolute inset-0 rounded-[inherit]" />}
      <span className="pointer-events-none relative grid size-9 shrink-0 place-items-center rounded-[10px] bg-wash">
        {mark}
        {/* A plug feeling for its socket: two prongs reach out, find nothing yet, and try again. */}
        {busy && <span aria-hidden data-slot="prongs" className="absolute inset-y-0 start-full grid w-2 content-center overflow-clip"><span className="grid gap-2 rtl:-scale-x-100">{[0, 1].map((i) => <span key={i} className={`h-[3px] w-[7px] rounded-e-full bg-hot ${motion.heat ? "[animation:w-plug_1.1s_var(--ease-out)_infinite] motion-reduce:animate-none" : ""}`} />)}</span></span>}
      </span>
      <span className="pointer-events-none min-w-0 flex-1 leading-[18px]"><span data-slot="col" className="block truncate font-medium">{name}</span><span data-part={part} className="line-clamp-2 w-fit max-w-full text-[13px] text-pretty text-soft @max-[360px]/connectors:leading-4">{says}</span></span>
      <span className="relative flex shrink-0 items-center">{end}</span>
    </div>
  )
}

function Row({ c }: { c: Connector }) {
  const { onChange, onConnect, onCancel, onDisconnect, shown, show, logos, icons, motion, id } = useConnectors()
  const all = c.abilities ?? [], open = shown === c.id && all.length > 0, asks = all.filter((a) => mayOf(a) === "ask").length, alone = all.filter((a) => mayOf(a) === "always")
  const Trouble = icons.icons.trouble
  const says: Record<Connector["state"], ReactNode> = {
    on: !all.length ? "On in this chat" : asks ? `Asks before ${asks} ${asks > 1 ? "things" : "thing"}` : alone.some((a) => a.changes) ? "Changes things without asking" : alone.length ? "Only looks things up" : "May do nothing",
    off: "Off in this chat", ready: c.does, joining: <span className="text-hot-ink">Finish in your browser</span>,
    failed: c.trouble ?? "That didn’t work. Nothing was shared.", expired: c.trouble ?? "Signed out. Your choices are kept.",
  }
  const connect = (word: string) => onConnect && <Do label={`${word} ${c.name}`} onClick={() => onConnect(c)}>{word}</Do>
  const end = c.state === "on" || c.state === "off" ? <Toggle on={c.state === "on"} set={(on) => onChange({ ...c, state: on ? "on" : "off" })} name={c.name} />
    : c.state === "joining" ? onCancel && <Do label={`Cancel ${c.name}`} onClick={() => onCancel(c)}>Cancel</Do>
    : connect(c.state === "ready" ? "Connect" : c.state === "failed" ? "Try again" : "Sign in")
  const set = (which: Ability[], may: May) => onChange({ ...c, abilities: all.map((a) => (which.includes(a) ? { ...a, may } : a)) })
  return (
    <li data-connector={c.id} data-state={c.state}>
      <Line name={c.name} says={<>{(c.state === "failed" || c.state === "expired") && <span className="mr-1.5 inline-block translate-y-0.5 text-ink"><Trouble size={13} /></span>}{says[c.state]}</>} part={c.state === "on" ? "says" : undefined} end={end} busy={c.state === "joining"} open={open} onOpen={all.length ? () => show(open ? null : c.id) : undefined} controls={`${id}-${c.id}`}
        mark={<span className={c.state === "off" || c.state === "expired" ? "block text-soft opacity-60 grayscale" : ""}><ConnectorMark id={c.id} name={c.name} logos={logos} /></span>} />
      {open && (
        <div id={`${id}-${c.id}`} data-part="may" className={`mr-0.5 mb-2 ml-[27px] border-l border-edge pl-[21px] @max-[340px]/connectors:ml-0 @max-[340px]/connectors:border-0 @max-[340px]/connectors:pl-2.5 ${motion.unfold ? "animate-swap" : ""}`}>
          {[["Looks things up", all.filter((a) => !a.changes)] as const, ["Changes things", all.filter((a) => a.changes)] as const].filter(([, some]) => some.length).map(([name, some]) => {
            const says = new Set(some.map(mayOf))
            return (
              <div key={name} role="group" aria-label={name}>
                <Rule name={name} head may={says.size === 1 ? [...says][0] : undefined} set={(m) => set(some, m)} />
                {some.map((a) => <Rule key={a.id} name={a.name} may={mayOf(a)} set={(m) => set([a], m)} />)}
              </div>
            )
          })}
          {(c.account || onDisconnect) && mine(c) && (
            <p className="flex h-9 items-center gap-3 text-[13px] text-dim pointer-coarse:h-11"><span className="min-w-0 flex-1 truncate">{c.account}</span>
              {onDisconnect && <button type="button" onClick={() => onDisconnect(c)} className="h-full rounded-[8px] px-2 font-medium text-soft hover:text-ink">Disconnect</button>}</p>
          )}
        </div>
      )}
    </li>
  )
}

const MAY: Record<May, { icon: IconName; says: string }> = { always: { icon: "done", says: "Always" }, ask: { icon: "guard", says: "Asks" }, never: { icon: "close", says: "Never" } }

/** One thing it can do, and whether it may. The heading sets the whole group at once. */
function Rule({ name, may, set, head }: { name: string; may?: May; set: (m: May) => void; head?: boolean }) {
  const { icons } = useConnectors(), id = useId()
  return (
    <div role="radiogroup" aria-labelledby={id} className={`flex h-9 items-center gap-1 pointer-coarse:h-11 ${head ? "text-[13px] text-soft" : ""}`}
      onKeyDown={(e) => {
        const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], keys = Object.keys(MAY) as May[]
        if (!by) return
        e.preventDefault()
        const next = keys[(Math.max(0, keys.indexOf(may!)) + by + 3) % 3]
        set(next)
        e.currentTarget.querySelector<HTMLElement>(`[data-may=${next}]`)?.focus()
      }}>
      {/* The word for what is chosen, always in one place, so the three icons never have to be guessed. Under the name where it is narrow. */}
      <span className="flex min-w-0 flex-1 items-baseline gap-1 @max-[340px]/connectors:flex-col @max-[340px]/connectors:items-start @max-[340px]/connectors:gap-0 @max-[340px]/connectors:leading-4">
      <span id={id} className="min-w-0 flex-1 truncate @max-[340px]/connectors:max-w-full" title={name}>{name}</span>
      <span aria-hidden className="shrink-0 text-[13px] text-dim @max-[340px]/connectors:text-[12px] @max-[340px]/connectors:leading-[14px]">{may ? MAY[may].says : "Mixed"}</span>
      </span>
      <span className="ml-1 flex shrink-0 @max-[340px]/connectors:ml-0">{(Object.keys(MAY) as May[]).map((m, i) => {
        const Icon = icons.icons[MAY[m].icon]
        return <button key={m} type="button" role="radio" data-may={m} aria-checked={may === m} aria-label={MAY[m].says} title={MAY[m].says} tabIndex={may === m || (!may && !i) ? 0 : -1} onClick={() => set(m)}
          className="group grid h-9 w-8 place-items-center text-dim outline-none hover:text-soft aria-checked:text-ink pointer-coarse:h-11 pointer-coarse:w-9 @max-[240px]/connectors:w-8!"><span className="grid h-7 w-8 place-items-center rounded-[8px] group-focus-visible:outline-2 group-focus-visible:-outline-offset-2 group-focus-visible:outline-ink group-aria-checked:bg-wash"><Icon size={14} /></span></button>
      })}</span>
    </div>
  )
}

function Toggle({ on, set, name }: { on: boolean; set: (on: boolean) => void; name: string }) {
  return (
    <button type="button" role="switch" data-part={on ? "switch" : undefined} aria-checked={on} aria-label={`Use ${name} in this chat`} onClick={() => set(!on)} className="group relative -mr-1 grid h-9 w-11 place-items-center rounded-[10px] pointer-coarse:h-11">
      <span className="relative h-5 w-[34px] rounded-full bg-dim/70 transition-colors duration-200 group-aria-checked:bg-ink"><span className="absolute top-0.5 left-0.5 size-4 rounded-full bg-white transition-[translate] duration-200 ease-out group-aria-checked:translate-x-3.5 group-aria-checked:bg-page" /></span>
    </button>
  )
}

export type ConnectorsProps = Omit<ConnectorsPanelProps, "children"> & { className?: string; /** Open it from somewhere else, such as a menu. */ open?: boolean; onOpen?: (open: boolean) => void }

/** The button: whose marks are on in this chat. Opens the panel. */
export function Connectors({ className, open: given, onOpen, ...props }: ConnectorsProps) {
  const [own, setOwn] = useState(false), open = given ?? own, set = (o: boolean) => { setOwn(o); onOpen?.(o) }
  const root = useRef<HTMLSpanElement>(null), button = useRef<HTMLButtonElement>(null)
  const { icons = "dots", connectors, logos } = props, Branch = (typeof icons === "string" ? iconSets[icons] : icons).icons.branch
  const on = connectors.filter((c) => c.state === "on"), few = on.slice(0, 3)
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => { if (!root.current?.contains(e.target as Node)) set(false) }
    addEventListener("pointerdown", away)
    return () => removeEventListener("pointerdown", away)
  })
  return (
    <span ref={root} className="contents" onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) set(false) }}>
      <button ref={button} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={on.length ? `Connectors: ${on.map((c) => c.name).join(", ")}` : "Connectors"} title={on.map((c) => c.name).join(", ") || "Connectors"} onClick={() => set(!open)}
        className={className ?? "flex h-9 shrink-0 items-center gap-2 rounded-[10px] px-2.5 text-sm font-medium text-ink hover:bg-wash aria-expanded:bg-wash pointer-coarse:h-11"}>
        {few.length ? few.map((c) => <ConnectorMark key={c.id} id={c.id} name={c.name} size={15} logos={logos} />) : <Branch size={16} />}
        {on.length > 3 && <span className="text-[13px] tabular-nums">+{on.length - 3}</span>}
      </button>
      {open && <Docked {...props} anchor={() => button.current?.getBoundingClientRect()} leave={() => { set(false); button.current?.focus() }} />}
    </span>
  )
}

function Docked({ anchor, leave, ...props }: ConnectorsPanelProps & { anchor: () => DOMRect | undefined; leave: () => void }) {
  const { box, style } = useDock(anchor, "start", 440)
  return <Panel {...props} docked={style} dock={box} leave={leave} />
}
