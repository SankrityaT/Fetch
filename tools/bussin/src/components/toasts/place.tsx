"use client"

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type FocusEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react"
import { createPortal } from "react-dom"
import { Button } from "@/components/buttons/button"
import { Picture, RIM, saysOf, thingsOf, titleOf, ToastCard, useSurface, useToastLook } from "./card"
import { REST, Sheet } from "./fold"
import { arrived, bring, fly, homeOf, ring, sendHome, spot } from "./homes"
import { Pile, type Drawn } from "./pile"
import { loose, toasts, type ToastStore } from "./store"
import type { Item, Leaving, Look, Place } from "./types"

export type ToastsProps = Look & {
  /** Start and end turn round where people read from right to left. On a phone it is always as wide as the screen. */
  place?: Place
  /** In the nearest positioned box around it, not over the whole window. */
  inside?: boolean
  /** What it may never cover, such as the box you write in. */
  keepClearOf?: RefObject<HTMLElement | null>
  /** For a panel with news of its own. Left out, it shows what toast() is told. */
  from?: ToastStore
  /** The key that goes to it and back. */
  reach?: string
  label?: string
  /** Told where a thing landed, so you can mark it there as new until it has been looked at. */
  onLand?: (home: Element, t: Item) => void
  /** Fanned out and held still, for a picture of it. */
  posed?: boolean
  className?: string
}
const NONE: Drawn = { seats: [], open: false, still: false, runs: new Set() }, WIDE = 392, CALM = 380
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches

/** The place toasts live in. One small pile at rest, fanned out while you reach for it. Put it once in your app. */
export function Toasts(props: ToastsProps) {
  return props.inside ? <Spot {...props} /> : <Reachable><Spot {...props} /></Reachable>
}

/**
 * A modal dialog makes everything outside it deaf: seen, but not pressed and not read out. So while one is open they live
 * in it, and go home when it closes. The box that moves is ours, not React's, so nothing beside it notices.
 */
function Reachable({ children }: { children: ReactNode }) {
  const home = useRef<HTMLSpanElement>(null), [box, setBox] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const at = home.current!, all = document.createElement("div")
    all.style.display = "contents"
    at.append(all)
    setBox(all)
    let open: Element[] = []
    const look = () => {
      const now = [...document.querySelectorAll("dialog:modal")]
      open = [...open.filter((d) => now.includes(d)), ...now.filter((d) => !open.includes(d))]
      const to = open.at(-1) ?? at
      if (all.parentNode === to) return
      // The browser puts away what is moved, and takes the keyboard from it.
      const shown = [...all.querySelectorAll<HTMLElement>("[popover]")].filter((e) => e.matches(":popover-open") || !all.isConnected), had = all.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null
      to.append(all)
      for (const e of shown) if (e.dataset.sky !== undefined || e.childElementCount) e.showPopover()
      had?.focus({ preventScroll: true })
    }
    look()
    const has = (n: Node) => n instanceof Element && (n.matches("dialog") || !!n.querySelector("dialog")), o = new MutationObserver((list) => { if (list.some((m) => m.type === "attributes" || [...m.addedNodes, ...m.removedNodes].some(has))) look() })
    o.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] })
    return () => { o.disconnect(); all.remove(); setBox(null) }
  }, [])
  return <span ref={home} data-toast-home className="contents">{box && createPortal(children, box)}</span>
}

function Spot(props: ToastsProps) {
  const { place = "bottom-end", inside = false, keepClearOf, from = toasts, reach = "F8", label = "News", onLand, posed = false, className = "" } = props
  const v = useToastLook(props), look: Look = { finish: props.finish, icons: props.icons, motion: props.motion, material: props.material, clear: props.clear }
  const pile = useMemo(() => new Pile(from), [from]), now = useSyncExternalStore(pile.subscribe, pile.read, () => NONE), { seats, runs } = now, open = now.open || posed
  const layer = useRef<HTMLDivElement>(null), sky = useRef<HTMLDivElement>(null), region = useRef<HTMLElement>(null), lid = useRef<HTMLButtonElement>(null)
  const top = place.startsWith("top"), dir = top ? -1 : 1, [room, setRoom] = useState({ w: 0, h: 0, off: 0 }), slim = room.w < 480, m = slim ? 12 : 16
  const front = seats[0], rest = seats.slice(1), others = rest.filter((s) => s.hole === undefined).map((s) => s.item), can = others.filter(loose).length + (front && front.hole === undefined && loose(front.item) ? 1 : 0)
  const calm = useRef(0), pinned = useRef(false), shut = useRef(false), openedAt = useRef(0), last = useRef({ front: "", tall: 0, lid: false, ids: new Set<string>() }), starts = useRef(new Map<string, (DOMRect | undefined)[]>()), before = useRef<HTMLElement | null>(null), points = useRef<{ id: string; gone: () => void }>(null)
  const latest = useRef({ v, onLand, dir, place, posed }), lands = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => { latest.current = { v, onLand, dir, place, posed } })
  const moves = (k: keyof typeof v.motion) => latest.current.v.motion[k] && !still()
  const cardOf = (id: string) => region.current?.querySelector<HTMLElement>(`[data-toast="${id}"]`)
  /** The pile itself lies over it. */
  const covered = (el: Element) => { const a = el.getBoundingClientRect(); return [...region.current!.querySelectorAll("[data-pile]")].some((p) => { const b = p.getBoundingClientRect(); return b.width > 0 && getComputedStyle(p).pointerEvents !== "none" && a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom }) }
  /** What goes out of a long list at either end fades there, and is gone before the edge could cut it. By hand: a mask would take the glass away, and a view timeline runs wrong in a list that starts at the bottom. */
  const fade = () => {
    const list = region.current?.querySelector<HTMLElement>("[data-list]")
    if (!list) return
    const long = list.scrollHeight > list.clientHeight + 1, b = list.getBoundingClientRect(), from = b.top + (top ? 24 : 0), to = b.bottom - (top ? 20 : 24)
    list.toggleAttribute("data-long", long)
    const seen = [...list.children].map((li) => { const r = li.getBoundingClientRect(); return r.height ? Math.max(0, Math.min(1, (Math.min(r.bottom, to) - Math.max(r.top, from)) / r.height)) : 1 })
    ;[...list.children].forEach((li, i) => { const s = (li as HTMLElement).style, all = !long || seen[i] > 0.99; s.opacity = all ? "" : `${Math.max(0, (seen[i] - 0.4) / 0.6) ** 1.6}`; s.scale = all ? "" : `${0.95 + seen[i] * 0.05}` })
  }
  const near = () => (inside ? layer.current?.parentElement : null)

  // How much room there is, and how much of it belongs to something else.
  useLayoutEffect(() => {
    const el = layer.current!
    const read = () => {
      const b = el.getBoundingClientRect(), k = keepClearOf?.current?.getBoundingClientRect(), w = inside ? el.clientWidth : innerWidth, h = inside ? el.clientHeight : innerHeight, r = region.current?.getBoundingClientRect()
      const over = k && k.width && (!r || !r.width || (k.left < r.right && k.right > r.left)), off = !over ? 0 : Math.max(0, top ? k.bottom - (inside ? b.top : 0) + 8 : (inside ? b.bottom : h) - k.top + 8)
      setRoom((was) => (was.w === w && was.h === h && was.off === off ? was : { w, h, off }))
    }
    read()
    const o = new ResizeObserver(read)
    o.observe(el)
    if (keepClearOf?.current) o.observe(keepClearOf.current)
    addEventListener("resize", read)
    return () => { o.disconnect(); removeEventListener("resize", read) }
  }, [inside, keepClearOf, top, seats.length > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  // Above dialogs and menus too. Raised again only if something was opened over it since.
  useLayoutEffect(() => { sky.current?.showPopover?.() }, [])
  useLayoutEffect(() => {
    const el = layer.current
    if (inside || !el || !seats.length) return
    if (!el.matches(":popover-open")) el.showPopover?.()
    else if (document.querySelector(":modal")) { el.hidePopover(); el.showPopover() }
  }, [inside, seats.length])

  useEffect(() => { pile.posed = posed; return pile.start() }, [pile, posed])

  // Each toast that moves, folded up behind its thing or on its way out of it.
  const sheets = useRef(new Map<string, Sheet>()), wasOpen = useRef(false), told_ = useRef(new Map<string, string>()), backs = useRef(new Set<string>())
  const lay = (id: string) => { sheets.current.get(id)?.remove(); sheets.current.delete(id); cardOf(id)?.removeAttribute("data-folded") }
  /** Draws a toast so that it can fold. If it was moving already, it goes on from there. */
  const sheetOf = (id: string, card: HTMLElement, { open, under = false }: { open: boolean; under?: boolean }) => {
    const was = sheets.current.get(id), s = new Sheet(card, layer.current!, under ? region.current : null, open)
    if (was) s.take(was)
    sheets.current.set(id, s)
    card.setAttribute("data-folded", "")
    return s
  }
  const flat = (id: string, s: Sheet) => () => { if (sheets.current.get(id) === s) lay(id) }
  /** Its small picture on the tab, or the place where the first of them will be. */
  const slot = (id: string) => {
    const own = lid.current?.querySelector(`[data-lid="${CSS.escape(id)}"]`) ?? lid.current?.querySelector("[data-lid]:last-child")
    if (own) return own.getBoundingClientRect()
    const f = region.current!.querySelector("[data-front]")!.getBoundingClientRect()
    return new DOMRect(f.left + v.radius + 6, top ? f.bottom + 5 : f.top - 25, 20, 20)
  }
  /** It takes any press that comes a moment too late, so nothing beneath is hit. */
  const shield = (r: DOMRect) => {
    const b = layer.current!.getBoundingClientRect(), el = document.createElement("div")
    el.dataset.leaving = ""; el.style.cssText = `position:absolute;left:${r.left - b.left}px;top:${r.top - b.top}px;width:${r.width}px;height:${r.height}px;pointer-events:auto`
    for (const e of ["pointerdown", "mousedown", "click"]) el.addEventListener(e, (ev) => { ev.preventDefault(); ev.stopPropagation() })
    layer.current!.append(el)
    setTimeout(() => el.remove(), CALM + 60)
    return el
  }
  /** The strip folds up behind its thing, and the thing goes to where it lives. With nowhere to go, it falls over the edge. */
  const foldAway = (t: Item, card: HTMLElement, how: Leaving) => {
    const s = sheetOf(t.id, card, { open: true }), things = thingsOf(t), undo = how.by === "undo", way = Math.sign(how.speed ?? 0), r = card.getBoundingClientRect(), each = undo && things.length > 1
    if (how.by === "swipe") s.push(how.x ?? 0, how.speed ?? 0)
    sheets.current.delete(t.id)
    const land = (home: Element) => { if (!undo) latest.current.onLand?.(home, t) }, on = { x: way ? s.spot.x + way * Math.min(150, 40 + Math.abs(how.speed!) * 45) : 0, y: 0, size: 1 }
    const fall = () => s.go({ open: false, fades: true, to: way ? { x: s.spot.x + way * r.width * 0.8, y: 0, size: 1 } : { x: s.spot.x, y: s.spot.y + dir * 44, size: 0.92 }, done: () => s.remove() })
    s.go({ open: false, to: on, done: () => {}, shut: () => {
      const ids = things[0]?.[undo ? "from" : "home"], home = homeOf(ids, near())
      if (!home || !moves("home")) { if (home) arrived(sky.current!, home, false, land); return void fall() }
      if (each) { const pics = s.things().map((p) => ({ p, r: p.getBoundingClientRect() })); s.empty(); fall(); return pics.forEach(({ p, r }, i) => { const to = homeOf(things[i]?.from, near()); if (to) fly(sky.current!, p, r, to, { land: () => arrived(sky.current!, to, true) }) }) }
      const { el, at } = s.parcel()
      s.remove()
      fly(sky.current!, el, at, home, { speed: s.speed, paper: true, land: () => arrived(sky.current!, home, true, land) })
    } })
  }
  /** With less motion it is only there, and then not. */
  const fadeAway = (card: HTMLElement) => {
    const r = card.getBoundingClientRect(), copy = card.cloneNode(true) as HTMLElement
    for (const e of [copy, ...copy.querySelectorAll<HTMLElement>("*")]) { for (const k of ["data-toast", "data-toast-card", "data-part"]) e.removeAttribute(k); if (e.tabIndex >= 0) e.tabIndex = -1 }
    copy.ariaHidden = "true"; copy.style.width = `${r.width}px`; copy.style.translate = ""
    const at = shield(r); at.style.pointerEvents = "auto"; copy.style.pointerEvents = "none"; at.append(copy)
    copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" })
  }

  // Before the page changes: where things are now, and which card steps back.
  useEffect(() => {
    pile.tall = (id) => cardOf(id)?.offsetHeight ?? 58
    const known = new Set(from.read().map((t) => t.id)), all = sheets.current
    const offLeave = from.onLeave((t, how) => {
      const card = cardOf(t.id), d = pile.read(), seen = card && (d.open || d.seats[0]?.item.id === t.id), undo = how.by === "undo"
      calm.current = performance.now() + CALM
      if (card?.contains(document.activeElement)) lands.current = card
      if (seen) {
        const { width, height, left, top } = card.getBoundingClientRect()
        if (moves("arrive")) { shield(new DOMRect(left, top, width, height)); return foldAway(t, card, how) }
        fadeAway(card)
      }
      lay(t.id)
      const small = region.current?.querySelector(`[data-lid="${t.id}"]`)
      thingsOf(t).slice(0, 3).forEach((thing, i) => sendHome(sky.current!, seen ? card.querySelector(`[data-thing="${i}"]`) : i ? null : small, undo ? thing.from : thing.home, near(), { moves: moves("home"), land: (home) => { if (!undo) latest.current.onLand?.(home, t) } }))
    })
    const offPile = pile.subscribe(() => {
      const d = pile.read(), next = d.seats[0]?.item, was = last.current.front
      for (const { item: t } of d.seats) if (!known.has(t.id)) {
        known.add(t.id)
        // Asked right now, before the row it came from is taken out of its list.
        starts.current.set(t.id, thingsOf(t).slice(0, 3).map((x) => { const el = homeOf(x.from, near()); return el && spot(el).getBoundingClientRect() }))
      }
      if (was && next && next.id !== was && !d.open && moves("arrive") && d.seats.some((s) => s.item.id === was && s.hole === undefined)) { const el = cardOf(was); if (el) { sheetOf(was, el, { open: true, under: true }); backs.current.add(was) } }
    })
    return () => { offLeave(); offPile(); all.forEach((s) => s.remove()); all.clear() }
  }, [pile, from]) // eslint-disable-line react-hooks/exhaustive-deps

  // After it: the new one comes in, the tab follows, and whatever was in focus stays near.
  useLayoutEffect(() => {
    const id = front && front.hole === undefined ? front.item.id : "", was = last.current, el = id ? cardOf(id) : null, tall = el?.offsetHeight ?? was.tall, fresh = !!id && !was.ids.has(id)
    fade()
    // The one that stood here folds up and becomes its small picture on the tab.
    for (const b of backs.current) {
      const s = sheets.current.get(b), pic = lid.current?.querySelector<HTMLElement>(`[data-lid="${b}"]`)
      if (!s) continue
      if (pic) pic.style.opacity = "0"
      s.go({ open: false, to: s.toward(slot(b)), done: () => { if (pic) pic.style.opacity = ""; flat(b, s)() } })
      setTimeout(() => { if (pic) pic.style.opacity = "" }, 600)
    }
    backs.current.clear()
    if (el && id !== was.front && !posed) {
      calm.current = Math.max(calm.current, performance.now() + CALM)
      const pics = starts.current.get(id)
      starts.current.delete(id)
      if (moves("arrive")) {
        const s = sheetOf(id, el, { open: false }), one = pics?.length === 1 && moves("home") ? pics[0] : undefined
        if (!was.front || fresh || !s.moving) s.place(fresh ? (one ? s.toward(one) : { x: 0, y: dir * (Math.min(tall, 76) + m + 12), size: 1 }) : s.toward(slot(id)))
        s.go({ open: true, to: REST, wait: fresh ? (one ? 90 : 60) : 30, done: flat(id, s) })
        if (fresh && !one && moves("home")) pics?.forEach((r, i) => { const p = el.querySelector<HTMLElement>(`[data-thing="${i}"]`); if (r && p) bring(sky.current!, p, r, s.things()[i]) })
      } else {
        if (moves("home")) pics?.forEach((r, i) => { const p = el.querySelector<HTMLElement>(`[data-thing="${i}"]`); if (r && p) bring(sky.current!, p, r) })
        if (v.motion.arrive) el.animate([{ opacity: 0 }, {}], 160)
      }
    }
    // The others come out of the tab one after the other, and go back into it.
    if (open !== wasOpen.current && !posed) {
      wasOpen.current = open
      const list = region.current?.querySelector<HTMLElement>("[data-list]"), b = list?.getBoundingClientRect()
      const seen = b ? [...list!.querySelectorAll<HTMLElement>("[data-toast]")].filter((c) => { const r = c.getBoundingClientRect(); return r.bottom <= b.bottom - (top ? 19 : -1) && r.top >= b.top - 1 }).slice(0, 8) : []
      if (moves("fan")) seen.forEach((c, i) => {
        const id = c.dataset.toast!, live = sheets.current.has(id), s = sheetOf(id, c, { open: !open, under: true }), home = s.toward(slot(id))
        if (open && !live) s.place(home)
        s.go(open ? { open: true, to: REST, after: i * 18, wait: 40, done: flat(id, s) } : { open: false, to: home, after: Math.min(60, (seen.length - 1 - i) * 10), done: flat(id, s) })
      })
      else if (v.motion.fan && open) seen.forEach((c) => c.animate([{ opacity: 0 }, {}], 160))
    }
    // The work is done, or it failed, or there is one more: a ripple goes through the strip. Never under a hand.
    for (const { item: t, hole } of seats) {
      const key = `${t.state}${t.count}`, before = told_.current.get(t.id), c = hole === undefined ? cardOf(t.id) : null
      told_.current.set(t.id, key)
      if (!before || before === key || !c || posed || (t.id !== id && !open) || sheets.current.has(t.id) || c.matches(":hover, :focus-within") || !moves("swap") || t.state === "work") continue
      const s = sheetOf(t.id, c, { open: true })
      s.ripple(t.state === "failed" ? 17 : 10).go({ open: true, to: REST, done: flat(t.id, s) })
    }
    if (lid.current && !was.lid && !posed && moves("arrive")) lid.current.animate([{ translate: `0 ${dir * 30}px`, clipPath: top ? "inset(30px -30px -30px)" : "inset(-30px -30px 30px)" }, {}], { duration: 260, easing: "cubic-bezier(.2,.9,.25,1)" })
    else if (lid.current && was.tall && was.tall !== tall && moves("arrive")) lid.current.animate([{ translate: `0 ${dir * (tall - was.tall)}px` }, {}], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" })
    last.current = { front: id, tall, lid: !!lid.current, ids: new Set(seats.map((s) => s.item.id)) }
    if (lands.current) { lands.current = null; const next = region.current?.querySelector<HTMLElement>("[data-toast]"); if (next) next.focus({ preventScroll: true }); else { before.current?.focus({ preventScroll: true }); before.current = null } }
  })

  // Is a hand here, or on its way?
  const hand = useRef({ over: false, near: false, finger: false, keys: false }), many = seats.length > 1, some = seats.length > 0
  const told = () => { const h = hand.current; pile.hand(h.over || h.near || h.finger || h.keys || pinned.current) }
  const unpoint = () => { points.current?.gone(); points.current = null }
  useEffect(() => {
    if (!some || posed) { pinned.current = shut.current = false; hand.current = { over: false, near: false, finger: false, keys: false }; unpoint(); pile.hand(false); return }
    let soon: ReturnType<typeof setTimeout> | undefined, rests: ReturnType<typeof setTimeout> | undefined
    const move = (e: globalThis.PointerEvent) => {
      // One that comes in under a hand that lies still was not pointed at.
      if (e.pointerType !== "mouse" || (!e.movementX && !e.movementY)) return
      const h = hand.current, on = (e.target as Element).closest?.("[data-pile]"), over = !!on && region.current!.contains(on)
      const r = region.current!.querySelector("[data-front]")!.getBoundingClientRect(), close = !over && e.clientX > r.left - 48 && e.clientX < r.right + 48 && e.clientY > r.top - 60 && e.clientY < r.bottom + 48
      clearTimeout(rests)
      if (close) rests = setTimeout(() => { h.near = false; told() }, 700)
      if (over && !h.over) { clearTimeout(soon); soon = setTimeout(() => { if (hand.current.over && !shut.current && pile.read().seats.length > 1 && !pile.read().open) { openedAt.current = performance.now(); pile.open(true) } }, 130) }
      if (!over && !close) { clearTimeout(soon); shut.current = false }
      h.over = over; h.near = close
      told()
      const card = over ? (e.target as Element).closest<HTMLElement>("[data-toast]") : null, id = card?.dataset.toast ?? ""
      if (id !== (points.current?.id ?? "")) {
        unpoint()
        const t = id && from.read().find((x) => x.id === id), home = t && homeOf(thingsOf(t)[0]?.home, near())
        if (home && !covered(spot(home))) points.current = { id, gone: ring(sky.current!, home, true, moves("home")) }
      }
    }
    const out = () => { hand.current.over = hand.current.near = false; clearTimeout(soon); unpoint(); told() }
    const press = (e: globalThis.PointerEvent) => { if (pinned.current && !region.current!.contains(e.target as Node)) { pinned.current = false; pile.open(false); told() } }
    const lift = () => { if (hand.current.finger) { hand.current.finger = false; told() } }
    addEventListener("pointermove", move); document.documentElement.addEventListener("pointerleave", out); addEventListener("pointerdown", press, true); addEventListener("pointerup", lift); addEventListener("pointercancel", lift); addEventListener("scroll", unpoint, true)
    return () => { clearTimeout(soon); clearTimeout(rests); removeEventListener("pointermove", move); document.documentElement.removeEventListener("pointerleave", out); removeEventListener("pointerdown", press, true); removeEventListener("pointerup", lift); removeEventListener("pointercancel", lift); removeEventListener("scroll", unpoint, true); unpoint() }
  }, [some, posed, pile, from]) // eslint-disable-line react-hooks/exhaustive-deps

  const flip = () => {
    const is = pile.read().open
    if (is && !pinned.current && performance.now() - openedAt.current < 600) { pinned.current = true; return told() }
    pinned.current = !is
    shut.current = is
    openedAt.current = performance.now()
    pile.open(!is); told()
  }

  // By keyboard: one key goes there, the same key or Escape goes back.
  const back = () => { hand.current.keys = pinned.current = false; pile.open(false); told(); const to = before.current; before.current = null; if (to?.isConnected) to.focus({ preventScroll: true }); else (document.activeElement as HTMLElement | null)?.blur() }
  useEffect(() => {
    if (!some || posed) return
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== reach || e.defaultPrevented) return
      e.preventDefault()
      if (region.current!.contains(document.activeElement)) return back()
      before.current = document.activeElement as HTMLElement
      region.current!.querySelector<HTMLElement>("[data-toast]")?.focus({ preventScroll: true })
    }
    addEventListener("keydown", key)
    return () => removeEventListener("keydown", key)
  }, [some, posed, reach]) // eslint-disable-line react-hooks/exhaustive-deps
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return back() }
    if ((e.key === "Enter" || e.key === " ") && (e.repeat || performance.now() < calm.current) && (e.target as Element).closest("[data-toast]")) { e.preventDefault(); return e.stopPropagation() }
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return
    e.preventDefault()
    const by = (e.key === "ArrowUp") === !top ? 1 : -1, step = () => { const all = [...region.current!.querySelectorAll<HTMLElement>("[data-toast]")], i = all.findIndex((x) => x.contains(document.activeElement)), to = all[Math.max(0, Math.min(all.length - 1, i + by))]; to?.focus({ preventScroll: true }); to?.scrollIntoView({ block: "nearest" }) }
    if (many && !pile.read().open) { pile.open(true); requestAnimationFrame(step) } else step()
  }
  const onFocus = (e: FocusEvent) => { if ((e.target as Element).matches(":focus-visible")) { hand.current.keys = true; told() } }
  const onBlur = (e: FocusEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null) && !lands.current) { hand.current.keys = false; told() } }

  // Said out loud once: at the next pause, or at once if it needs an answer or went wrong.
  const [said, setSaid] = useState({ calm: "", loud: "" }), spoken = useRef(new Map<string, string>())
  useEffect(() => {
    if (posed) return
    // Several at once are one sentence after the other, the newest first.
    const calm: string[] = [], loud: string[] = []
    for (const { item: t, hole } of seats) {
      const key = `${t.state}${t.count}`
      if (hole !== undefined || spoken.current.get(t.id) === key) continue
      spoken.current.set(t.id, key)
      const words = [titleOf(t), saysOf(t), t.answers?.length ? `Press ${reach} to answer` : t.undo ? `Press ${reach} to undo` : ""].filter(Boolean).join(". ")
      ;(t.answers?.length || t.state === "failed" ? loud : calm).push(words)
    }
    if (calm.length || loud.length) setSaid((s) => ({ calm: calm.join(". ") || s.calm, loud: loud.join(". ") || s.loud }))
  }, [seats, posed, reach])

  const across = slim || place === "top" || place === "bottom" ? { left: "50%", translate: "-50% 0" } : place.endsWith("start") ? { insetInlineStart: m } : { insetInlineEnd: m }
  const edge = Math.max(m, room.off), pad = inside || room.off > m ? `${edge}px` : `max(${m}px, calc(env(safe-area-inset-${top ? "top" : "bottom"}) + 6px))`
  const where: CSSProperties = { width: `min(${WIDE}px, calc(100% - ${m * 2}px))`, maxHeight: `min(calc(100% - ${edge + 8}px), 660px)`, [top ? "top" : "bottom"]: pad, ...across }
  const guard = (e: { stopPropagation: () => void; preventDefault: () => void }) => { if (performance.now() < calm.current) { e.stopPropagation(); e.preventDefault(); return true } return false }
  const card = (item: Item, part?: string) => <ToastCard key={item.id} {...look} item={item} runs={!posed && runs.has(item.id)} still={!posed && now.still} left={pile.left(item)} posed={posed} part={part} close={(how) => from.close(item.id, how)} />
  return <>
    <div ref={layer} popover={inside ? undefined : "manual"} data-toasts data-slot="card" className={`pointer-events-none text-[15px] leading-normal text-ink ${inside ? "absolute inset-0 z-40" : "fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-visible border-0 bg-transparent p-0"} ${className}`}>
      {some && (
        <section ref={region} role="region" aria-label={`${label}, ${reach}`} data-part={posed ? "shell" : undefined} data-place={place} data-open={open || undefined} data-quick={v.motion.fan ? undefined : ""} style={{ ...where, "--dir": dir } as CSSProperties} onKeyDown={onKeyDown} onFocus={onFocus} onBlur={onBlur}
          onPointerDownCapture={(e) => { if (guard(e)) return; const own = (e.target as Element).closest<HTMLElement>("[data-toast]")?.dataset.toast; if (own) lay(own); if (e.pointerType !== "mouse") { hand.current.finger = true; told() } }}
          onClickCapture={(e) => { if (posed) { e.preventDefault(); return e.stopPropagation() } if (e.detail && guard(e)) return; if ((e.target as Element).closest("[data-toast] button, [data-toast]")) setTimeout(() => (calm.current = Math.max(calm.current, performance.now() + CALM))) }}
          className={`absolute isolate flex ${top ? "flex-col" : "flex-col-reverse"}`}>
          {/* Fanned out they lie on a page full of words. This quiets it, so nothing reads through the gaps. */}
          {many && !v.see && <span aria-hidden data-slot="hush" className={`pointer-events-none absolute -inset-x-4 -inset-y-5 -z-1 rounded-[32px] bg-[color-mix(in_oklab,var(--color-page)_86%,transparent)] blur-[10px] ${v.motion.fan ? "transition-opacity duration-200 motion-reduce:transition-none" : ""} ${open ? "" : "opacity-0"}`} />}
          <div data-pile data-front className="pointer-events-auto relative z-2 shrink-0">{front.hole !== undefined ? <div style={{ height: front.hole }} /> : card(front.item, posed ? "card" : undefined)}</div>
          {many && <Lid at={lid} v={v} items={others} open={open} top={top} flip={flip} posed={posed} moves={v.motion.swap} />}
          {many && (
            <ul data-pile data-slot="scroll" data-list data-part={posed ? "list" : undefined} aria-label="More" inert={!open} onScroll={() => { fade(); if (open) rest.forEach((s) => sheets.current.has(s.item.id) && lay(s.item.id)) }} style={{ marginInline: -m, paddingInline: m }} className={`hold-scroll min-h-0 [scrollbar-width:none] ${open ? "pointer-events-auto overflow-y-auto" : "pointer-events-none overflow-hidden"} flex ${top ? "-mt-6 -mb-5 flex-col pt-8 pb-8" : "-mb-6 flex-col-reverse pt-3 pb-8"} gap-2`}>
              {rest.map((s, i) => <li key={s.item.id} style={{ "--i": Math.min(i, 6), ...(s.hole !== undefined && { height: s.hole }) } as CSSProperties} className="shrink-0">{s.hole === undefined && card(s.item)}</li>)}
            </ul>
          )}
          {many && can > 1 && <div data-pile data-clear inert={!open} className={`relative flex shrink-0 justify-end ${open ? "pointer-events-auto" : "invisible opacity-0"} ${v.motion.fan ? "transition-[opacity,visibility] duration-200 motion-reduce:transition-none" : ""}`}><Button finish={v.finish} icons={v.icons} size="small" icon="done" onPress={() => from.toast.clear()}>{`Clear ${can}`}</Button></div>}
        </section>
      )}
    </div>
    <div ref={sky} popover="manual" aria-hidden data-sky className="pointer-events-none fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-visible border-0 bg-transparent p-0 text-ink" />
    <span aria-live="polite" className="sr-only">{said.calm}</span><span aria-live="assertive" className="sr-only">{said.loud}</span>
  </>
}

/** The tab on the front one: small pictures of all the others. It stands still while they fan out beyond it. */
function Lid({ at, v, items, open, top, flip, posed, moves }: { at: RefObject<HTMLButtonElement | null>; v: ReturnType<typeof useToastLook>; items: Item[]; open: boolean; top: boolean; flip: () => void; posed: boolean; moves: boolean }) {
  const face = useSurface(at, v), Fold = v.icons.icons.fold, kept = useRef(items), none = !items.length
  // With nothing left to count it slips back behind the front one. It never says 0.
  if (!none) kept.current = items
  const shown = kept.current, n = shown.length, away = shown.every((t) => t.away), r = Math.min(12, v.radius - 2), side = Math.max(14, v.radius)
  return (
    <button ref={at} type="button" data-pile data-lid-tab inert={none || undefined} data-gone={none || undefined} data-part={posed ? "lid" : undefined} aria-expanded={open} onClick={flip}
      style={{ ...face.style, borderRadius: top ? `0 0 ${r}px ${r}px` : `${r}px ${r}px 0 0`, marginInline: side, clipPath: none ? (top ? "inset(30px -30px -30px)" : "inset(-30px -30px 30px)") : top ? "inset(0 -30px -30px)" : "inset(-30px -30px 0)", ...(none && { translate: `0 ${top ? -30 : 30}px`, visibility: "hidden" }) }}
      className={`group/lid ${moves ? "transition-[translate,clip-path,visibility] duration-200 ease-in motion-reduce:transition-none" : ""} pointer-events-auto relative z-1 flex h-[30px] shrink-0 items-center gap-2 ps-1.5 pe-2.5 text-[.8125rem] font-medium ${face.className.replace(RIM, "[--rim:light-dark(rgb(255_255_255/.95),rgb(255_255_255/.38))]")} ${v.see ? "text-ink" : "text-soft hover:text-ink"} after:absolute after:inset-x-0 pointer-coarse:after:h-11 ${top ? "after:top-0" : "after:bottom-0"}`}>
      {v.see && <span aria-hidden className={`pointer-events-none absolute inset-0 rounded-[inherit] ${RIM} contrast-more:hidden ${top ? "after:top-[-2px]!" : "after:bottom-[-2px]!"}`} />}
      <span className="flex">{shown.slice(0, 4).map((t, i) => <span key={t.id} data-lid={t.id} className="rounded-[6px] transition-transform duration-200 ease-out group-hover/lid:-translate-y-[1.5px] group-active/lid:translate-y-0 motion-reduce:transform-none shadow-[0_0_0_1.5px_var(--color-shell)]" style={{ marginInlineStart: i ? -5 : 0, zIndex: 4 - i, transitionDelay: `${i * 30}ms` }}><Picture thing={thingsOf(t)[0] ?? {}} size={20} icons={v.icons} radius={6} /></span>)}</span>
      <span dir="auto" className="flex min-w-0 gap-[.3em] tabular-nums"><span key={n} className={moves ? "[animation:tick-up_.3s_var(--ease-out)] motion-reduce:animate-none" : ""}>{n}</span><span className="truncate">more{away ? " while you were away" : ""}</span></span>
      <span className={`ms-auto transition-transform duration-200 ${open !== top ? "" : "rotate-180"}`}><span className="block transition-transform duration-200 group-hover/lid:translate-y-[1.5px] motion-reduce:transform-none"><Fold size={13} /></span></span>
      {face.filter}
    </button>
  )
}
