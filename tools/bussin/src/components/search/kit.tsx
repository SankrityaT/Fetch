"use client"

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react"
import { iconSets, type IconName, type IconSet } from "@/components/icons"
import { pull } from "./pull"
import { answer, type Answer } from "./answers"
import { hitOf, lazyIndex, type Hit, type Needle } from "./find"
import type { Act, Asks, Filter, Late, Level, Motion, SearchProps, Thing } from "./types"
import taste from "./search.taste.json"

export const ALL: Motion = { drawer: true, leaf: true, glide: true, look: true, pull: true, work: true }
/** A card in the drawer. Each has a name of its own, so one that stays is known to be the same. */
export type Line =
  | { is: "head"; id: string; name: string; icon?: IconName; count?: number }
  | { is: "thing"; id: string; hit: Hit; why?: string }
  | { is: "more"; id: string; kind: string; name: string; n: number }
  | { is: "answer"; id: string; answer: Answer }
  | { is: "none"; id: string; says: string; note?: string }
  | { is: "drop"; id: string; filter: Filter | null; n: number }
  | { is: "late"; id: string; late: Late }
  | { is: "do"; id: string; asks: Asks; text: string; wrong?: string }
  | { is: "back"; id: string; name: string }
  | { is: "look"; id: string; hit: Hit }
export const picks = (l: Line) => l.is === "thing" || l.is === "look" || l.is === "more" || l.is === "answer" || l.is === "drop" || l.is === "do" || l.is === "back" || (l.is === "late" && l.late.state !== "looking" && l.late.state !== "here" && !!l.late.retry)
export const ASK = "ask"

const SOME = 4, MANY = 12, STEP = 20, QUESTION = /\?\s*$|^(how|why|what|when|where|who|which|can|could|should|does|do|is|are)\b.*\s.*\s/i
const none = () => {}
export const apple = () => typeof navigator !== "undefined" && /Mac|iP(hone|ad|od)/.test(navigator.platform)
const TYPING = /(?:^|\s)in:\S*$/i
/** Whether these keys were pressed: "mod+shift+M". */
export const isKeys = (e: { key: string; code?: string; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }, keys: string) => {
  const k = keys.toLowerCase().split("+"), last = k.at(-1)!, cmd = apple() ? e.metaKey : e.ctrlKey
  return cmd === k.includes("mod") && e.shiftKey === k.includes("shift") && e.altKey === k.includes("alt") && (e.key.toLowerCase() === last || e.code === `Key${last.toUpperCase()}`)
}

/** Everything a search knows, whatever it is drawn as. */
type Own = SearchProps & { /** Left out, it knows by itself. */ open?: boolean; onOpenChange?: (open: boolean) => void }
function useKit(props: Own) {
  const { things, kinds, filters, shelves, late, onQuery, onOpen, onAsk, agent = { name: "the agent" }, voice, hint = "Search", answers = true, today, finish = "compact", icons: set = "dots", motion, material = "solid", clear = 0.25 } = props
  const [query, setQuery] = useState(props.start?.query ?? ""), [on, setOn] = useState<string[]>(props.start?.on ?? []), [path, setPath] = useState<{ level?: Level; asks?: Asks; was: { query: string; on: string[] } }[]>([]), [wants, setWants] = useState<string | null>(null), [extra, setExtra] = useState<Record<string, number>>({}), [peek, setPeek] = useState<string | null>(null), [said, setSaid] = useState<Record<string, string>>({}), [mine, setMine] = useState(false), [wide, setWide] = useState(false), [keyed, setKeyed] = useState(0)
  const latest = useRef(props), open = props.open ?? mine, uid = useId(), setOpen = useCallback((o: boolean) => { setMine(o); latest.current.onOpenChange?.(o) }, [])
  const field = useRef<HTMLInputElement>(null), icons: IconSet = typeof set === "string" ? iconSets[set] : set, moves = { ...ALL, ...motion }
  useEffect(() => { latest.current = props })
  const here = path.at(-1), level = here?.level, asks = here?.asks, look = taste.finishes[finish]
  const index = useMemo(() => lazyIndex(things, filters), [things, filters]), inner = useMemo(() => (level ? lazyIndex(level.things) : null), [level])
  // Thousands of things take a moment to read. That happens a few milliseconds at a time while the page rests, so the first opening is as quick as the tenth.
  useEffect(() => {
    let id = 0
    const idle = typeof requestIdleCallback === "function", next = () => { id = idle ? requestIdleCallback(bit) : window.setTimeout(bit, 60) }
    const bit = (d?: IdleDeadline) => { if (!index.warm(Math.min(6, Math.max(1, d?.timeRemaining() ?? 4)))) next() }
    next()
    return () => { if (idle) cancelIdleCallback(id); else clearTimeout(id) }
  }, [index])

  // Spoken words are typed words.
  const talking = !!voice?.on, heard = talking ? `${voice!.said} ${voice!.guess}`.trim() : ""
  const talked = useRef(false)
  useEffect(() => { if (talking) { talked.current = true; if (heard) { setQuery(heard); setWants(null) } } else if (talked.current) { talked.current = false; if (voice?.said) setQuery(voice.said.replace(/[.。]$/, "")) } }, [talking, heard, voice?.said])

  const key = `${query}|${on}|${path.length}`, order = useRef<{ key: string; ids: string[] }>({ key: "", ids: [] })
  const arrived = late?.filter((l) => l.state === "here").map((l) => l.id).join()
  if (order.current.key !== key) order.current = { key, ids: [] }
  for (const l of late ?? []) if (l.state === "here" && !order.current.ids.includes(l.id)) order.current.ids.push(l.id)

  const { lines, counts, total, found } = useMemo(() => {
    if (!open) return { lines: [] as Line[], counts: {} as Record<string, number>, total: 0, found: true }
    const lines: Line[] = [], /* "in:des" is on its way to be a filter, so it isn't looked for as a word. */ trimmed = (filters && !level && !asks ? query.replace(TYPING, "") : query).trim(), hit = (t: Thing, needles: Needle[] = []) => hitOf(t, 0, needles)
    const bunch = (id: string, name: string, icon: IconName | undefined, hits: Hit[], total: number, kind: string) => {
      // One is asked for beyond those that are shown. If it is the only one left it is shown too: a line that says 1 more is as tall.
      if (total > hits.length) hits = hits.slice(0, -1)
      lines.push({ is: "head", id: `h:${id}`, name, icon, count: total }, ...hits.map((h): Line => ({ is: "thing", id: `t:${h.thing.id}`, hit: h })))
      if (total > hits.length) lines.push({ is: "more", id: `m:${id}`, kind, name, n: total - hits.length })
    }
    if (asks) { const wrong = trimmed ? asks.wrong?.(trimmed) : undefined; return { lines: [{ is: "do", id: "do", asks, text: trimmed, wrong } as Line], counts: {} as Record<string, number>, total: 1, found: true } }
    if (inner && level) {
      const r = inner.find(trimmed, { most: (k) => MANY + 1 + (extra[k] ?? 0) })
      for (const b of r.bunches) bunch(`${level.id}:${b.kind}`, kinds.find((k) => k.id === b.kind)?.name ?? b.kind, undefined, b.hits, b.total, b.kind)
      if (!r.total) { lines.push({ is: "none", id: "none", says: "Nothing found here", note: "Nearest:" }); for (const h of inner.near(trimmed)) lines.push({ is: "thing", id: `t:${h.thing.id}`, hit: h }) }
      return { lines, counts: {}, total: r.total, found: r.total > 0 }
    }
    const said = answers && trimmed ? answer(trimmed, today?.() ?? new Date()) : null
    if (said) lines.push({ is: "answer", id: "answer", answer: said })
    const some = index.find(trimmed, { filters: on, most: (k) => (kinds.find((x) => x.id === k)?.most ?? SOME) + 1 + (extra[k] ?? 0) })
    // With one kind left there is nobody to leave room for.
    const r = some.bunches.length === 1 && (trimmed || on.length) ? index.find(trimmed, { filters: on, most: (k) => MANY + 1 + (extra[k] ?? 0) }) : some, bare = said && !/\p{L}/u.test(trimmed)
    // Numbers that make a sum aren't something to look for.
    if (bare) return { lines, counts: {}, total: 1, found: true }
    if (!trimmed && !on.length) {
      for (const s of shelves ?? []) {
        const all = s.things.flatMap(({ id, why }) => { const t = index.get(id); return t ? [{ t, why }] : [] })
        if (all.length) lines.push({ is: "head", id: `s:${s.id}`, name: s.name }, ...all.map(({ t, why }): Line => ({ is: "thing", id: `t:${t.id}`, hit: hit(t), why })))
      }
      if (shelves?.length) return { lines, counts: r.counts, total: r.total, found: true }
    }
    for (const b of r.bunches) { const k = kinds.find((x) => x.id === b.kind); bunch(b.kind, k?.name ?? b.kind, k?.icon, b.hits, b.total, b.kind) }
    // What comes late comes in at the end, so nothing above it moves.
    let sum = r.total
    const counts = { ...r.counts }, known = new Set(lines.flatMap((l) => (l.is === "thing" ? [l.hit.thing.id] : []))), mine = (filters ?? []).filter((f) => on.includes(f.id)), facets = [...new Set(mine.map((f) => f.facet))], passes = (t: Thing, but?: string) => facets.every((f) => f === but || mine.some((x) => x.facet === f && x.is(t)))
    if (trimmed) for (const l of [...order.current.ids.flatMap((id) => late?.find((x) => x.id === id && x.state === "here") ?? []), ...(late ?? []).filter((l) => l.state !== "here")]) {
      if (l.state !== "here") { lines.push({ is: "late", id: `l:${l.id}`, late: l }); continue }
      const all = (l.things ?? []).filter((t) => !known.has(t.id)), fit = all.filter((t) => passes(t)), n = SOME + (extra[l.id] ?? 0)
      for (const f of filters ?? []) counts[f.id] += all.filter((t) => f.is(t) && passes(t, f.facet)).length
      if (fit.length) bunch(`late:${l.id}`, l.name, l.icon, fit.slice(0, n + 1).map((t) => hit(t, r.needles)), fit.length, l.id)
      sum += fit.length
    }
    const waits = trimmed && late?.some((l) => l.state === "looking")
    if (!sum && !said && !waits) {
      const some: Line[] = []
      // One filter less, if that helps.
      for (const id of on) { const n = index.find(trimmed, { filters: on.filter((x) => x !== id) }).total; if (n) some.push({ is: "drop", id: `d:${id}`, filter: filters!.find((f) => f.id === id)!, n }) }
      if (!some.length && on.length > 1) { const n = index.find(trimmed).total; if (n) some.push({ is: "drop", id: "d:all", filter: null, n }) }
      const asks = QUESTION.test(trimmed) && !!onAsk, near = trimmed && !some.length && !asks ? index.near(trimmed) : []
      lines.unshift({ is: "none", id: "none", says: trimmed ? `Nothing found${on.length ? " here" : ""}` : on.length ? "Nothing fits all of these" : "Nothing here yet", note: asks ? `${agent.name} can answer questions` : near.length ? "Nearest:" : undefined }, ...some, ...near.map((h): Line => ({ is: "thing", id: `t:${h.thing.id}`, hit: h })))
    }
    return { lines, counts, total: sum, found: sum > 0 || !!said }
    // `arrived` stands for the order things came in, which is kept in a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query, on, asks, inner, level, index, shelves, late, extra, kinds, filters, answers, today, arrived, !!onAsk, agent.name])

  const thingOf = (id: string | null) => { const l = lines.find((x) => x.id === id); return l?.is === "thing" ? l.hit : null }
  const shown: Line[] = useMemo(() => { const h = peek && lines.find((l) => l.id === peek); return h && h.is === "thing" ? [{ is: "back", id: "back", name: h.hit.thing.name }, { is: "look", id: `look:${peek}`, hit: h.hit }] : lines }, [lines, peek])
  const ids = useMemo(() => [...shown.filter(picks).map((l) => l.id), ...(onAsk && !asks ? [ASK] : [])], [shown, onAsk, asks])
  const first = !found && !asks && query.trim() && onAsk ? ASK : ids[0] ?? null, lit = wants && ids.includes(wants) ? wants : first, line = shown.find((l) => l.id === lit) ?? null, seen = line?.is === "look" ? line.hit : thingOf(lit) ?? (line?.is === "back" ? thingOf(peek) : null)

  /** A filter that is being typed: "desert", or "in:desert". Tab makes it a token. */
  const offer = useMemo(() => {
    if (level || asks || !filters) return null
    const w = /(?:^|\s)(?:in:)?([\p{L}\d]{2,}(?: [\p{L}\d]+)?)$/iu.exec(query)?.[1]?.toLowerCase(), sure = /(?:^|\s)in:\S+$/i.test(query)
    if (!w || (!sure && w.length < 3)) return null
    const f = filters.find((f) => !on.includes(f.id) && (f.name.toLowerCase().startsWith(w) || (f.words ?? "").toLowerCase().split(" ").some((x) => x.startsWith(w))))
    if (!f) return null
    const rest = query.slice(0, query.length - (/(?:in:)?[\p{L}\d]{2,}(?: [\p{L}\d]+)?$/iu.exec(query)?.[0].length ?? 0)), n = index.find(rest, { filters: [...on.filter((id) => filters.find((x) => x.id === id)?.facet !== f.facet), f.id] }).total
    return n ? { filter: f, n, rest } : null
  }, [query, on, filters, level, asks, index])

  const tell = useRef(onQuery)
  useEffect(() => { tell.current = onQuery })
  useEffect(() => { if (open && !level && !asks) tell.current?.((filters ? query.replace(TYPING, "") : query).trim(), on) }, [query, on, open, level, asks, filters])
  useEffect(() => { if (!open && voice?.on) voice.stop() }, [open, voice])

  const type = (q: string) => { setQuery(q); setWants(null); setExtra({}); setPeek(null) }
  const clean = () => { type(""); setOn([]); setPath([]); setSaid({}) }
  /** It is clean again at once. What was found stays drawn while the drawer goes back. */
  const close = (done?: boolean) => { finished.current = !!done; setOpen(false); clean() }
  const finished = useRef(false)
  const flip = (id: string) => { setOn((all) => (all.includes(id) ? all.filter((x) => x !== id) : [...all, id])); setWants(null); setExtra({}); setPeek(null) }
  const take = () => { if (!offer) return false; const f = offer.filter.id; type(offer.rest.trimEnd() ? `${offer.rest.trimEnd()} ` : ""); setOn((all) => [...all, f]); return true }
  const deeper = (to: { level?: Level; asks?: Asks }) => { setPath((p) => [...p, { ...to, was: { query, on } }]); type("") }
  const back = () => { const w = path.at(-1)?.was; setPath((p) => p.slice(0, -1)); type(w?.query ?? ""); if (w) setOn(w.on) }
  const actsOf = (t: Thing): Act[] => {
    if (t.into) return [{ id: "into", name: t.name, icon: "next", go: none, stays: true }]
    if (t.asks) return [{ id: "asks", name: t.name, icon: "edit", go: none, stays: true }]
    const own = t.acts ?? kinds.find((k) => k.id === t.kind)?.acts ?? []
    return onOpen ? [{ id: "open", name: "Open", icon: "next", go: onOpen }, ...own] : own
  }
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  useEffect(() => { const t = timers.current; return () => Object.values(t).forEach(clearTimeout) }, [])
  const act = (t: Thing, i = 0) => {
    if (level && !t.into && !t.asks) { level.pick(t); return close(true) }
    if (t.into) return deeper({ level: typeof t.into === "function" ? t.into() : t.into })
    if (t.asks) return deeper({ asks: t.asks })
    const a = actsOf(t)[i]
    if (!a) return
    const card = field.current?.closest("[data-search]"), row = card?.querySelector(`[data-line="${CSS.escape(`t:${t.id}`)}"] [data-slot=lead]`)
    const land = a.id === "open" && moves.pull ? pull(peek || !row ? card?.querySelector("[data-part=large] > *") : row, t.id) : none
    a.go(t); land()
    if (!a.stays) return close(true)
    if (a.done) { setSaid((s) => ({ ...s, [t.id]: a.done! })); clearTimeout(timers.current[t.id]); timers.current[t.id] = setTimeout(() => setSaid(({ [t.id]: _, ...rest }) => rest), 2200) }
  }
  const ask = () => { if (!onAsk) return; onAsk(query.trim()); close(true) }
  const press = (id: string | null, second = false) => {
    if (id === ASK) return ask()
    const l = shown.find((x) => x.id === id)
    if (!l) return
    if (l.is === "thing" || l.is === "look") { if (second && actsOf(l.hit.thing).length < 2) return ask(); return act(l.hit.thing, second ? 1 : 0) }
    if (l.is === "more") { const from = lines.findIndex((x) => x.id === l.id), before = lines[from - 1]; setExtra((e) => ({ ...e, [l.kind]: (e[l.kind] ?? 0) + STEP })); return setWants(before?.id ?? null) }
    if (l.is === "answer") { void navigator.clipboard?.writeText(l.answer.copy).catch(none); setSaid((s) => ({ ...s, answer: "Copied" })); clearTimeout(timers.current.answer); timers.current.answer = setTimeout(() => setSaid(({ answer: _, ...rest }) => rest), 1800); return }
    if (l.is === "drop") return l.filter ? flip(l.filter.id) : setOn([])
    if (l.is === "late") return l.late.retry?.()
    if (l.is === "back") { setPeek(null); return setWants(peek) }
    if (l.is === "do") { if (!l.text || l.wrong) return; l.asks.go(l.text); return close(true) }
  }
  const go = (id: string | null) => { setWants(id); setKeyed((n) => n + 1) }
  const move = (by: number) => { if (!ids.length) return; const i = lit ? ids.indexOf(lit) : -1; go(ids[by === 1 || by === -1 ? (i + by + ids.length) % ids.length : Math.max(0, Math.min(ids.length - 1, i + by))]) }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // While letters are being put together (Japanese, Chinese, Korean) the keys belong to that.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    const el = e.currentTarget, k = e.key, mod = e.metaKey || e.ctrlKey, plain = !mod && !e.altKey && !e.shiftKey, rtl = getComputedStyle(el).direction === "rtl", start = el.selectionStart === 0 && el.selectionEnd === 0, end = el.selectionStart === el.value.length && el.selectionEnd === el.value.length
    const stop = () => { e.preventDefault(); e.stopPropagation() }
    if (k === "Escape") {
      if (!open) return
      stop()
      if (talking) return voice!.stop()
      if (peek) { setPeek(null); return go(peek) }
      if (query || (on.length && !path.length)) { type(""); if (!path.length) setOn([]); return }
      if (path.length) return back()
      return close()
    }
    if (k === "ArrowDown" || k === "ArrowUp") { if (e.altKey || e.shiftKey) return; stop(); if (!open) return setOpen(true); return move(k === "ArrowDown" ? 1 : -1) }
    if (!open && k.length === 1 && !mod) setOpen(true)
    if (!open) { if (k === "Enter") { stop(); setOpen(true) } return }
    if (k === "PageDown" || k === "PageUp") { stop(); return move(k === "PageDown" ? 5 : -5) }
    if (k === "Home" && plain && lit !== ids[0]) { stop(); return go(ids[0]) }
    if (k === "End" && plain && end && lit !== ids.at(-1)) { stop(); return go(ids.at(-1)!) }
    if (k === "Enter") { stop(); if (e.repeat) return; if (e.shiftKey && onAsk && !asks) return ask(); return press(lit, mod) }
    if (k === "Tab" && plain && offer) { stop(); return void take() }
    if (k === (rtl ? "ArrowLeft" : "ArrowRight") && plain && end && !asks) {
      if (seen && !peek && seen.thing.into) { stop(); return act(seen.thing) }
      if (seen && !peek && !wide && !level) { stop(); setPeek(lit); return setWants(`look:${lit}`) }
    }
    if (k === (rtl ? "ArrowRight" : "ArrowLeft") && plain && start) { if (peek) { stop(); setPeek(null); return go(peek) } if (path.length && !query) { stop(); return back() } }
    // One press, one token. Held down to clear the words, it stops at the first token.
    if (k === "Backspace" && start && !e.repeat) { if (on.length && !path.length) { stop(); return flip(on.at(-1)!) } if (path.length && !query) { stop(); return back() } }
    if (seen && !level) { const t = seen.thing, i = actsOf(t).findIndex((a) => a.keys && isKeys(e, a.keys)); if (i >= 0) { stop(); return act(t, i) } }
  }
  const onType = (q: string) => {
    if (!open) setOpen(true)
    // "in:desert " is a token as soon as the space is there.
    if (/\s$/.test(q) && /(?:^|\s)in:\S+$/i.test(query) && offer) return void take()
    type(q)
  }
  return {
    ...props, uid, /** What your app draws of a thing. `look` is how all of it looks. */ look_: props.look, agent, hint: here?.level?.hint ?? here?.asks?.hint ?? hint, index, query, on, path, level, asks, lines: shown, counts, total, found, lit, ids, seen, line, offer, open, setOpen, /** It was closed because someone found what they came for. */ finished, wide, setWide, peek, setPeek: (id: string | null) => { setPeek(id); setWants(id ? `look:${id}` : peek) }, said, key: `${key}|${peek ?? ""}`, keyed, field, icons, moves, finish, look, material, clear, talking,
    onKeyDown, onType, flip, take, back, clean, close, act, actsOf, ask, press, light: setWants,
  }
}
export type Kit = ReturnType<typeof useKit>
export const Context = createContext<Kit | null>(null)
export const useSearch = () => { const c = useContext(Context); if (!c) throw new Error("Put this in a Search, a SearchPalette or a SearchKit"); return c }
/** Knows everything and draws nothing. Put the parts in it in any order. */
export function SearchKit({ children, kit, ...props }: Own & { children: ReactNode; /** To reach it from outside. */ kit?: RefObject<Kit | null> }) {
  const k = useKit(props)
  useEffect(() => { if (kit) kit.current = k })
  return <Context value={k}>{children}</Context>
}
