"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type Ref, type RefObject } from "react"
import { createPortal } from "react-dom"
import { hold } from "@/components/dialog/room"
import { Keys } from "@/components/menus/keys"
import { useSkin } from "@/components/menus/roll"
import { BARS, SearchBar, SearchFilters, type BarSize } from "./bar"
import { drawer, type Drawer, type Seat } from "./drawer"
import { Context, isKeys, SearchKit, useSearch, type Kit } from "./kit"
import { SearchAsk, SearchResults } from "./list"
import { less } from "./pull"
import { SearchSeen } from "./seen"
import type { Look, SearchProps } from "./types"
import { iconSets } from "@/components/icons"

export { SearchBar, SearchFilters, type BarSize } from "./bar"
export { SearchAsk, SearchResults, Lit } from "./list"
export { SearchSeen } from "./seen"
export { SearchKit, useSearch } from "./kit"
export { SearchFound } from "./found"
export type * from "./types"

/** As narrow as this, it covers the whole screen, and a look is one press further. */
const NARROW = 560, WIDE = 640
/** Through glass the quiet words are a little stronger, so they can be read over anything. */
const SEEN = { "--color-soft": "light-dark(#3a3937, #dad8d3)", "--color-dim": "light-dark(#4a4946, #cbc9c4)", "--color-wash": "light-dark(rgb(30 25 20 / .08), rgb(255 250 240 / .1))" } as CSSProperties
const DEEP = "0 2px 6px rgb(20 14 8 / .07), 0 18px 44px -12px rgb(20 14 8 / .34)"
const RIM = "[--rim:light-dark(.95,.34)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:p-px after:bg-[linear-gradient(135deg,rgb(255_255_255/var(--rim)),rgb(255_255_255/calc(var(--rim)*.22))_35%_65%,rgb(255_255_255/calc(var(--rim)*.7)))] after:[mask:linear-gradient(#000_0_0)_content-box_exclude,linear-gradient(#000_0_0)]"
const PLAIN = "contrast-more:bg-shell! contrast-more:backdrop-filter-none! [@media(prefers-reduced-transparency:reduce)]:bg-shell! [@media(prefers-reduced-transparency:reduce)]:backdrop-filter-none!"

type Room = { w: number; h: number; wide: boolean; sheet: boolean; top: number }

/** Brings the drawer out from under the bar, keeps its cards in order and puts it back. */
function useDrawer(k: Kit, { measure, seat, travels, lies, onIn, onOut }: { /** It is simply open: nothing to come out of. */ lies?: boolean; measure: () => Room; seat: () => Seat; travels: boolean; onIn?: () => void; onOut?: (then: () => void) => void }) {
  const [room, setRoom] = useState<Room | null>(null), at = useRef<"shut" | "in" | "out">("shut"), d = useRef<Drawer>(undefined), kept = useRef(k), first = useRef(""), was = useRef<Kit["lines"] | null>(null)
  const card = useRef<HTMLDivElement>(null), skin = useRef<HTMLDivElement>(null), deep = useRef<HTMLDivElement>(null), clip = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null), under = useRef<HTMLDivElement>(null), view = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), ghosts = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null), veil = useRef<HTMLDivElement>(null)
  // What was found stays drawn while it goes back, whatever has been cleared since.
  if (k.open) kept.current = k
  const seen = k.open ? k : kept.current, parts = useRef<Parameters<Drawer["open"]>[0]>(undefined), [calm, setCalm] = useState(false)
  useLayoutEffect(() => {
    if (k.open && !room) { const r = measure(); k.setWide(r.wide); return setRoom(r) }
    if (!room || !card.current) return
    if (k.open && at.current !== "in") {
      const again = at.current === "out", slot = (s: string) => card.current!.querySelector<HTMLElement>(`[data-slot=${s}]`)
      at.current = "in"; first.current = k.key; was.current = k.lines
      if (!again) onIn?.()
      parts.current ??= { card: card.current, skin: skin.current!, deep: deep.current, clip: clip.current!, inner: inner.current!, start: ["bar-icon", "bar-words"].flatMap((x) => slot(x) ?? []), end: slot("bar-end"), under: under.current!, view: view.current!, list: list.current!, ghosts: ghosts.current!, foot: foot.current, veil: veil.current }
      setCalm(false)
      ;(d.current ??= drawer()).open(parts.current, seat(), { travels, still: lies || less(card.current) || !k.moves.drawer }, () => setCalm(true))
    } else if (!k.open && at.current === "in") {
      at.current = "out"; setCalm(false)
      const end = () => { at.current = "shut"; parts.current = undefined; d.current?.leave(); setRoom(null); if (skin.current) skin.current.style.cssText = skin.current.style.cssText }
      const go = () => d.current!.shut(seat(), { still: less(card.current!) || !k.moves.drawer }, () => { onOut?.(none); end() })
      go()
    } else if (k.open && was.current !== k.lines) {
      const top = first.current !== k.key
      first.current = k.key; was.current = k.lines
      setCalm(false)
      d.current!.sync({ still: less(card.current) || !k.moves.leaf, top })
      if (!d.current!.moving) setCalm(true)
    }
  })
  const now = useRef({ measure, seat, k })
  useLayoutEffect(() => { now.current = { measure, seat, k } })
  useEffect(() => {
    if (!room) return
    const on = () => { const r = now.current.measure(); setRoom((o) => (o && o.w === r.w && o.h === r.h && o.wide === r.wide && o.top === r.top ? o : r)); now.current.k.setWide(r.wide); d.current?.fit() }, o = new ResizeObserver(() => d.current?.fit())
    if (card.current) o.observe(card.current)
    addEventListener("resize", on)
    return () => { removeEventListener("resize", on); o.disconnect() }
  }, [room])
  useEffect(() => () => { d.current?.leave() }, [])
  return { room, seen, calm, at, refs: { card, skin, deep, clip, inner, under, view, list, ghosts, foot, veil } }
}
const none = () => {}
type Refs = ReturnType<typeof useDrawer>["refs"]

/** The bar, and the drawer under it. */
function Drawn({ k, seen, room, refs, calm, size, flat, className = "", style, cardProps }: { k: Kit; seen: Kit; room: Room | null; refs: Refs; calm: boolean; size: BarSize | "palette"; /** It lies on a page, so it throws no long shadow. */ flat?: boolean; className?: string; style?: CSSProperties; cardProps?: React.ComponentProps<"div"> }) {
  const { radius } = k.look, B = BARS[size], r = room ? (room.sheet ? 0 : radius) : Math.min(radius, B.shut / 2.6), skin = useSkin(refs.skin, k.material, k.clear, room ? calm : true, refs.inner), see = k.material !== "solid", line = k.finish === "outline", asks = !!seen.onAsk && !seen.asks
  return (
    <div ref={refs.card} data-search={room ? "open" : "shut"} data-finish={k.finish} data-material={k.material} {...cardProps} className={`group/card text-start text-sm text-ink ${className}`} style={{ ...(see ? SEEN : {}), borderRadius: r, ...style }}>
      <div ref={refs.skin} data-slot="skin" data-part={room ? "shell" : undefined} className={`absolute inset-0 ${see ? PLAIN : ""}`} style={{ ...skin.style, borderRadius: r }}>
        <div className={`absolute inset-0 rounded-[inherit] ${line ? "shadow-outline" : k.finish === "soft" ? "shadow-soft" : "shadow-compact"} ${room ? "" : "group-hover/card:bg-ink/[.025] group-focus-within/card:outline-2 group-focus-within/card:outline-ink"}`} />
        <div ref={refs.deep} className={`absolute inset-0 rounded-[inherit] ${see ? RIM : ""}`} style={{ opacity: 0, boxShadow: flat ? undefined : line ? `inset 0 0 0 1px var(--color-line), 0 14px 36px -14px rgb(20 14 8 / .3)` : `0 0 0 ${see ? ".5px light-dark(rgb(30 25 20 / .16), rgb(0 0 0 / .4))" : "1px var(--color-edge)"}, ${DEEP}` }} />
      </div>
      {skin.filter}
      <div ref={refs.clip} className={`relative ${room?.sheet ? "h-full" : ""}`}>
        <div ref={refs.inner} className={room?.sheet ? "flex h-full flex-col" : ""}>
          <SearchBar size={size} open={!!room} stays={flat} />
          {room && (
            <Context value={seen}><div ref={refs.under} className={room.sheet ? "flex min-h-0 flex-1 flex-col" : ""}>
              <div ref={refs.view} className={`relative flex flex-col ${room.sheet ? "min-h-0 flex-1" : ""}`}>
                <SearchFilters />
                <div className={`flex min-h-0 ${room.sheet ? "flex-1" : ""}`} style={room.sheet ? undefined : room.wide ? { height: room.h, "--list": `${room.h - k.look.gap}px` } as CSSProperties : { maxHeight: room.h }}>
                  <SearchResults soon={!flat} list={refs.list} ghosts={refs.ghosts} className="min-w-0 flex-1" />
                  {room.wide && <div className="w-[300px] shrink-0" style={{ paddingInlineEnd: k.look.gap, paddingBottom: k.look.gap }}><SearchSeen /></div>}
                </div>
              </div>
              <div ref={refs.foot} data-slot="foot" className={`relative z-10 ${asks ? "border-t border-edge" : ""}`} style={{ padding: asks ? k.look.gap : 0 }}><SearchAsk /></div>
            </div></Context>
          )}
        </div>
      </div>
      <p role="status" className="sr-only">{k.open && (k.query || k.on.length > 0) ? (k.total ? `${k.total} ${k.total === 1 ? "result" : "results"}` : "Nothing found") : ""}</p>
    </div>
  )
}

export type SearchPlace = { size?: BarSize; /** How wide it may get when it is open, if the bar is narrower. */ width?: number; align?: "start" | "end"; /** It stays inside this instead of the screen: a preview, half a window. */ inside?: HTMLElement | null; className?: string }
/**
 * A bar, and what it finds right under it. Small in a header, large on a page. Where it is narrow, a press on it opens
 * all of it as a sheet over the screen.
 */
export function Search({ size = "medium", width = 520, align = "start", inside, className, kit, ...props }: SearchProps & SearchPlace & { kit?: RefObject<Kit | null>; open?: boolean; onOpenChange?: (open: boolean) => void }) {
  const seat = useRef<HTMLButtonElement>(null), [narrow, setNarrow] = useState(false)
  useLayoutEffect(() => {
    const on = () => setNarrow((inside?.clientWidth ?? document.documentElement.clientWidth) < NARROW), o = new ResizeObserver(on)
    on(); o.observe(inside ?? document.documentElement)
    return () => o.disconnect()
  }, [inside])
  return (
    <SearchKit {...props} kit={kit}>
      {narrow ? <Sheet seat={seat} size={size} inside={inside} className={className} /> : <Here size={size} width={width} align={align} inside={inside} className={className} />}
    </SearchKit>
  )
}
function Sheet({ seat, size, inside, className }: { seat: RefObject<HTMLButtonElement | null>; size: BarSize; inside?: HTMLElement | null; className?: string }) {
  const k = useSearch()
  return <><SearchOpener ref={seat} size={size} hint={k.hint} finish={k.finish} icons={k.icons} open={k.open} onPress={() => k.setOpen(true)} className={className} /><Over from={seat} inside={inside} /></>
}
function Here({ size, width, align, inside, className = "" }: Required<Pick<SearchPlace, "size" | "width" | "align">> & Pick<SearchPlace, "inside" | "className">) {
  const k = useSearch(), place = useRef<HTMLDivElement>(null), B = BARS[size], latest = useRef(k)
  useEffect(() => { latest.current = k })
  const measure = (): Room => {
    const r = place.current!.getBoundingClientRect(), b = inside?.getBoundingClientRect(), left = b?.left ?? 0, right = b?.right ?? document.documentElement.clientWidth, end = b ? Math.min(b.bottom, innerHeight) : innerHeight, rtl = getComputedStyle(place.current!).direction === "rtl", free = (align === "end") === rtl ? right - r.left : r.right - left
    const w = Math.max(r.width, Math.min(width, free - 12)), below = Math.max(end - r.top, (b?.bottom ?? 0) - r.top) - B.open - 44 - 62 - 16
    return { w, h: Math.round(Math.max(196, Math.min(400, below))), wide: w >= WIDE, sheet: false, top: 0 }
  }
  const icon = size === "small" ? 16 : 18
  const seat = (): Seat => { const p = place.current!, c = card.current!, rtl = getComputedStyle(p).direction === "rtl"; return { x: (align === "end") === rtl ? 0 : c.offsetWidth - p.offsetWidth, y: 0, w: p.offsetWidth, h: B.shut, r: Math.min(k.look.radius, B.shut / 2.6), start: [{ x: B.pad + icon / 2 - 16, s: 1 }, { x: B.pad + icon + (size === "large" ? 12 : 8), s: 1 }] } }
  const { room, seen, calm, refs } = useDrawer(k, { measure, seat, travels: false }), card = refs.card
  useEffect(() => {
    if (!k.open) { if (k.finished.current) { k.finished.current = false; k.field.current?.blur() } return }
    const on = (e: PointerEvent) => { if (!card.current?.contains(e.target as Node)) latest.current.close() }
    document.addEventListener("pointerdown", on, true)
    return () => document.removeEventListener("pointerdown", on, true)
  }, [k.open, card, k.field, k.finished])
  return (
    <div ref={place} className={`relative ${room ? "z-30" : ""} ${className}`} style={{ height: B.shut }}>
      <Drawn k={k} seen={seen} room={room} refs={refs} calm={calm} size={size} className={`absolute top-0 ${align === "end" ? "end-0" : "start-0"}`} style={{ width: room ? room.w : "100%" }}
        cardProps={{ onBlur: (e) => { if (k.open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) k.close() }, onKeyDown: (e) => { if (e.key === "Escape" && !e.defaultPrevented && k.open) { e.preventDefault(); e.stopPropagation(); k.field.current?.focus() } } }} />
    </div>
  )
}

/** The same search lying open on a page, with nothing to open or shut. */
export function SearchCard({ size = "medium", tall = 400, className, ...props }: SearchProps & { size?: BarSize; /** How tall the list may get, in px. */ tall?: number; className?: string }) {
  return <SearchKit {...props} open onOpenChange={none}><Lies size={size} tall={tall} className={className} /></SearchKit>
}
function Lies({ size, tall, className = "" }: { size: BarSize; tall: number; className?: string }) {
  const k = useSearch(), place = useRef<HTMLDivElement>(null), measure = (): Room => { const w = place.current!.offsetWidth; return { w, h: tall, wide: w >= WIDE, sheet: false, top: 0 } }
  const { room, seen, calm, refs } = useDrawer(k, { lies: true, measure, seat: () => ({ x: 0, y: 0, w: place.current!.offsetWidth, h: BARS[size].open, r: k.look.radius }), travels: false })
  return <div ref={place} className={`relative w-full ${className}`}><Drawn k={k} seen={seen} room={room} refs={refs} calm={calm} size={size} flat className="relative" /></div>
}

/** Looks like the bar, and is where the palette comes out of and goes back to. */
export function SearchOpener({ size = "small", hint = "Search", bare = false, keys, finish = "compact", icons: set = "dots", open, onPress, className = "", ref }: Pick<Look, "finish" | "icons"> & { size?: BarSize; hint?: string; /** Only the icon, where a bar would be too much. */ bare?: boolean; keys?: string; open?: boolean; onPress: () => void; className?: string; ref?: Ref<HTMLButtonElement> }) {
  const B = BARS[size], I = (typeof set === "string" ? iconSets[set] : set).icons, r = Math.min({ compact: 14, soft: 24, outline: 18 }[finish], B.shut / 2.6)
  return (
    <button ref={ref} type="button" data-slot="opener" aria-haspopup="dialog" aria-expanded={open} aria-keyshortcuts={keys?.replace("mod", "Meta")} onClick={onPress} aria-label={bare ? hint : undefined} style={{ height: B.shut, borderRadius: r, ...(bare ? { width: B.shut } : { paddingInlineStart: B.pad, paddingInlineEnd: Math.max(4, B.pad - 6) }) }}
      className={`relative flex items-center bg-shell ${bare ? "shrink-0 justify-center" : "w-full"} text-start text-dim outline-offset-1 data-quiet:outline-none pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:-translate-y-1/2 ${finish === "outline" ? "shadow-outline" : finish === "soft" ? "shadow-soft" : "shadow-compact"} hover:bg-[color-mix(in_oklab,var(--color-ink)_2.5%,var(--color-shell))] ${className}`}>
      <span data-slot="opener-icon" className={`shrink-0 text-soft ${bare ? "" : size === "large" ? "me-3" : "me-2"}`}><I.search size={size === "small" ? 16 : 18} /></span>{!bare && <span data-slot="opener-words" className={`min-w-0 flex-1 truncate ${B.text}`}>{hint}</span>}{keys && !bare && <Keys keys={keys} className="px-1.5 text-dim! pointer-coarse:hidden" />}
    </button>
  )
}

const VEIL = "bg-[light-dark(rgb(46_38_28/.2),rgb(0_0_0/.5))]"
/** The bar comes off its place, travels to the middle, and the drawer opens under it. */
function Over({ from, inside }: { from?: RefObject<HTMLElement | null>; inside?: HTMLElement | null }) {
  const k = useSearch(), layer = useRef<HTMLDialogElement>(null), cause = useRef<HTMLElement | null>(null), release = useRef<() => void>(undefined), since = useRef(0), outside = useRef(false), pressed = useRef(false), own = inside !== undefined
  const box = () => (own ? { w: inside!.clientWidth, h: inside!.clientHeight } : { w: document.documentElement.clientWidth, h: innerHeight })
  const measure = (): Room => {
    const { w, h } = box(), sheet = w < NARROW, wide = Math.min(740, w - 32), top = Math.max(12, Math.round(Math.min(h * 0.14, h - 620 > 0 ? h * 0.14 : (h - 560) / 2)))
    return { w: sheet ? w : wide, h: Math.round(Math.max(160, Math.min(400, h - top - BARS.palette.open - 44 - 62 - 12))), wide: !sheet && wide >= WIDE, sheet, top: sheet ? 0 : top }
  }
  const seat = (): Seat => {
    const c = refs.card.current!, to = c.getBoundingClientRect(), el = cause.current, at = el?.isConnected ? el.getBoundingClientRect() : null
    if (!at || !at.width || at.bottom < 0 || at.top > innerHeight) return { x: c.offsetWidth * 0.03, y: 0, w: c.offsetWidth * 0.94, h: BARS.palette.open, r: 14 }
    const icon = el!.querySelector<HTMLElement>("[data-slot=opener-icon]"), words = el!.querySelector("[data-slot=opener-words]"), input = k.field.current, rtl = getComputedStyle(c).direction === "rtl", i = icon?.getBoundingClientRect(), w = words?.getBoundingClientRect(), s = words && input ? parseFloat(getComputedStyle(words).fontSize) / parseFloat(getComputedStyle(input).fontSize) : 1
    // In the open bar the icon stands in the middle of a box as wide as a picture.
    const aside = (32 / 2) * ((i?.width ?? 18) / 18) - (i?.width ?? 0) / 2
    return { x: at.left - to.left, y: at.top - to.top, w: at.width, h: at.height, r: parseFloat(getComputedStyle(el!).borderTopLeftRadius) || 0, start: i ? [{ x: (rtl ? at.right - i.right : i.left - at.left) - aside, s: i.width / 18 }, { x: w ? (rtl ? at.right - w.right : w.left - at.left) : at.width + 8, s }] : undefined }
  }
  const onIn = () => {
    const el = layer.current!
    since.current = performance.now()
    const a = document.activeElement
    cause.current = from?.current ?? (a instanceof HTMLElement && a !== document.body && !el.contains(a) && a.matches("button, a") ? a : null)
    if (own) el.setAttribute("open", ""); else { release.current ??= hold(); if (!el.open) el.showModal() }
    if (!own || navigator.userActivation?.isActive) k.field.current?.focus({ preventScroll: true })
  }
  const { room, seen, calm, refs } = useDrawer(k, { measure, seat, travels: true, onIn, onOut: () => {
    const el = layer.current!
    cause.current?.removeAttribute("data-away")
    if (own) el.removeAttribute("open"); else { if (el.matches(":popover-open")) el.hidePopover(); el.removeAttribute("popover") }
    release.current?.(); release.current = undefined
  } })
  // Its place stays open while it is away. Once it is let go the page can be used again, whatever is still on its way back.
  useLayoutEffect(() => {
    const el = layer.current
    if (!room || !el) return
    if (k.open) { el.style.pointerEvents = ""; cause.current?.setAttribute("data-away", ""); if (!own && !el.open) { if (el.matches(":popover-open")) el.hidePopover(); el.removeAttribute("popover"); el.showModal(); k.field.current?.focus() } return }
    const had = el.contains(document.activeElement)
    el.style.pointerEvents = "none"
    if (!own && el.open) { el.close(); el.setAttribute("popover", "manual"); el.showPopover() }
    const back = cause.current
    if (!had || !back) return
    // After a press there is no ring round it. It comes with the next key.
    if (pressed.current) { const off = () => { back.removeAttribute("data-quiet"); back.removeEventListener("blur", off); back.removeEventListener("keydown", off) }; back.setAttribute("data-quiet", ""); back.addEventListener("blur", off); back.addEventListener("keydown", off) }
    back.focus({ preventScroll: true })
  }, [k.open, room, own, k.field])
  useEffect(() => () => { release.current?.(); cause.current?.removeAttribute("data-away") }, [])
  // A phone's keyboard covers the lower half: the sheet is what is left.
  useEffect(() => {
    const v = window.visualViewport
    if (!room || own || !v) return
    const on = () => { const el = layer.current; if (!el) return; const short = innerHeight - v.height * v.scale > 80; el.style.top = short ? `${v.offsetTop}px` : ""; el.style.height = short ? `${v.height}px` : "" }
    on(); v.addEventListener("resize", on); v.addEventListener("scroll", on)
    return () => { v.removeEventListener("resize", on); v.removeEventListener("scroll", on) }
  }, [room, own])
  const away = useCallback(() => { if (performance.now() - since.current > 280) k.close() }, [k])
  if (own && !inside) return null
  if (!room) return null
  const drawn = (
    <dialog ref={layer} data-palette={room.sheet ? "sheet" : "card"} aria-label={k.label ?? "Search"} onCancel={(e) => e.preventDefault()} onKeyDownCapture={() => { pressed.current = false }} onPointerDownCapture={() => { pressed.current = true }}
      onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); k.field.current?.focus() } }}
      onPointerDown={(e) => { outside.current = e.target === layer.current || e.target === refs.veil.current }} onClick={() => { if (outside.current) away(); outside.current = false }}
      className={`${own ? "absolute z-20 [&_.hold-scroll]:overscroll-auto" : "fixed"} inset-0 m-0 h-full max-h-none w-full max-w-none overflow-clip border-0 bg-transparent p-0 text-ink outline-none backdrop:bg-transparent open:block [&:popover-open]:block`}>
      <div ref={refs.veil} data-slot="veil" style={{ opacity: 0 }} className={`absolute inset-0 ${VEIL}`} />
      <Drawn k={k} seen={seen} room={room} refs={refs} calm={calm} size="palette" className={room.sheet ? "absolute inset-0" : "absolute"} style={room.sheet ? {} : { width: room.w, top: room.top, insetInlineStart: `calc(50% - ${room.w / 2}px)` }} />
    </dialog>
  )
  return own ? createPortal(drawn, inside!) : drawn
}

/** The same search, over the page. It comes out of `from` and goes back into it. */
export function SearchPalette({ open, onOpenChange, from, inside, kit, ...props }: SearchProps & { open: boolean; onOpenChange: (open: boolean) => void; /** The bar or button it comes out of. Left out, what was just pressed. */ from?: RefObject<HTMLElement | null>; inside?: HTMLElement | null; kit?: RefObject<Kit | null> }) {
  return <SearchKit {...props} open={open} onOpenChange={onOpenChange} kit={kit}><Over from={from} inside={inside} /></SearchKit>
}
/** Opens it from anywhere. The same keys shut it again. */
export function useSearchKeys(keys: string, go: () => void, on = true) {
  const latest = useRef(go)
  useEffect(() => { latest.current = go })
  useEffect(() => {
    if (!on) return
    const key = (e: KeyboardEvent) => { if (!e.repeat && !e.isComposing && isKeys(e, keys)) { e.preventDefault(); latest.current() } }
    addEventListener("keydown", key)
    return () => removeEventListener("keydown", key)
  }, [keys, on])
}
