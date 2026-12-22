"use client"

import { useLayoutEffect, type ReactNode } from "react"
import type { IconName, IconSet } from "@/components/icons"
import { useDock } from "@/lib/dock"
import { reveal } from "@/lib/sight"

export type Item = { id: string; name: string; note?: string; icon?: IconName; group?: string; end?: ReactNode; /** For something that can be on or off. */ on?: boolean }

/** The letters that matched, in ink. The rest stays quiet. */
function Match({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1
  if (at < 0) return <>{text}</>
  return <><span className="text-soft">{text.slice(0, at)}</span>{text.slice(at, at + query.length)}<span className="text-soft">{text.slice(at + query.length)}</span></>
}

type MenuProps = {
  id: string; label: string; items: Item[]; active: number; onActive: (i: number) => void; onPick: (i: number) => void
  icons: IconSet; query?: string; checked?: string; grow: boolean; empty?: string
  /** What opened it. The menu lines up with this. */
  anchor: () => DOMRect | undefined
  /** What the numbers at the end of each row count. */
  unit?: string
  align?: "start" | "end"
  /** Opens outside the composer, because someone is typing in it. */
  clear?: boolean
}

/**
 * A list that opens out of its cause: right on the button that opened it, or clear of the composer
 * when you are typing. Whoever opened it keeps the keyboard, so typing never stops.
 */
export function Menu({ id, label, items, active, onActive, onPick, icons, query = "", checked, grow, empty, anchor, unit, align = "start", clear }: MenuProps) {
  const { box, style } = useDock(anchor, align, 300, clear)
  // Keyboard moves can go past the edge of the list.
  useLayoutEffect(() => { reveal(box.current?.querySelector("[aria-selected=true]")) }, [active, box])

  return (
    <div ref={box} id={id} role="listbox" aria-label={label} data-slot="menu"
      onPointerDown={(e) => e.preventDefault() /* the field keeps the keyboard */}
      style={style}
      className={`absolute z-20 flex w-[min(330px,calc(100%+16px))] flex-col overflow-hidden rounded-(--r) bg-shell text-sm shadow-soft ${grow ? "animate-grow" : ""}`}>
      <div role="presentation" className="min-h-0 fade-more scroll-pb-7 overflow-y-auto overscroll-contain p-[5px] [scrollbar-width:none]">
      {items.map((it, i) => {
        const Icon = it.icon && icons.icons[it.icon]
        return (
          <div key={it.id} role="presentation">
            {it.group && it.group !== items[i - 1]?.group && <div role="presentation" className="flex justify-between px-2.5 pt-2 pb-1 text-[12px] text-dim"><span>{it.group}</span>{i === 0 && unit}</div>}
            <div id={`${id}-${i}`} role="option" aria-selected={i === active}
              onPointerMove={() => i !== active && onActive(i)} onClick={() => onPick(i)}
              className="flex min-h-8 cursor-pointer items-center gap-2.5 rounded-[max(5px,calc(var(--r)-5px))] px-2.5 py-1.5 aria-selected:bg-wash pointer-coarse:min-h-11">
              {Icon && <span className="text-soft"><Icon size={16} /></span>}
              <span className="flex min-w-0 flex-1 flex-col leading-5">
                <span className="truncate font-medium"><Match text={it.name} query={query} /></span>
                {it.note && <span className="truncate text-[13px] text-soft">{it.note}</span>}
              </span>
              {it.end && <span className="shrink-0 text-[13px] text-dim tabular-nums">{it.end}</span>}
              {it.on && <span className="shrink-0"><icons.icons.done size={15} /></span>}
              {checked !== undefined && <span className={`shrink-0 ${checked === it.id ? "" : "invisible"}`}><icons.icons.done size={15} /></span>}
            </div>
          </div>
        )
      })}
      {!items.length && <p className="px-2.5 py-1.5 leading-5 text-soft">{empty}</p>}
      </div>
    </div>
  )
}

/** Moves through a list from a keyboard that stays elsewhere. Returns true if it used the key. */
export const steer = (e: { key: string; preventDefault: () => void }, count: number, active: number, go: { to: (i: number) => void; pick: () => void; shut: () => void }) => {
  const move = { ArrowDown: 1, ArrowUp: -1 }[e.key]
  if (move && count) go.to((active + move + count) % count)
  else if ((e.key === "Enter" || e.key === "Tab") && count) go.pick()
  else if (e.key === "Escape") go.shut()
  else return false
  e.preventDefault()
  return true
}
