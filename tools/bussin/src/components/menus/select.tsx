"use client"

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { reveal } from "@/lib/sight"
import { isGroup } from "./keys"
import { usePlace, type How } from "./place"
import { Part, Row, Sheet, useMenuLook, type Seen } from "./rows"
import { Face, TOUCH, useOpen, usePress } from "./trigger"
import type { Group, Option, Options, SelectProps } from "./types"

const parted = (all: Options): Group<Option>[] => {
  const out: Group<Option>[] = []
  for (const x of all) {
    if (isGroup(x)) out.push(x)
    else if (out.at(-1)?.group === "") out.at(-1)!.items.push(x)
    else out.push({ group: "", items: [x] })
  }
  return out
}
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
/** Every word you typed starts a word of it. */
export const fits = (o: Option, q: string) => { const words = plain(`${o.name} ${o.note ?? ""} ${o.words ?? ""}`).split(/[\s\-/(),.]+/); return plain(q).split(/\s+/).filter(Boolean).every((w) => words.some((x) => x.startsWith(w))) }

type ListProps = {
  label: string; options: Options; look: Seen; from: () => Element | null | undefined; how: How; picked: string[]; many?: boolean; find?: boolean; out: boolean; onGone: () => void
  onPick: (id: string) => void; onLook?: (id: string | null) => void; onDone: (back?: boolean) => void; onClear?: () => void; pick?: React.RefObject<((el: Element) => void) | null>
  takes?: boolean; still?: boolean; lit?: string; parts?: Record<string, string>; id: string
}

export function PickList({ label, options, look, from, how, picked, many, find, out, onGone, onPick, onLook, onDone, onClear, pick, takes = true, still, lit: lit0, parts = {}, id: base }: ListProps) {
  const list = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null), { box, style } = usePlace(from, how, { wide: true, still })
  const [q, setQ] = useState(""), [lit, setLit] = useState<string | null>(lit0 ?? picked[0] ?? null)
  const all = useMemo(() => parted(options), [options]), shown = q.trim() ? all.map((g) => ({ ...g, items: g.items.filter((o) => fits(o, q)) })).filter((g) => g.items.length) : all, lines = shown.flatMap((g) => g.items), ids = lines.map((l) => l.id)
  const typed = useRef({ s: "", t: 0 }), last = useRef<{ x: number; y: number } | null>(null), look2 = useRef(onLook), seen = style.visibility !== "hidden"
  useEffect(() => { look2.current = onLook })
  useEffect(() => { if (!seen || still || !takes || out) return; (field.current && matchMedia("(pointer: fine)").matches ? field.current : box.current)?.focus({ preventScroll: true }) }, [seen, still, takes, out, box])
  useEffect(() => () => look2.current?.(null), [])
  const light = (id: string | null, keys = false) => {
    if (id === lit && !keys) return
    setLit(id)
    const o = lines.find((l) => l.id === id)
    look2.current?.(o && !o.off ? o.id : null)
    if (keys && id) requestAnimationFrame(() => reveal(list.current?.querySelector(`[data-id="${CSS.escape(id)}"]`)))
  }
  const rowOf = (t: EventTarget | null) => { const r = (t as Element | null)?.closest?.("[data-slot=row]"); return r && list.current?.contains(r) ? (r as HTMLElement).dataset.id! : null }
  const choose = (id: string | null) => { const o = lines.find((l) => l.id === id); if (!o || o.off || still) return; onPick(o.id); if (!many) onDone() }
  useEffect(() => { if (pick) pick.current = (el) => choose(rowOf(el)) })
  const move = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || out || still) return
    // It opened under a hand that lies still. Only a hand that moves is pointing.
    const was = last.current; last.current = { x: e.clientX, y: e.clientY }
    if (!was || (was.x === e.clientX && was.y === e.clientY)) return
    const id = rowOf(e.target)
    if (id) light(id)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (still || e.nativeEvent.isComposing) return
    e.stopPropagation()
    const k = e.key, at = lit ? ids.indexOf(lit) : -1, inField = e.target === field.current
    if (k === "Tab") return onDone()
    if (k === "Escape") { e.preventDefault(); return q ? setQ("") : onDone() }
    const step = 8, to = k === "ArrowDown" ? (at + 1) % ids.length : k === "ArrowUp" ? (at < 0 ? ids.length - 1 : (at - 1 + ids.length) % ids.length) : k === "PageDown" ? Math.min(ids.length - 1, at + step) : k === "PageUp" ? Math.max(0, at - step) : !inField && k === "Home" ? 0 : !inField && k === "End" ? ids.length - 1 : null
    if (to !== null && ids.length) { e.preventDefault(); return light(ids[to], true) }
    const typing = typed.current.s && Date.now() - typed.current.t < 700
    if (k === "Enter" || (k === " " && !inField && !typing)) { e.preventDefault(); if (!e.repeat) choose(lit); return }
    if (!inField && k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault()
      if (find) { field.current?.focus({ preventScroll: true }); return search(q + k) }
      typed.current = { s: typing ? typed.current.s + plain(k) : plain(k), t: Date.now() }
      const s = [...typed.current.s].every((c) => c === typed.current.s[0]) ? typed.current.s[0] : typed.current.s, order = [...lines.slice(at + (s.length === 1 ? 1 : 0)), ...lines], hit = order.find((l) => plain(l.name).startsWith(s))
      if (hit) light(hit.id, true)
    }
  }
  const search = (v: string) => { setQ(v); const first = v.trim() ? all.flatMap((g) => g.items).find((o) => fits(o, v)) : null; setLit(first?.id ?? (v.trim() ? null : picked[0] ?? null)); look2.current?.(first && !first.off ? first.id : null); list.current?.scrollTo({ top: 0 }) }
  const marks = all.some((g) => g.items.some((l) => l.icon || l.mark)), Search = look.icons.icons.search, inner = Math.max(5, look.radius - look.pad)
  const top = find && (
    <div style={{ padding: look.pad, paddingBottom: 0 }} className="shrink-0">
      <label data-ink style={{ borderRadius: inner }} className="flex h-9 cursor-text items-center gap-2.5 bg-wash px-2.5 focus-within:inset-ring focus-within:inset-ring-ink/25 pointer-coarse:h-11">
        <span className="grid size-[18px] shrink-0 place-items-center text-soft"><Search size={16} /></span>
        <input ref={field} tabIndex={out ? -1 : undefined} value={q} onChange={(e) => search(e.target.value)} role="combobox" aria-expanded aria-controls={`${base}list`} aria-activedescendant={lit ? `${base}${lit}` : undefined} aria-label={`Find in ${label}`} placeholder="Find" autoComplete="off" spellCheck={false} enterKeyHint="done"
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-soft pointer-coarse:text-[16px]" />
      </label>
    </div>
  )
  const foot = many && (
    <div className="shrink-0" style={{ padding: `0 ${look.pad}px ${look.pad}px` }}>
      <div data-ink className="mx-2.5 h-px bg-edge" />
      <div data-ink className="flex h-9 items-center justify-between ps-2.5 pt-[5px] text-[13px] text-soft pointer-coarse:h-11"><span className="tabular-nums" aria-live="polite">{picked.length ? `${picked.length} picked` : "None picked"}</span>
        <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => { if (picked.length) onClear?.() }} aria-disabled={!picked.length || undefined} style={{ borderRadius: inner }} className="h-[30px] px-2.5 font-medium text-ink transition-opacity duration-150 not-aria-disabled:hover:bg-wash aria-disabled:cursor-default aria-disabled:opacity-40 pointer-coarse:h-11">Clear</button></div>
    </div>
  )
  return (
    <Sheet box={box} style={style} look={look} out={out} onGone={onGone} still={still} top={top} foot={foot} list={list} lit={lit} watch={`${q}${seen}${lines.length}`} className="min-w-[160px]"
      props={{ onKeyDown, tabIndex: -1, "data-slot": "menu", "data-part": parts.sheet, "aria-label": label, ...(find ? { role: "dialog" } : { role: "listbox", id: `${base}list`, "aria-multiselectable": many || undefined, "aria-activedescendant": lit ? `${base}${lit}` : undefined }) }}
      rows={{ onPointerMove: move, onPointerLeave: (e) => { if (e.pointerType === "mouse" && !out) { setLit(null); look2.current?.(null) } }, onClick: (e) => choose(rowOf(e.target)), ...(find && { role: "listbox", id: `${base}list`, "aria-label": label, "aria-multiselectable": many || undefined }) }}>
      {shown.map((g, i) => (
        <div key={g.group || i} role="group" aria-label={g.name}>
          <Part name={g.name} first={i === 0} look={look} />
          {g.items.map((o) => <Row key={o.id} line={o} look={look} id={`${base}${o.id}`} role="option" lit={lit === o.id} on={picked.includes(o.id)} ticks marks={marks} style={o.style} data-part={parts[o.id]} />)}
        </div>
      ))}
      {!lines.length && <p className="px-2.5 py-2 leading-5 text-soft wrap-anywhere">Nothing called “{q.trim()}”</p>}
    </Sheet>
  )
}

/** Pick one of a few, or several. It opens with your pick just where it was, and shows what you point at before you take it. */
export function Select(props: SelectProps) {
  const { label, options, labelled, empty = "Choose", find: wantsFind, onLook, wide, name, icon, className = "", off, many, ...own } = props
  const look = useMenuLook(own), root = useRef<HTMLSpanElement>(null), pick = useRef<((el: Element) => void) | null>(null), o = useOpen(root), id = useId(), told = useId(), [how, setHow] = useState<How>("over")
  const flat = useMemo(() => parted(options).flatMap((g) => g.items), [options]), picked = many ? (props.value as string[]) : props.value ? [props.value as string] : [], find = wantsFind ?? flat.length > 9
  const show = (byHand?: boolean, keys?: boolean) => { setHow(many || find || !picked.length || matchMedia("(pointer: coarse)").matches ? "under" : "over"); o.show(byHand, keys) }
  const press = usePress(o.open, show, o.hide, (el) => pick.current?.(el))
  const taken = flat.filter((f) => picked.includes(f.id)), one = taken[0], Lead = icon && look.icons.icons[icon]
  const leadOf = (f?: Option): ReactNode => { const I = f?.icon && look.icons.icons[f.icon]; return f?.mark ? <span className="grid size-[18px] place-items-center overflow-hidden [&>*]:max-h-full [&>*]:max-w-full">{f.mark}</span> : I ? <I size={16} /> : Lead ? <Lead size={16} /> : undefined }
  const says = !one ? empty : many && taken.length > 1 ? `${taken.length} picked` : one.name
  const words = (text: string, style?: React.CSSProperties) => <>{labelled && <span className="text-soft">{label}</span>}<span className="truncate" style={style}>{text}</span></>
  return (
    <span ref={root} data-select className={`inline-flex ${wide ? "w-full max-w-full" : "max-w-[min(100%,280px)]"} ${className}`}>
      <button type="button" data-trigger data-part={own["data-part"]} role="combobox" aria-label={`${label}: ${many ? taken.map((t) => t.name).join(", ") || empty : says}`} aria-haspopup="listbox" aria-expanded={o.open} aria-controls={o.up ? `${id}list` : undefined} aria-disabled={off ? true : undefined} aria-describedby={off ? told : undefined} {...(off ? { title: off } : press)}
        className={`group ${TOUCH} max-w-full select-none ${wide ? "w-full" : ""} ${off ? "cursor-default" : ""}`} style={{ borderRadius: look.radius - look.pad }}>
        <Face look={look} open={o.open} icon={leadOf(one)} wide off={!!off}>
          <span className="grid min-w-0">
            {/* Room for the widest, so the button keeps its width whatever is picked. */}
            {!wide && flat.map((f) => <span key={f.id} aria-hidden data-slot="room" className="invisible col-start-1 row-start-1 flex h-0 gap-1.5 overflow-hidden" style={f.style}>{words(f.name, f.style)}</span>)}
            <span data-slot="name" className="col-start-1 row-start-1 flex min-w-0 gap-1.5">{words(says, taken.length === 1 ? one?.style : undefined)}</span>
          </span>
        </Face>
      </button>
      {off && <span id={told} hidden>{off}</span>}
      {o.up && <PickList id={id} label={label} options={options} look={look} how={how} from={() => root.current?.querySelector("[data-trigger]")} picked={picked} many={!!many} find={find} out={o.out} onGone={o.gone} onDone={o.hide} pick={pick} onLook={onLook} takes={o.takes}
        onPick={(v) => { if (props.many) props.onChange(props.value.includes(v) ? props.value.filter((x) => x !== v) : [...props.value, v]); else props.onChange(v) }} onClear={() => { if (props.many) props.onChange([]) }} />}
      {name && picked.map((v) => <input key={v} type="hidden" name={name} value={v} />)}
    </span>
  )
}
