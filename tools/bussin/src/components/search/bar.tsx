"use client"

import { useEffect, useRef } from "react"
import { REACH } from "@/components/composer/reach"
import { Keys } from "@/components/menus/keys"
import { Work } from "@/components/buttons/work"
import { reveal } from "@/lib/sight"
import { useSearch } from "./kit"

export type BarSize = "small" | "medium" | "large"
/** Shut, open, and how large its words are. `pad` is where its icon starts while it is shut. */
export const BARS = { small: { shut: 36, open: 44, pad: 10, text: "text-sm" }, medium: { shut: 44, open: 48, pad: 14, text: "text-[.9375rem]" }, large: { shut: 56, open: 60, pad: 18, text: "text-[1.0625rem]" }, palette: { shut: 36, open: 56, pad: 10, text: "text-base" } } as const
const TOKEN = "group/token relative flex h-[26px] max-w-44 shrink-0 items-center gap-1.5 rounded-[8px] bg-ink/8 ps-1.5 pe-2 text-[.8125rem] font-medium text-ink outline-none transition-colors hover:bg-ink/14 focus-visible:outline-2 focus-visible:outline-ink pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-[9px]"

/** What you type, and what it is narrowed down to. The keyboard is always here, whatever is lit below. */
export function SearchBar({ size = "medium", open, stays }: { size?: BarSize | "palette"; /** Drawn as it is when it is open. */ open?: boolean; /** There is nothing to close. */ stays?: boolean }) {
  const k = useSearch(), out = open ?? k.open, row = useRef<HTMLDivElement>(null), B = BARS[size], I = k.icons.icons, works = !!k.query && !!k.late?.some((l) => l.state === "looking"), Back = I.back, Close = I.close, deep = k.path.length > 0, tokens = deep ? [] : k.on.flatMap((id) => k.filters?.find((f) => f.id === id) ?? [])
  useEffect(() => { reveal(row.current?.lastElementChild) }, [k.on, k.path.length])
  const shutPad = B.pad, here = k.path.at(-1), DeepIcon = here ? I[here.level?.icon ?? here.asks!.icon] : null, icon = size === "small" ? 16 : 18
  const again = () => k.field.current?.focus()
  return (
    <div data-slot="bar" data-part="bar" style={{ height: out ? B.open : B.shut, paddingInlineStart: out ? k.look.gap + 8 : shutPad, paddingInlineEnd: out ? k.look.gap + 4 : Math.max(4, shutPad - 6) }}
      onPointerDown={(e) => { if ((e.target as Element).closest("button, input")) return; e.preventDefault(); again(); k.setOpen(true) }}
      className="@container/bar relative z-10 flex cursor-text items-center gap-1">
      <div data-slot="bar-start" className="flex min-w-0 flex-1 items-center">
        {deep
          ? <button type="button" aria-label="Back" onPointerDown={(e) => e.preventDefault()} onClick={k.back} data-slot="bar-icon" className={`${REACH} me-2.5 grid size-8 shrink-0 place-items-center rounded-[10px] text-soft hover:bg-wash hover:text-ink rtl:-scale-x-100`}><Back size={icon} /></button>
          : <span data-slot="bar-icon" className={`grid shrink-0 origin-[0_50%] place-items-center text-soft rtl:origin-[100%_50%] ${out ? "me-2.5 w-8" : size === "large" ? "me-3" : "me-2"}`}>{works && k.moves.work ? <Work name="search" icons={k.icons} size={icon} /> : <I.search size={icon} />}</span>}
        <div data-slot="bar-words" className="flex min-w-0 flex-1 origin-[0_50%] items-center rtl:origin-[100%_50%]">
        {(tokens.length > 0 || here) && (
          <div ref={row} data-part="tokens" className="fade-aside me-2 flex max-w-[calc(100%-5.5rem)] shrink-0 gap-1 overflow-x-auto [scrollbar-width:none]">
            {here && DeepIcon && <span className={`${TOKEN} pointer-events-none`}><DeepIcon size={14} /><span className="truncate">{here.level?.name ?? here.asks!.name}</span></span>}
            {tokens.map((f) => { const Icon = f.icon ? I[f.icon] : null; return (
              <button key={f.id} type="button" data-part="token" aria-label={`Take away ${f.name}`} onPointerDown={(e) => e.preventDefault()} onClick={() => { k.flip(f.id); again() }} className={TOKEN}>
                {Icon && <span className="relative size-3.5"><span className="absolute inset-0 group-hover/token:opacity-0"><Icon size={14} /></span><span className="absolute inset-0 opacity-0 group-hover/token:opacity-100"><Close size={14} /></span></span>}{/* Side by side where it is narrow, their pictures are enough: the words need the room. */}<span className={`truncate ${Icon && tokens.length > 1 ? "@max-[440px]/bar:hidden" : ""}`}>{f.name}</span>
              </button>
            ) })}
          </div>
        )}
        <input ref={k.field} value={k.query} onChange={(e) => k.onType(e.target.value)} onKeyDown={k.onKeyDown} onClick={() => k.setOpen(true)} placeholder={k.hint} aria-label={k.label ?? "Search"} role="combobox" aria-expanded={k.open} aria-haspopup="listbox" aria-autocomplete="list" aria-controls={`${k.uid}list`} aria-activedescendant={k.open && k.lit ? `${k.uid}${k.lit}` : undefined}
          dir={k.query ? "auto" : undefined} enterKeyHint={k.asks ? "done" : "go"} type="text" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
          className={`h-full min-h-7 min-w-12 flex-1 truncate bg-transparent text-ink outline-none placeholder:text-dim ${B.text} pointer-coarse:text-base`} />
        </div>
      </div>
      <div data-slot="bar-end" className="flex shrink-0 items-center gap-1">
        {k.offer && <button type="button" data-part="hint" onPointerDown={(e) => e.preventDefault()} onClick={() => { k.take(); again() }} className={`${REACH} flex h-7 items-center gap-1.5 rounded-[8px] px-2 text-[.8125rem] text-soft hover:bg-wash hover:text-ink @max-[440px]/bar:max-w-36 @max-[330px]/bar:hidden ${tokens.length ? "@max-[440px]/bar:hidden" : ""}`}><kbd className="font-sans text-dim pointer-coarse:hidden">Tab</kbd><span className="truncate font-medium text-ink">{k.offer.filter.name}</span><span className="text-dim tabular-nums">{k.offer.n}</span></button>}
        {k.voice && !k.offer && (k.open || size !== "palette") && <Mic />}
        {k.open && stays && !k.query && !k.on.length ? null : k.open ? <button type="button" data-slot="shut" aria-label={k.query || k.on.length ? "Clear" : "Close"} onPointerDown={(e) => e.preventDefault()} onClick={() => { if (k.query || k.on.length) { k.clean(); again() } else k.close() }} className={`${REACH} grid size-8 place-items-center rounded-[10px] text-soft hover:bg-wash hover:text-ink pointer-coarse:size-10`}><Close size={16} /></button>
          : k.keys && <Keys keys={k.keys} className="px-1.5 text-dim! pointer-coarse:hidden" />}
      </div>
    </div>
  )
}

/** Says it instead of typing it. The ring is as wide as you are loud. */
function Mic() {
  const k = useSearch(), v = k.voice!, ring = useRef<HTMLSpanElement>(null), level = useRef(v.level), Icon = k.icons.icons.mic
  useEffect(() => { level.current = v.level })
  useEffect(() => {
    if (!v.on) return
    let id = 0
    const go = () => { if (ring.current) ring.current.style.transform = `scale(${(0.8 + Math.min(1, level.current()) * 0.45).toFixed(3)})`; id = requestAnimationFrame(go) }
    go()
    return () => cancelAnimationFrame(id)
  }, [v.on])
  return (
    <button type="button" aria-label={v.on ? "Stop listening" : "Say it"} aria-pressed={v.on} title={v.problem} onPointerDown={(e) => e.preventDefault()} onClick={() => { if (v.on) v.stop(); else { k.setOpen(true); v.start() } k.field.current?.focus() }} className={`${REACH} relative grid size-8 place-items-center rounded-[10px] pointer-coarse:size-10 ${v.on ? "text-hot" : v.problem ? "text-dim" : "text-soft hover:bg-wash hover:text-ink"}`}>
      {v.on && <span ref={ring} aria-hidden className="absolute inset-0 rounded-full bg-hot/16" />}<span className="relative"><Icon size={16} /></span>
    </button>
  )
}

/** What it can be narrowed down to, with how many there would be. What finds nothing is dimmed, and stays where it is. */
export function SearchFilters() {
  const k = useSearch(), all = k.filters?.filter((f) => !f.quiet || k.on.includes(f.id)) ?? []
  if (!all.length || k.path.length || k.peek) return null
  return (
    <div role="group" aria-label="Narrow it down" data-part="filters" style={{ paddingInline: k.look.gap + 8 }} className="fade-aside flex shrink-0 gap-1 overflow-x-auto pt-0.5 pb-2 [scrollbar-width:none]">
      {all.map((f) => { const on = k.on.includes(f.id), n = k.counts[f.id] ?? 0, Icon = f.icon ? k.icons.icons[f.icon] : null; return (
        <button key={f.id} type="button" data-part="filter" aria-pressed={on} onPointerDown={(e) => e.preventDefault()} onClick={() => { k.flip(f.id); k.field.current?.focus({ preventScroll: true }) }}
          className={`${REACH} flex h-[30px] shrink-0 items-center gap-1.5 rounded-[9px] px-2.5 text-[.8125rem] font-medium transition-colors ${on ? "bg-ink text-page" : n ? "bg-wash text-ink hover:bg-ink/10" : "bg-wash/60 text-dim"}`}>
          {Icon && <Icon size={14} />}{f.name}<span className={`font-normal tabular-nums ${on ? "text-page/75" : "text-dim"}`}>{n > 999 ? `${(n / 1000).toFixed(n > 9999 ? 0 : 1)}k` : n}</span>
        </button>
      ) })}
    </div>
  )
}
