"use client"

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react"
import { Work } from "@/components/buttons/work"
import { iconSets, type IconSet } from "@/components/icons"
import taste from "./menus.taste.json"
import { Keys, useApple } from "./keys"
import { useEdges, useRoll, useSkin } from "./roll"
import type { Finish, Line, Look, Motion } from "./types"

const ALL: Motion = { roll: true, glide: true, swap: true, heat: true }
export function useMenuLook(own: Look) {
  const finish: Finish = own.finish ?? "compact", icons = own.icons ?? "dots", f = taste.finishes[finish]
  return { finish, icons: (typeof icons === "string" ? iconSets[icons] : icons) as IconSet, motion: { ...ALL, ...own.motion } as Motion, radius: f.radius, pad: f.gap, material: own.material ?? "solid", clear: own.clear, size: own.size ?? "medium", kind: own.kind ?? "quiet" }
}
export type Seen = ReturnType<typeof useMenuLook>

/** One light for all rows. It goes with you instead of going out here and on there. */
function useLight(list: RefObject<HTMLElement | null>, lit: string | null, watch: unknown) {
  const [at, setAt] = useState<{ top: number; height: number } | null>(null)
  useLayoutEffect(() => {
    const row = lit && list.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(lit)}"]`)
    setAt(row ? { top: row.offsetTop, height: row.offsetHeight } : null)
  }, [list, lit, watch])
  return at
}

const RIM = "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:p-px after:bg-[linear-gradient(135deg,rgb(255_255_255/var(--rim)),rgb(255_255_255/calc(var(--rim)*.2))_35%_65%,rgb(255_255_255/calc(var(--rim)*.7)))] after:[mask:linear-gradient(#000_0_0)_content-box_exclude,linear-gradient(#000_0_0)]"

type SheetProps = {
  box: RefObject<HTMLDivElement | null>; style: CSSProperties; look: Seen; out: boolean; onGone: () => void
  /** What is lit, and what the light should look at again when it changes. */
  lit: string | null; watch: unknown
  /** Drawn on top, for a menu that is one piece with its button. */
  head?: ReactNode; foot?: ReactNode; top?: ReactNode
  /** Laid flat in the page, to look at. */
  still?: boolean
  children: ReactNode; className?: string; list: RefObject<HTMLDivElement | null>
  props: React.HTMLAttributes<HTMLDivElement> & { [k: `data-${string}`]: string | undefined }
  rows?: React.HTMLAttributes<HTMLDivElement>
}

/** The sheet all of them are written on: it rolls out, holds the rows, and carries the light. */
export function Sheet({ box, style, look, out, onGone, lit, watch, head, foot, top, still, children, className = "", list, props, rows }: SheetProps) {
  const { radius, pad, motion } = look, skin = useRef<HTMLSpanElement>(null), [flat, setFlat] = useState(!!still), at = useLight(list, lit, watch), ready = still || style.visibility !== "hidden"
  useRoll(box, { ready: ready && !still, on: motion.roll, out, onGone, onFlat: () => setFlat(true) })
  useEdges(list, motion.roll, `${ready}${watch}`)
  const s = useSkin(skin, look.material, look.clear, flat, box)
  return (
    <div ref={box} popover={still ? undefined : "manual"} inert={out || undefined} data-panel data-slot="panel" data-see={s.see || undefined} data-out={out || undefined} onContextMenu={(e) => e.preventDefault()} {...props}
      style={{ ...style, borderRadius: radius, ...(s.see && { "--color-soft": "color-mix(in oklab, var(--color-ink) 84%, transparent)" }) } as CSSProperties}
      className={`isolate m-0 flex max-w-[min(340px,calc(100vw-16px))] flex-col border-0 bg-transparent p-0 text-start text-sm text-ink outline-none select-none [-webkit-touch-callout:none] ${still ? "relative w-full" : "fixed inset-auto z-50 w-max overflow-visible"} ${out ? "pointer-events-none" : ""} ${className}`}>
      <span aria-hidden data-slot="shadow" className={`pointer-events-none absolute inset-0 -z-30 rounded-[inherit] ${s.see ? "shadow-[0_10px_34px_-10px_rgb(20_15_10/.34),0_2px_6px_rgb(20_15_10/.1)]" : "shadow-soft in-data-rolling:shadow-[0_1px_2px_rgb(30_20_10/.05),0_8px_18px_-6px_rgb(30_20_10/.1),0_24px_40px_-18px_rgb(30_20_10/.16)]"} ${s.see ? "[clip-path:path(evenodd,'M-80_-80H2000V2000H-80Z')]" : ""}`} />
      <span aria-hidden ref={skin} data-slot="skin" data-lens={s.lens} style={s.style} className={`pointer-events-none absolute inset-0 -z-20 rounded-[inherit] contrast-more:bg-shell! forced-colors:border [@media(prefers-reduced-transparency:reduce)]:bg-shell! [@media(prefers-reduced-transparency:reduce)]:backdrop-filter-none! ${s.see ? `[--rim:light-dark(.8,.3)] shadow-[0_0_0_.5px_light-dark(rgb(30_25_20/.14),rgb(0_0_0/.4))] ${flat ? `${RIM} ${motion.roll ? "after:[animation:comes-up_.2s] motion-reduce:after:animate-none" : ""}` : ""}` : ""}`}>
        {/* A drum is darker where it turns away. */}
        <span data-slot="shade" style={{ opacity: 0 }} className="absolute inset-x-0 bg-[linear-gradient(light-dark(rgb(40_30_20/.24),rgb(0_0_0/.55)),transparent_36%_64%,light-dark(rgb(40_30_20/.24),rgb(0_0_0/.55)))]" />
      </span>
      <svg aria-hidden data-slot="line" className="pointer-events-none absolute -top-12 -left-12 -z-10 size-px overflow-visible fill-none stroke-edge"><path /></svg>
      {head}
      {top}
      <div ref={list} data-slot="rows" {...rows} style={{ padding: pad, scrollPaddingBlock: 40 }} className="hold-scroll relative min-h-0 flex-1 overflow-x-clip overflow-y-auto [scrollbar-width:none] in-data-[rolling='']:overflow-visible">
        {at && <span aria-hidden data-slot="corner" data-light style={{ top: 0, left: pad, right: pad, height: at.height, transform: `translateY(${at.top}px)`, borderRadius: Math.max(5, radius - pad) }}
          className={`pointer-events-none absolute -z-1 bg-[color-mix(in_oklab,var(--color-ink)_8%,transparent)] in-data-rolling:opacity-0 forced-colors:border ${motion.glide ? "transition-[transform,height,opacity] duration-140 ease-out motion-reduce:transition-none" : ""}`} />}
        {children}
      </div>
      {foot}
      {s.filter}
    </div>
  )
}

export type RowState = { /** What stands in place of the name for a moment. */ says?: string; busy?: boolean; failed?: boolean; heat?: number; filling?: boolean; /** Half way, to look at. */ at?: number }
type RowProps = {
  line: Line; look: Seen; role: "menuitem" | "menuitemcheckbox" | "option" | "presentation"; id: string; lit: boolean
  /** On, or picked. Undefined for a line that is neither. */
  on?: boolean; /** Other lines here can be on, so room is kept for the tick. */ ticks?: boolean
  marks?: boolean; /** Some here have a mark, so the icons stand in the same column as those. */ roomy?: boolean; style?: CSSProperties; keys?: string; more?: boolean; opened?: boolean; state?: RowState; end?: ReactNode
  "data-part"?: string
}

/** One line: what it is, what it means, and at its end whether it is on, its keys, or that there is more behind it. */
export function Row({ line, look, role, id, lit, on, ticks, marks, roomy, style, keys, more, opened, state = {}, end, ...rest }: RowProps) {
  const { icons, motion, radius, pad } = look, mac = useApple(), Icon = state.says && !state.failed && !state.filling && state.heat === undefined ? icons.icons.done : state.failed ? icons.icons.trouble : line.icon && icons.icons[line.icon], Tick = icons.icons.done, Next = icons.icons.next
  const off = !!line.off, note = line.off || line.note, big = !!line.mark
  return (
    <div id={id} role={role} data-slot="row" data-id={line.id} data-part={rest["data-part"]} data-lit={lit || undefined} aria-disabled={off || undefined} aria-busy={state.busy || undefined}
      aria-selected={role === "option" ? !!on : undefined} aria-checked={role === "menuitemcheckbox" ? !!on : undefined} aria-haspopup={more ? "menu" : undefined} aria-expanded={more ? !!opened : undefined} aria-keyshortcuts={keys && mac !== null ? keys.split("+").map((k) => (k === "mod" ? (mac ? "Meta" : "Control") : k === "alt" ? "Alt" : k === "shift" ? "Shift" : k === "ctrl" ? "Control" : k)).join("+") : undefined}
      style={{ borderRadius: Math.max(5, radius - pad) }}
      className={`relative overflow-clip in-data-rolling:overflow-visible ${off ? "cursor-default" : "cursor-pointer"} pointer-coarse:min-h-11 ${note || big ? "min-h-11" : "min-h-9"} flex ${off ? "text-dim" : ""}`}>
      {/* Hot, because it is happening while you hold. */}
      {state.heat !== undefined && <span aria-hidden data-slot="fill" style={{ "--hold": `${state.heat}ms`, ...(state.at !== undefined && { transform: `scaleX(${state.at})` }) } as CSSProperties}
        className={`absolute inset-0 origin-left bg-hot/30 rtl:origin-right ${state.at !== undefined ? "" : `hold-fill ${state.filling ? "scale-x-100" : "scale-x-0"} ${motion.heat ? "" : "in-steps"}`}`} />}
      <div data-ink className={`relative flex w-full min-w-0 items-center gap-2.5 px-2.5 py-1.5`}>
        {(Icon || line.mark || marks) && <span data-slot="lead" className={`grid shrink-0 place-items-center ${big ? "size-7" : roomy ? "h-[18px] w-7" : "size-[18px]"} ${off ? "opacity-60" : on || lit ? "" : big ? "" : "text-soft"}`}>{state.busy && line.icon ? <Work name={line.icon} icons={icons} size={16} moves={motion.heat} /> : state.says && Icon ? <Icon size={16} /> : line.mark ?? (Icon && <Icon size={16} />)}</span>}
        <span className="min-w-0 flex-1 leading-5">
          <span className="grid">
            <span data-slot="name" style={state.busy && !line.icon ? { ...style, "--said": "var(--color-ink)" } as CSSProperties : style} className={`col-start-1 row-start-1 line-clamp-2 font-medium wrap-anywhere ${state.busy && !line.icon ? "words-lit" : ""} ${motion.swap ? "transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none" : ""} ${state.says ? "-translate-y-2 opacity-0" : ""}`}>{line.name}</span>
            {state.says && <span data-slot="says" className={`col-start-1 row-start-1 truncate font-medium ${motion.swap ? "animate-swap motion-reduce:animate-none" : ""}`}>{state.says}</span>}
          </span>
          {note && <span data-slot="note" className="block text-[13px] leading-[18px] text-pretty text-soft">{note}</span>}
        </span>
        {end}
        {keys && <Keys keys={keys} className="ps-5" />}
        {more && <span className="-me-1 text-soft rtl:-scale-x-100"><Next size={14} /></span>}
        {ticks && <span data-slot="tick" className={`transition-[scale,opacity] duration-200 ease-spring motion-reduce:transition-none ${on ? "" : "scale-50 opacity-0"}`}><Tick size={16} /></span>}
      </div>
    </div>
  )
}

/** What parts one group from the next: a line, and a name if it has one. */
export function Part({ name, first, look }: { name?: string; first: boolean; look: Seen }) {
  return <>
    {!first && <div role="separator" data-slot="hair" style={{ marginInline: 10, marginBlock: look.pad }} className="h-px"><div data-ink className="h-px bg-edge" /></div>}
    {name && <div role="presentation" className="flex h-7 items-center px-2.5 text-[13px] text-soft"><div data-ink className="w-full truncate">{name}</div></div>}
  </>
}
