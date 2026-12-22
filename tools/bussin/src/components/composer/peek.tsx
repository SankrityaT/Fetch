"use client"

import { useEffect, useRef, type RefObject } from "react"
import { createPortal } from "react-dom"
import { useDock } from "@/lib/dock"
import { useComposer } from "./composer"
import { type } from "./take"
import type { Attachment } from "./types"

const many = (n: number, one: string) => `${n.toLocaleString("en")} ${one}${n === 1 ? "" : "s"}`
/** A long paste as a tile. Its first line is its name, because "Pasted text 3" says nothing. */
export const describe = (text: string): Omit<Attachment, "id"> => {
  const lines = text.replace(/\n+$/, "").split("\n"), first = lines.find((l) => l.trim())?.trim() ?? "Pasted text"
  const table = lines.length > 1 && lines.every((l) => l.split("\t").length === lines[0].split("\t").length) && lines[0].includes("\t")
  const code = !table && lines.filter((l) => /[{};]\s*$|^\s*(import|const|def|function|class|#include|<\w)/.test(l)).length > lines.length / 4
  return {
    text, name: first.replace(/\s+/g, " ").slice(0, 80), icon: table ? "sheet" : code ? "code" : "file", tokens: Math.round(text.length / 4),
    detail: table ? many(lines.length, "row") : lines.length > 1 ? many(lines.length, "line") : many(text.split(/\s+/).filter(Boolean).length, "word"),
  }
}

/** Opens a picture or a long paste above the composer. What you change in a paste is what gets sent. */
export function Peek({ item, opener, onClose }: { item: Attachment; opener: RefObject<HTMLButtonElement | null>; onClose: () => void }) {
  const { draft, change, field, place, motion } = useComposer()
  const { box, style } = useDock(() => opener.current?.getBoundingClientRect(), "start", 340, true)
  const text = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node) && !opener.current?.contains(e.target as Node)) onClose() }
    addEventListener("pointerdown", away)
    return () => removeEventListener("pointerdown", away)
  })
  // Not autoFocus: the panel is unseen until it has found its place, and unseen things can't take focus.
  const seen = !style.visibility
  useEffect(() => { if (seen) { (text.current ?? box.current)?.focus(); text.current?.setSelectionRange(0, 0); text.current?.scrollTo(0, 0) } }, [seen, box])
  const home = opener.current?.closest("[data-part=shell]")
  if (!home) return null
  const put = () => {
    const el = field.current!, at = Math.min(place.current ?? draft.text.length, draft.text.length), before = draft.text.slice(0, at)
    onClose()
    change({ attachments: draft.attachments.filter((a) => a.id !== item.id) })
    type(el, at, at, `${before && !/\s$/.test(before) ? "\n" : ""}${item.text!.replace(/\n+$/, "")}`)
  }
  // Outside the tray, which would cut it off.
  return createPortal(
    <div ref={box} tabIndex={-1} role="dialog" aria-label={item.name} data-slot="peek" onPointerDown={(e) => e.stopPropagation()} style={{ ...style, height: style.maxHeight }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); opener.current?.focus() } }}
      className={`absolute z-20 flex w-[min(560px,100%)] flex-col overflow-hidden rounded-(--r) bg-shell text-sm shadow-soft outline-none ${motion.open ? "animate-grow" : ""}`}>
      {item.preview ? <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.preview} alt={item.name} className="min-h-0 flex-1 bg-panel object-contain" />
        <p className="flex h-11 shrink-0 items-center gap-3 border-t border-edge px-4 text-[13px]"><span className="min-w-0 truncate font-medium">{item.name}</span><span className="text-soft tabular-nums">{item.detail}</span></p>
      </> : item.holds ? <Inside item={item} /> : <>
      {/* As tall as whole lines, so none is cut in half. */}
      <div className="min-h-0 flex-1"><textarea ref={text} aria-label="Pasted text" spellCheck={false} value={item.text}
        onChange={(e) => change({ attachments: draft.attachments.map((a) => (a.id === item.id ? { ...a, ...describe(e.target.value) } : a)) })}
        className="block h-[calc(round(down,100%-14px,20px)+14px)] w-full resize-none bg-transparent px-4 py-3.5 font-mono text-[12.5px] leading-5 whitespace-pre-wrap text-ink outline-none [scrollbar-width:thin] pointer-coarse:h-[calc(round(down,100%-14px,24px)+14px)] pointer-coarse:text-base pointer-coarse:leading-6" /></div>
      <div className="flex shrink-0 items-center gap-3 border-t border-edge py-1.5 pr-1.5 pl-4">
        <span className="min-w-0 flex-1 truncate text-[13px] text-soft tabular-nums">{item.detail}, {many(item.text!.length, "character")}</span>
        <button type="button" onClick={put} className="h-8 shrink-0 rounded-[max(5px,calc(var(--r)-6px))] px-2.5 text-[13px] font-medium text-ink hover:bg-wash pointer-coarse:h-11">Put it in the message</button>
      </div>
      </>}
    </div>, home)
}

/** What is in a folder, and what was left out of it. */
function Inside({ item }: { item: Attachment }) {
  const { icons } = useComposer(), { files, left, size, more } = item.holds!, some = files.slice(0, 200)
  return <>
    <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2 [scrollbar-width:thin]">
      {some.map((f) => {
        const Icon = icons.icons[f.icon], cut = f.path.lastIndexOf("/") + 1
        return <li key={f.path} className="flex h-8 items-center gap-2.5 px-4 text-[13px]"><span className="grid w-[18px] shrink-0 place-items-center text-soft"><Icon size={16} /></span>
          <span className="flex min-w-0 flex-1" title={f.path}>{cut > 0 && <span className="min-w-0 truncate text-dim">{f.path.slice(0, cut)}</span>}<span className="max-w-full shrink-0 truncate font-medium">{f.path.slice(cut)}</span></span>
          <span className="shrink-0 text-dim tabular-nums">{f.detail}</span></li>
      })}
      {files.length > some.length && <li className="flex h-8 items-center px-4 pl-[44px] text-[13px] text-soft">And {(files.length - some.length).toLocaleString("en")} more</li>}
    </ul>
    <p className="flex min-h-11 shrink-0 items-center gap-3 border-t border-edge px-4 text-[13px]">
      <span className="shrink-0 font-medium tabular-nums">{item.detail}, {size}</span>
      {(left.length > 0 || more) && <span className="min-w-0 truncate text-soft" title={left.join(", ")}>{more ? "The first 2,000. " : ""}{left.length > 0 && `Left out: ${left.join(", ")}`}</span>}
    </p>
  </>
}
