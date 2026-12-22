"use client"

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { reveal } from "@/lib/sight"
import { isGroup, useKeys } from "./keys"
import { usePlace, type How } from "./place"
import { Part, Row, Sheet, useMenuLook, type RowState, type Seen } from "./rows"
import { Face, TOUCH, useOpen, usePress } from "./trigger"
import type { ContextProps, Group, Item, Items, MenuProps } from "./types"

const HOLD = 900, SAID = 1100
const groups = (items: Items): Group[] => {
  const out: Group[] = []
  for (const x of items) {
    if (isGroup(x)) out.push(x)
    else if (out.length && out.at(-1)!.group === "") out.at(-1)!.items.push(x)
    else out.push({ group: "", items: [x] })
  }
  return out
}
/** Room beside it, and a hand that can point. Else the next level takes the place of this one. */
const beside = () => matchMedia("(hover: hover) and (pointer: fine)").matches && innerWidth >= 640

type LevelProps = {
  label: string; items: Items; look: Seen; from: () => Element | { left: number; top: number; right: number; bottom: number } | null | undefined; how: How; right?: boolean
  out: boolean; onGone: () => void
  /** Done, or left: close everything. */
  onDone: (back?: boolean) => void
  /** Opened with the keyboard: its first line is lit. */ first?: boolean
  /** One level up. */
  onBack?: () => void
  head?: ReactNode; takes?: boolean
  still?: boolean; lit?: string; opened?: string; pose?: Record<string, RowState>; pick?: React.RefObject<((el: Element) => void) | null>
  parts?: Record<string, string>
}

/** One sheet of lines, and the next one beside it or in its place. */
export function Level({ label, items: all, look, from, how, right, out, onGone, onDone, onBack, head, takes = true, first, still, lit: lit0, opened, pose = {}, pick, parts = {} }: LevelProps) {
  const base = useId(), list = useRef<HTMLDivElement>(null)
  const { box, style } = usePlace(from, how, { right, still, ...(how === "beside" && { gap: look.pad + 5 }) })
  const [path, setPath] = useState<string[]>([]), [lit, setLit] = useState<string | null>(lit0 ?? null), [sub, setSub] = useState<{ id: string; takes: boolean } | null>(opened ? { id: opened, takes: false } : null), [states, setStates] = useState<Record<string, RowState>>(pose), [voice, setVoice] = useState("")
  const here = path.reduce<{ items: Items; name: string }>((a, id) => { const it = groups(a.items).flatMap((g) => g.items).find((i) => i.id === id); return it?.items ? { items: it.items, name: it.name } : a }, { items: all, name: label })
  const parted = groups(here.items), lines = parted.flatMap((g) => g.items), ids = [...(path.length ? ["back"] : []), ...lines.map((l) => l.id)], find = (id: string | null) => lines.find((l) => l.id === id)
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({}), last = useRef({ x: 0, y: 0 }), held = useRef<{ id: string; done: boolean } | null>(null), typed = useRef({ s: "", t: 0 }), alive = useRef(true), hinted = useRef<string | null>(null), subPick = useRef<((el: Element) => void) | null>(null), [going, setGoing] = useState<string[]>([]), [way, setWay] = useState(0)
  const later = (k: string, f: () => void, ms: number) => { clearTimeout(timers.current[k]); timers.current[k] = setTimeout(f, ms) }
  useEffect(() => { alive.current = true; const t = timers.current; return () => { alive.current = false; Object.values(t).forEach(clearTimeout) } }, [])
  const seen = style.visibility !== "hidden"
  useEffect(() => { if (seen && takes && !still && !out) box.current?.focus({ preventScroll: true }) }, [seen, takes, still, out, box])
  const start = useRef(first)
  useEffect(() => { start.current = first })
  useEffect(() => { if (!out && start.current) setLit((l) => l ?? ids[0] ?? null) }, [out]) // eslint-disable-line react-hooks/exhaustive-deps
  const tall = useRef(0)
  useLayoutEffect(() => {
    const el = list.current!, was = tall.current, now = el.offsetHeight
    tall.current = now
    if (way && was && Math.abs(was - now) > 1 && look.motion.swap && !matchMedia("(prefers-reduced-motion: reduce)").matches) el.animate([{ flex: "none", height: `${was}px` }, { flex: "none", height: `${now}px` }], { duration: 240, easing: "cubic-bezier(.2,.8,.2,1)" })
  }, [path, way, look.motion.swap])
  const state = (id: string, s: RowState | null) => setStates((all) => { const { [id]: _, ...rest } = all; return s ? { ...rest, [id]: s } : rest })
  const say = (words: string) => { setVoice(""); requestAnimationFrame(() => setVoice(words)) }

  /** The further level goes back into its line. */
  const shut = () => { if (sub) setGoing((g) => [...g.filter((x) => x !== sub.id), sub.id]); setSub(null) }
  const light = (id: string | null, keys = false) => { setLit(id); if (sub && sub.id !== id) shut(); if (keys && id) reveal(list.current?.querySelector(`[data-id="${CSS.escape(id)}"]`)) }
  const into = (id: string, keys: boolean) => {
    if (still) return
    if (beside()) { setLit(id); setSub({ id, takes: keys }); setGoing((g) => g.filter((x) => x !== id)) } else { setWay(1); setPath((p) => [...p, id]); setLit(null); setSub(null); if (keys) requestAnimationFrame(() => setLit("back")) }
  }
  const up = () => { const id = path.at(-1)!; setWay(-1); setPath((p) => p.slice(0, -1)); setLit(id) }
  const act = async (id: string, sure = false, keys = false) => {
    if (id === "back") return up()
    const it = find(id), s = states[id]
    if (!it || it.off || s?.busy || (s?.says && !s.failed && s.heat === undefined) || still) return
    if (it.items) return into(id, keys)
    if (it.hold && !sure) {
      hinted.current = id
      state(id, { says: it.hold, heat: 0 }); say(`${it.hold}. Press again to do it.`)
      return later(`hint${id}`, () => { hinted.current = null; state(id, null) }, 2400)
    }
    if (it.on !== undefined) return void it.go?.()
    let r: unknown
    try {
      r = it.go?.()
      if (r && typeof (r as Promise<unknown>).then === "function") { state(id, { busy: true }); r = await r }
    } catch { r = false }
    if (!alive.current) return
    if (r === false) { state(id, { says: "Didn't work. Try again", failed: true }); return say(`${it.name} didn't work`) }
    if (!it.said) { state(id, null); return onDone() }
    state(id, { says: it.said }); say(it.said)
    later("said", () => onDone(), SAID)
  }
  const grab = (id: string) => {
    const it = find(id)
    if (!it?.hold || it.off || states[id]?.busy || still) return
    clearTimeout(timers.current[`hint${id}`])
    held.current = { id, done: false }
    state(id, { says: it.hold, heat: HOLD, filling: false })
    requestAnimationFrame(() => requestAnimationFrame(() => { if (held.current?.id === id) state(id, { says: it.hold, heat: HOLD, filling: true }) }))
    later("hold", () => { if (held.current?.id === id) { held.current.done = true; void act(id, true) } }, HOLD)
  }
  const letGo = () => { const h = held.current; held.current = null; clearTimeout(timers.current.hold); if (h && !h.done) void act(h.id) }

  const rowOf = (t: EventTarget | null) => { const r = (t as Element | null)?.closest?.("[data-slot=row]"); return r && list.current?.contains(r) ? (r as HTMLElement).dataset.id! : null }
  useEffect(() => { if (pick) pick.current = (el) => { const id = rowOf(el); if (id) void act(id); else subPick.current?.(el) } })
  const move = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || out || still || held.current) return
    const id = rowOf(e.target), p = { x: e.clientX, y: e.clientY }, was = last.current
    if (p.x === was.x && p.y === was.y) return
    last.current = p
    if (id === lit) return clearTimeout(timers.current.turn)
    if (sub && id !== sub.id) {
      // On the way to the next sheet the hand crosses other lines. As long as it is heading there, they wait.
      const s = box.current?.querySelector("[data-panel]:not([data-out])")?.getBoundingClientRect()
      if (s) {
        const near = s.left > was.x ? s.left : s.right, dx = near - was.x, slope = (y: number) => (y - was.y) / Math.abs(dx || 1), ahead = (p.x - was.x) * Math.sign(dx)
        const go = ahead > 0 && (p.y - was.y) / ahead >= slope(s.top - 12) && (p.y - was.y) / ahead <= slope(s.bottom + 12)
        if (go) return later("turn", () => { if (box.current?.querySelector("[data-panel]:hover")) return; const el = document.elementFromPoint(last.current.x, last.current.y); if (el?.closest("[data-panel]") === box.current) light(rowOf(el)) }, 300)
      }
    }
    clearTimeout(timers.current.turn); clearTimeout(timers.current.open)
    light(id)
    const it = find(id)
    if (it?.items && !it.off && beside()) later("open", () => { setGoing((g) => g.filter((x) => x !== it.id)); setSub({ id: it.id, takes: false }) }, 110)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (still) return
    e.stopPropagation()
    const k = e.key, at = lit ? ids.indexOf(lit) : -1, it = find(lit), rtl = getComputedStyle(e.currentTarget).direction === "rtl", fore = rtl ? "ArrowLeft" : "ArrowRight", aft = rtl ? "ArrowRight" : "ArrowLeft"
    // The button has the focus again before the browser goes on from there.
    if (k === "Tab") return onDone()
    if (k === "Escape") { e.preventDefault(); return held.current ? (held.current = null, clearTimeout(timers.current.hold), state(lit!, null)) : onBack ? onBack() : path.length ? up() : onDone() }
    const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? ids.length - 1 : at - 1, Home: 0, End: ids.length - 1 }[k]
    if (to !== undefined) { e.preventDefault(); return light(ids[(to + ids.length) % ids.length], true) }
    if (k === fore && it?.items && !it.off) { e.preventDefault(); return into(it.id, true) }
    if (k === aft && (onBack || path.length)) { e.preventDefault(); return onBack ? onBack() : up() }
    const typing = typed.current.s && Date.now() - typed.current.t < 700
    if (k === "Enter" || (k === " " && !typing)) {
      e.preventDefault()
      if (e.repeat || !lit) return
      if (it?.hold && hinted.current !== lit) return grab(lit)
      return void act(lit, hinted.current === lit, true)
    }
    if (k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault()
      typed.current = { s: typing ? typed.current.s + k.toLowerCase() : k.toLowerCase(), t: Date.now() }
      const s = [...typed.current.s].every((c) => c === typed.current.s[0]) ? typed.current.s[0] : typed.current.s, order = [...lines.slice(lines.findIndex((l) => l.id === lit) + (s.length === 1 ? 1 : 0)), ...lines], hit = order.find((l) => l.name.toLowerCase().startsWith(s))
      if (hit) light(hit.id, true)
    }
  }
  const marks = lines.some((l) => l.icon || l.mark), roomy = lines.some((l) => l.mark), Back = look.icons.icons.back
  return (
    <Sheet box={box} style={style} look={look} out={out} onGone={onGone} still={still} head={head} list={list} lit={lit} watch={`${path}${seen}${Object.keys(states)}`} className={how === "joined" ? "max-w-none!" : "min-w-[208px]"}
      props={{ role: "menu", "aria-label": here.name, tabIndex: -1, "aria-activedescendant": lit ? `${base}${lit}` : undefined, onKeyDown, onKeyUp: (e) => { if (e.key === "Enter" || e.key === " ") letGo() }, onPointerEnter: () => { if (!takes && !still) box.current?.focus({ preventScroll: true }) }, onBlur: (e) => { if (held.current && !e.currentTarget.contains(e.relatedTarget as Node)) letGo() }, "data-slot": "menu", "data-part": parts.sheet }}
      rows={{
        onPointerMove: move, onPointerLeave: (e) => { clearTimeout(timers.current.turn); if (e.pointerType === "mouse" && !sub && !held.current) { clearTimeout(timers.current.open); setLit(null) } if (held.current) letGo() },
        onPointerDown: (e) => { if (e.button === 0) { const id = rowOf(e.target); if (id) { setLit(id); grab(id) } } }, onPointerUp: () => { if (held.current) letGo() }, onPointerCancel: () => { if (held.current) { state(held.current.id, null); held.current = null; clearTimeout(timers.current.hold) } },
        onClick: (e) => {
          const id = rowOf(e.target), it = find(id)
          if (!id) return
          // Held with a hand is dealt with above. Without one, a screen reader pressed it.
          if (it?.hold && e.detail !== 0) return
          void act(id, hinted.current === id)
        },
      }}
      foot={<>
        {[...going.filter((x) => x !== sub?.id), ...(sub ? [sub.id] : [])].map((id) => {
          const it = find(id), on = id === sub?.id
          return it?.items && <Level key={id} label={it.name} items={it.items} look={look} how="beside" from={() => list.current?.querySelector(`[data-id="${CSS.escape(id)}"]`)} takes={on && sub!.takes} first={on && sub!.takes} still={still} out={out || !on} onGone={() => setGoing((g) => g.filter((x) => x !== id))} onDone={onDone} pick={on ? subPick : undefined} onBack={() => { shut(); box.current?.focus({ preventScroll: true }) }} />
        })}
        <span role="status" className="sr-only">{voice}</span>
      </>}>
      <div key={path.join("/")} style={{ "--from": way * 26 } as CSSProperties} className={way && look.motion.swap ? "[animation:level_.24s_var(--ease-out)] motion-reduce:animate-none" : ""}>
        {path.length > 0 && <>
          <div id={`${base}back`} role="menuitem" data-slot="row" data-id="back" aria-label={`Back from ${here.name}`} style={{ borderRadius: Math.max(5, look.radius - look.pad) }} className="flex min-h-9 cursor-pointer pointer-coarse:min-h-11"><div data-ink className="flex w-full items-center gap-2.5 px-2.5"><span className="grid size-[18px] place-items-center text-soft rtl:-scale-x-100"><Back size={16} /></span><span className="truncate text-soft">{here.name}</span></div></div>
          <Part first={false} look={look} />
        </>}
        {parted.map((g, i) => (
          <div key={i} role="group" aria-label={g.name} data-part={parts[`group:${g.group}`]}>
            <Part name={g.name} first={i === 0} look={look} />
            {g.items.map((it) => <Row key={it.id} line={it} look={look} id={`${base}${it.id}`} role={it.on !== undefined ? "menuitemcheckbox" : "menuitem"} lit={lit === it.id} on={it.on} ticks={it.on !== undefined} marks={marks} roomy={roomy} keys={it.keys} more={!!it.items} opened={sub?.id === it.id} state={states[it.id]} data-part={parts[it.id]} />)}
          </div>
        ))}
      </div>
    </Sheet>
  )
}

/** A button with more behind it. The menu is rolled up in the button, and rolls out of it. */
export function Menu({ label, items, joined, mark, bare, right, live = true, icon, className = "", off, ...own }: MenuProps) {
  const look = useMenuLook(own), root = useRef<HTMLSpanElement>(null), pick = useRef<((el: Element) => void) | null>(null), o = useOpen(root), told = useId()
  const press = usePress(o.open, o.show, o.hide, (el) => pick.current?.(el))
  useKeys(items, live && !off)
  const Icon = look.icons.icons[icon ?? (bare ? "more" : "edit")], lead = mark ?? (icon || bare ? <Icon size={look.size === "small" ? 14 : 16} /> : undefined)
  const face = (copy?: boolean) => <Face look={look} open={o.open} icon={lead} big={!!mark} bare={bare} joined={joined} copy={copy} off={!!off}><span className="truncate">{label}</span></Face>
  return (
    <span ref={root} data-menu className={`inline-flex min-w-0 max-w-full ${className || (joined ? "w-60" : "")}`}>
      <button type="button" data-trigger data-part={own["data-part"]} aria-haspopup="menu" aria-expanded={o.open} aria-label={bare ? label : undefined} title={bare && !o.up ? label : undefined} aria-disabled={off ? true : undefined} aria-describedby={off ? told : undefined} {...(off ? { title: off } : press)}
        className={`group ${TOUCH} max-w-full select-none ${joined ? "w-full" : ""} ${off ? "cursor-default" : ""}`} style={{ borderRadius: look.radius - (joined ? 0 : look.pad) }}>{face()}</button>
      {off && <span id={told} hidden>{off}</span>}
      {o.up && <Level label={label} items={items} look={look} how={joined ? "joined" : "under"} right={right} from={() => root.current?.querySelector("[data-trigger]")} out={o.out} onGone={o.gone} onDone={o.hide} takes={o.takes} first={o.keys} pick={pick}
        head={joined ? <div data-slot="head" aria-hidden onPointerDown={(e) => { e.preventDefault(); if (e.pointerType === "mouse") o.hide() }} onClick={() => o.hide()} className="relative isolate shrink-0 cursor-pointer">{face(true)}</div> : undefined} />}
    </span>
  )
}

/** The same menu, where you press with the right button, or keep a finger down. */
export function ContextMenu({ label, items, children, className = "", ...own }: ContextProps) {
  const look = useMenuLook(own), root = useRef<HTMLDivElement>(null), at = useRef({ x: 0, y: 0, left: 0, top: 0 }), o = useOpen(root), [n, setN] = useState(0), press = useRef<ReturnType<typeof setTimeout>>(undefined), start = useRef({ x: 0, y: 0 }), eat = useRef(false)
  const open = (x: number, y: number) => { const r = root.current!.getBoundingClientRect(); at.current = { x, y, left: r.left, top: r.top }; setN((v) => v + 1); o.show() }
  useKeys(items, true)
  useEffect(() => () => clearTimeout(press.current), [])
  return (
    <div ref={root} data-context className={`[-webkit-touch-callout:none] ${className}`} style={{ "--hold": 1 } as CSSProperties}
      onContextMenu={(e) => {
        if ((e.target as Element).closest("[data-panel]")) return
        e.preventDefault(); clearTimeout(press.current)
        if (eat.current) return
        // From the keyboard there is no pointer: it opens at what has the focus.
        const r = (e.target as Element).getBoundingClientRect()
        if (e.clientX || e.clientY) open(e.clientX, e.clientY); else open(r.left + 12, Math.min(r.bottom, r.top + 28))
      }}
      onPointerDown={(e) => {
        eat.current = false
        if (e.pointerType === "mouse" || (e.target as Element).closest("[data-panel]")) return
        const { clientX: x, clientY: y } = e
        start.current = { x, y }
        clearTimeout(press.current); press.current = setTimeout(() => { eat.current = true; navigator.vibrate?.(8); open(x, y) }, 480)
      }}
      onPointerMove={(e) => { if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 9) clearTimeout(press.current) }} onPointerUp={() => clearTimeout(press.current)} onPointerCancel={() => clearTimeout(press.current)}
      onClickCapture={(e) => { if (eat.current && !(e.target as Element).closest("[data-panel]")) { e.preventDefault(); e.stopPropagation(); eat.current = false } }}>
      {children}
      {o.up && <Level key={n} label={label} items={items} look={look} how="at" from={() => { const r = root.current?.getBoundingClientRect(), x = at.current.x + (r ? r.left - at.current.left : 0), y = at.current.y + (r ? r.top - at.current.top : 0); return { left: x, right: x, top: y, bottom: y } }} out={o.out} onGone={o.gone} onDone={o.hide} />}
    </div>
  )
}
