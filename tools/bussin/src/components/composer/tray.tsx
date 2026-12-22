"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { useComposer } from "./composer"
import taste from "./composer.taste.json"
import { useGone } from "./gone"
import { Grow } from "./grow"
import { Peek } from "./peek"
import { landed, LIP, Pocket, type PocketHandle } from "./pocket"
import { REACH } from "./reach"
import type { Attachment } from "./types"

/** Runs round the edge of whatever it sits in, from the top left corner. */
export function Ring({ value, radius, smooth }: { value: number; radius: string; smooth: boolean }) {
  return (
    <svg className="pointer-events-none absolute inset-0 size-full overflow-visible fill-none stroke-hot" aria-hidden>
      <rect x="1" y="1" pathLength="1" strokeWidth="2" strokeLinecap="round" strokeDasharray={`${Math.max(0.004, value)} 1.1`}
        style={{ width: "calc(100% - 2px)", height: "calc(100% - 2px)", rx: `calc(${radius} - 1px)`, transition: smooth ? `stroke-dasharray ${taste.motion.ring.ms}ms linear` : undefined }} />
    </svg>
  )
}

/** Shortens the middle. The start says which file, the ending says what kind. */
const shorten = (name: string, most = 16) => {
  if (name.length <= most) return name
  const dot = name.lastIndexOf("."), end = dot > 0 && name.length - dot < 7 ? name.slice(Math.max(0, dot - 2)) : name.slice(-3)
  return `${name.slice(0, most - end.length - 1).trimEnd()}…${end}`
}

const TILE_R = "calc(var(--r) - var(--gap))"

function Tile({ item, onRemove }: { item: Attachment; onRemove: (wide: number) => void }) {
  const { icons, motion, onRetry } = useComposer()
  const Icon = icons.icons[item.icon], Close = icons.icons.close
  const going = item.progress !== undefined && !item.failed
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  return (
    <>
      {(item.text !== undefined || item.preview || item.holds) && <button ref={opener} type="button" aria-label={`Open ${item.name}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}
        className="absolute inset-0 z-1 rounded-[inherit] -outline-offset-2 hover:bg-wash aria-expanded:bg-wash" />}
      {open && <Peek item={item} opener={opener} onClose={() => setOpen(false)} />}
      {item.preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.preview} alt={item.name} draggable={false} className={`size-(--tile) rounded-[inherit] object-cover transition-[filter] duration-500 ${going ? "opacity-60 grayscale" : ""}`} />
      ) : (
        <div className={`relative flex h-full min-w-[132px] ${item.text !== undefined || item.holds ? "pointer-events-none" : ""} items-center gap-2 pr-9 pl-1 @max-md/composer:min-w-[116px] @max-md/composer:pr-8`}>
          <span className="grid aspect-square h-[calc(var(--tile)-8px)] shrink-0 place-items-center rounded-[max(4px,calc(var(--r)-var(--gap)-4px))] bg-wash text-soft"><Icon size={17} /></span>
          <span className="min-w-0 flex-1 text-[13px] leading-[17px] @max-md/composer:text-[12.5px] @max-md/composer:leading-4">
            <span className="block truncate font-medium" title={item.name}>{item.text === undefined ? shorten(item.name) : item.name}</span>
            {item.failed
              ? <span className="block truncate text-soft">Failed. <button type="button" onClick={() => onRetry?.(item)} className="font-medium text-ink underline underline-offset-2">Try again</button></span>
              : <span className={`block truncate tabular-nums ${going ? "text-hot-ink" : "text-dim"}`}>{going ? `${Math.round(item.progress! * 100)}%` : <bdi>{item.detail}</bdi>}</span>}
          </span>
        </div>
      )}
      <button type="button" onClick={(e) => onRemove(e.currentTarget.closest("li")!.offsetWidth)} aria-label={`Remove ${item.name}`}
        className={`${REACH} absolute! z-2 grid place-items-center rounded-full ${item.preview ? "top-1 right-1 size-[18px] bg-black/55 text-white" : "inset-y-0 right-1.5 my-auto size-6 text-dim hover:bg-wash hover:text-ink"}`}>
        <Close size={12} />
      </button>
      {going && <Ring value={item.progress!} radius={TILE_R} smooth={motion.ring} />}
    </>
  )
}

/**
 * Files waiting to be sent. A removed one leaves its place behind, holding Undo where the cross was,
 * and the row closes up only once the pointer has left.
 */
export function ComposerTray() {
  const { draft, change, icons, motion, finish, dropping, fallen, hand, refused, dismiss, tray } = useComposer()
  const { list, leave, back, watch } = useGone(draft.attachments, motion.settle)
  const row = useRef<HTMLUListElement>(null)
  // Fades the end of the row while there is more to scroll to.
  const more = () => { const el = row.current; el?.toggleAttribute("data-more", el.scrollWidth - el.clientWidth - el.scrollLeft > 4) }
  useEffect(() => { more(); addEventListener("resize", more); return () => removeEventListener("resize", more) })
  // Without a tray there is nowhere to put a long paste, so then it stays text.
  useEffect(() => { tray.current = true; return () => { tray.current = false } }, [tray])
  const Undo = icons.icons.undo
  // The pocket stays up until the last one is in it, and a folder has been read.
  const pocket = useRef<PocketHandle>(null), [catching, setCatching] = useState<number | null>(null), late = useRef(new Map<string, number>())
  if (fallen && motion.drop && late.current.get("n") !== fallen.n) { late.current = new Map([["n", fallen.n], ["at", performance.now()]]) }
  const drawn = useRef({ n: -1, papers: 0 })
  useEffect(() => { hand.current = (at) => pocket.current?.point(at); return () => { hand.current = null } }, [hand])
  useEffect(() => {
    if (!fallen || !motion.drop) return
    const was = drawn.current.n === fallen.n ? drawn.current.papers : 0
    drawn.current = { n: fallen.n, papers: fallen.papers.length }
    if (fallen.papers.length > was) { if (row.current) row.current.scrollLeft = row.current.scrollWidth; const last = [...(row.current?.querySelectorAll<HTMLElement>("[data-slot=tile]") ?? [])].filter((li) => fallen.before.has(li.dataset.id!)).at(-1), el = row.current; pocket.current?.fall(fallen.papers.slice(was), fallen.from, last && el ? last.offsetLeft + last.offsetWidth - el.scrollLeft : 0) }
  }, [fallen, motion.drop])
  useEffect(() => {
    if (!fallen || !motion.drop) return
    setCatching(fallen.n)
    if (fallen.reading) return
    const id = setTimeout(() => setCatching(null), Math.max(0, landed(fallen.papers.length - 1) + 130 - (performance.now() - (late.current.get("at") ?? 0))))
    return () => clearTimeout(id)
  }, [fallen, motion.drop])
  // New ones stand at the end, so that is what the row shows.
  const many = list.length + refused.length, had = useRef(many)
  useEffect(() => { const el = row.current; if (el && many > had.current && (had.current || fallen)) el.scrollTo({ left: el.scrollWidth, behavior: motion.drop ? "smooth" : "instant" }); had.current = many }, [many, fallen, motion.drop])
  /** How long a new tile waits under the cloth: until its own sheet is in. */
  const wait = (id: string) => {
    if (!fallen || !motion.drop || catching === null || fallen.before.has(id)) return late.current.get(id)
    if (!late.current.has(id)) late.current.set(id, Math.max(0, landed(late.current.size - 2) - (performance.now() - late.current.get("at")!)))
    return late.current.get(id)
  }
  const open = dropping > 0 || catching !== null
  const empty = !list.length && !refused.length && !open

  return (
    <div className="relative z-1">
    <Grow smooth={motion.settle}>
    {!empty && <ul ref={row} onScroll={more} data-part="tray" aria-label="Attached files"
      {...watch}
      style={{ paddingBottom: open ? LIP - 2 : 0 }}
      className="flex min-h-[calc(var(--tile)+var(--gap))] overflow-x-auto overscroll-x-contain rounded-t-(--r) p-(--gap) [scrollbar-width:none] data-more:mask-[linear-gradient(to_right,#000_calc(100%-48px),transparent)]">
      {list.map(({ item, shut, was, wide }, i) => (
        <li key={item.id} data-slot="tile" data-id={item.id} data-shut={shut}
          style={{ borderRadius: TILE_R, animation: wait(item.id) === undefined ? undefined : `from-pocket 380ms ${Math.round(wait(item.id)!)}ms cubic-bezier(.2,1.25,.4,1) backwards`, transitionDuration: motion.settle ? `${taste.motion.settle.ms}ms` : "0ms" }}
          className={`relative mr-1.5 h-(--tile) max-w-[204px] shrink-0 overflow-hidden transition-[max-width,margin,opacity] ease-out data-shut:mr-0 data-shut:max-w-0 data-shut:opacity-0 ${was ? "" : item.preview ? "" : "bg-well inset-ring inset-ring-edge"}`}>
          {was ? (
            <div style={{ width: wide }} className="relative h-full rounded-[inherit] border border-dashed border-line">
              {!item.preview && <span className="absolute inset-y-0 left-3 flex items-center text-[13px] text-soft">Removed</span>}
              <button type="button" autoFocus aria-label={`Bring back ${item.name}`}
                onClick={() => change({ attachments: back(i) })}
                className={`${REACH} absolute! grid place-items-center rounded-full text-ink hover:bg-wash ${item.preview ? "top-[3px] right-[3px] size-5" : "inset-y-0 right-[5px] my-auto size-6"}`}>
                <Undo size={14} />
              </button>
            </div>
          ) : (
            <Tile item={item} onRemove={(wide) => {
              leave(item, i, wide)
              change({ attachments: draft.attachments.filter((a) => a.id !== item.id) })
            }} />
          )}
        </li>
      ))}
      {refused.map((r) => {
        const Icon = icons.icons[r.icon], Close = icons.icons.close
        return (
          <li key={r.id} data-slot="refused" style={{ borderRadius: TILE_R, animation: motion.drop ? `from-pocket 320ms ${landed(0) + 340}ms ease-out backwards` : undefined }} className="relative mr-1.5 flex h-(--tile) max-w-[204px] shrink-0 items-center gap-2 border border-dashed border-line pr-9 pl-2.5 text-[13px] leading-[17px]">
            <span className="shrink-0 text-dim"><Icon size={17} /></span>
            <span className="min-w-0"><span className="block truncate font-medium text-soft" title={r.name}>{shorten(r.name)}</span><span className="block truncate text-soft">{r.why}</span></span>
            <button type="button" onClick={() => dismiss(r.id)} aria-label={`Put ${r.name} away`} className={`${REACH} absolute! inset-y-0 right-[5px] my-auto grid size-6 place-items-center rounded-full text-dim hover:bg-wash hover:text-ink`}><Close size={12} /></button>
          </li>
        )
      })}
    </ul>}
    </Grow>
    <Pocket ref={pocket} open={open} moves={motion.drop} icons={icons} ground={finish === "outline" ? "var(--color-page)" : "var(--color-shell)"}
      says={dropping > 1 ? `Let go to add all ${dropping}` : dropping ? "Let go to add it" : fallen?.reading ? `Looking through ${fallen.reading}` : ""} />
    </div>
  )
}
