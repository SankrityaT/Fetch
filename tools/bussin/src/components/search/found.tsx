"use client"

import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { iconSets } from "@/components/icons"
import { createIndex, hitOf, marksOf, wordsOf, type Hit, type Mark } from "./find"
import { Lead, Lit } from "./list"
import { pull } from "./pull"
import taste from "./search.taste.json"
import type { Shown } from "./tool"
import type { Kind, Look, Thing } from "./types"

/** A line can be longer than there is room for. What matched stands near its start, so it is never the part that is cut off. */
const early = (says: string, marks: Mark[]) => {
  const [at, end] = marks[0] ?? [0, 0], from = end > 34 ? says.lastIndexOf(" ", at - 16) + 1 : 0
  return from ? { says: `…${says.slice(from)}`, marks: marks.map(([a, b]): Mark => [a - from + 1, b - from + 1]) } : { says, marks }
}

/** What an agent found, in its answer. It can be opened from here, and narrowed down when there is enough of it. */
export function SearchFound({ found, kinds, picture, onOpen, onNarrow, onMore, motion, finish = "compact", icons: set = "dots" }: Look & { found: Extract<Shown, { ok: true }>; kinds: Kind[]; picture?: (t: Thing, size: number) => ReactNode; onOpen: (t: Thing) => void; /** What they typed to narrow it down, once they stop. */ onNarrow?: (words: string, left: number) => void; /** Opens the whole search with the same words. */ onMore?: (words: string) => void }) {
  const icons = typeof set === "string" ? iconSets[set] : set, I = icons.icons, look = taste.finishes[finish], [q, setQ] = useState(""), list = useRef<HTMLUListElement>(null), tall = useRef(0), timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const index = useMemo(() => createIndex(found.things.map((f) => f.thing)), [found]), needles = useMemo(() => wordsOf(found.for).map((typed) => ({ typed })), [found])
  const hits: Hit[] = useMemo(() => {
    if (q.trim()) return index.find(q, { most: () => 12 }).bunches.flatMap((b) => b.hits).sort((a, b) => b.score - a.score)
    return found.things.map((f) => { const h = hitOf(f.thing, 0, needles); return f.line ? { ...h, line: early(f.line, marksOf(f.line, needles)) } : h })
  }, [q, found, index, needles])
  // It keeps its height, so the answer under it stays where it is.
  useLayoutEffect(() => { if (list.current && !q) { list.current.style.minHeight = ""; tall.current = list.current.offsetHeight } if (list.current && q) list.current.style.minHeight = `${tall.current}px` }, [q, found])
  const many = found.things.length > 5, r = look.radius - look.gap
  return (
    <section data-found aria-label={`Found for ${found.for}`} style={{ borderRadius: look.radius, padding: look.gap }} className={`w-full min-w-0 bg-shell text-start text-sm text-ink ${{ compact: "shadow-compact", soft: "shadow-soft", outline: "shadow-outline" }[finish]}`}>
      <label className="flex h-9 items-center gap-2.5 px-2 text-dim">
        <span className="grid w-8 shrink-0 place-items-center text-soft"><I.search size={16} /></span>
        {many ? <input value={q} onChange={(e) => { const v = e.target.value; setQ(v); clearTimeout(timer.current); if (v.trim()) timer.current = setTimeout(() => onNarrow?.(v.trim(), index.find(v).total), 900) }} onKeyDown={(e) => { if (e.key === "Escape" && q) { e.stopPropagation(); setQ("") } }} placeholder={found.for} aria-label="Narrow it down" className="h-8 min-w-0 flex-1 truncate bg-transparent text-ink outline-none placeholder:text-soft pointer-coarse:h-11 pointer-coarse:text-base" /> : <span className="min-w-0 flex-1 truncate text-soft">{found.for}</span>}
        <span className="pe-1 text-xs tabular-nums">{hits.length}{found.more && !q ? ` of ${(found.things.length + found.more).toLocaleString("en")}` : ""}</span>
      </label>
      <ul ref={list}>
        {hits.map(({ thing: t, name, note, line }) => { const Icon = I[t.icon ?? kinds.find((k) => k.id === t.kind)?.icon ?? "file"], drawn = picture?.(t, 32); return (
          <li key={t.id} className="py-px"><button type="button" onClick={(e) => { const land = motion?.pull === false ? null : pull(e.currentTarget.firstElementChild, t.id); onOpen(t); land?.() }} style={{ borderRadius: r }} className="group/row flex min-h-12 w-full items-center gap-2.5 px-2 py-1.5 text-start outline-none hover:bg-ink/7 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink">
            {drawn ? <span className="grid size-8 shrink-0 place-items-center">{drawn}</span> : <Lead><Icon size={17} /></Lead>}
            <span className="min-w-0 flex-1"><span className="block truncate leading-5 font-medium"><bdi><Lit text={t.name} marks={name} /></bdi></span>{(line || t.note) && <span className="block truncate text-[.8125rem] leading-[18px] text-soft"><bdi>{line ? <Lit text={line.says} marks={line.marks} /> : <Lit text={t.note!} marks={note} />}</bdi></span>}</span>
            <span className="grid w-5 shrink-0 place-items-center text-dim opacity-0 group-hover/row:opacity-100 pointer-coarse:opacity-100 rtl:-scale-x-100"><I.next size={14} /></span>
          </button></li>
        ) })}
        {!hits.length && <li className="px-2 py-3 text-soft">None of these says “{q.trim()}”</li>}
      </ul>
      {onMore && found.more > 0 && <button type="button" onClick={() => onMore(found.for)} style={{ borderRadius: r }} className="flex h-9 w-full items-center gap-2.5 px-2 text-start text-[.8125rem] text-soft outline-none hover:bg-ink/7 hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink pointer-coarse:h-11"><span className="w-8 shrink-0" />{found.more.toLocaleString("en")} more in the search</button>}
    </section>
  )
}
