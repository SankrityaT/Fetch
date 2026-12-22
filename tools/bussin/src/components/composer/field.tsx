"use client"

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from "react"
import { newId, split, useComposer } from "./composer"
import taste from "./composer.taste.json"
import { Grow } from "./grow"
import { Menu, steer, type Item } from "./menu"
import { describe } from "./peek"
import { type, written } from "./take"
import type { Reference } from "./types"

const short = (n: number) => (n >= 1000 ? `${+(n / 1000).toFixed(n < 10000 ? 1 : 0)}K` : `${n}`)

/** With nothing typed, the first few of each group. Then whatever answers, the start of a name before the middle of one, groups kept together. */
const FEW = 5, MANY = 40
const lookUp = (all: Reference[], query: string) => {
  const q = query.toLowerCase()
  if (!q) { const n: Record<string, number> = {}; return all.filter((r) => (n[r.group ?? ""] = (n[r.group ?? ""] ?? 0) + 1) <= FEW) }
  const rank = (r: Reference) => { const name = r.name.toLowerCase(); return name.startsWith(q) ? 0 : name.includes(q) ? 1 : `${r.aka ?? ""} ${r.detail ?? ""}`.toLowerCase().includes(q) ? 2 : -1 }
  const hits = all.map((r) => ({ r, k: rank(r) })).filter((x) => x.k >= 0), best: Record<string, number> = {}
  for (const { r, k } of hits) best[r.group ?? ""] = Math.min(best[r.group ?? ""] ?? 9, k)
  const order = [...new Set(hits.map((x) => x.r.group ?? ""))].sort((a, b) => best[a] - best[b])
  return hits.sort((a, b) => order.indexOf(a.r.group ?? "") - order.indexOf(b.r.group ?? "") || a.k - b.k).slice(0, MANY).map((x) => x.r)
}

/**
 * A plain text box with a drawing of the same words behind it. The box does the typing, selecting and undo.
 * The drawing does the looks, and must never change a letter's width, or the caret drifts away from the words.
 */
export function ComposerField() {
  const c = useComposer()
  const { draft, change, references, commands, icons, motion, field, send, onFiles, take, placeholder, preview, spoken, typed, spot, talking, commit, follow, place, tray, queue, edit, sendNow, recall, enter = "send" } = c
  const [caret, setCaret] = useState(-1)
  const [active, setActive] = useState(0)
  const [shut, setShut] = useState(-1)
  const start = useRef<HTMLSpanElement>(null)
  const asText = useRef(false), folded = useRef<{ id: string; text: string } | null>(null)

  // What the up arrow brought back, so it can go on from there until you change it.
  const recalled = useRef<string | null>(null), recalling = useRef(false)
  useEffect(() => { if (recalling.current) { recalled.current = draft.text; recalling.current = false } }, [draft.text])

  // Words typed while the page was still loading are kept.
  useEffect(() => { const el = field.current; if (el && el.value !== draft.text) change({ text: el.value }) }, [])

  // What is being looked up: an @ or / and the letters after it, right before the caret.
  // After an @, a / belongs to a path.
  const found = caret < 0 ? null : /(?:^|\s)(@[^\s@]*|\/[^\s@/]*)$/.exec(draft.text.slice(0, caret))
  const sign = found?.[1][0], query = found?.[1].slice(1) ?? ""
  const at = found ? caret - query.length - 1 : -1
  // One that is already chosen isn't being looked up, wherever in it the caret stands.
  const settled = found && split(draft.text, draft.mentions, commands).some((p) => p.at === at && (p.kind === "mention" || (p.kind === "command" && caret < at + p.text.length)))
  const asking = found && !settled && at !== shut && (sign === "@" ? references.length > 0 : at === 0 && commands.length > 0)
  const hit = (name: string) => name.toLowerCase().includes(query.toLowerCase())
  const refs = asking && sign === "@" ? lookUp(references, query) : []
  const cmds = asking && sign === "/" ? commands.filter((r) => hit(r.name)) : []
  const items: Item[] = sign === "@"
    ? refs.map((r) => ({ id: r.id, name: r.name, icon: r.icon, note: r.detail, group: r.group, end: r.end ?? (r.tokens ? short(r.tokens) : undefined) }))
    : cmds.map((r) => ({ id: r.id, name: `/${r.name}`, note: r.note, icon: r.icon }))
  const open = !!asking && document.activeElement === field.current
  const pick = Math.min(active, Math.max(0, items.length - 1))

  // The meter shows what the highlighted one would take, before it is chosen.
  const would = open && sign === "@" ? (refs[pick]?.tokens ?? 0) : 0
  useLayoutEffect(() => { preview(would ? { tokens: would } : null) }, [would, preview])

  const choose = (i: number) => {
    const el = field.current!, name = sign === "@" ? refs[i].name : cmds[i].name
    if (sign === "@") change({ mentions: [...draft.mentions.filter((m) => m.id !== refs[i].id), refs[i]] })
    type(el, at, caret, `${sign}${name} `)
    setActive(0)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return
    if (open && steer(e, items.length, pick, { to: setActive, pick: () => choose(pick), shut: () => setShut(at) })) return
    const el = e.currentTarget, main = e.metaKey || e.ctrlKey
    // Hands on the keys: what was said becomes text first, then the key does what it always does.
    if (talking && !["Enter", "Escape", "Shift", "Meta", "Control", "Alt"].includes(e.key)) commit()
    asText.current = main && e.shiftKey && e.key.toLowerCase() === "v"
    // Undo right after a long paste takes the tile back, as it would have taken the text.
    if (main && !e.shiftKey && e.key.toLowerCase() === "z" && folded.current?.text === draft.text && draft.attachments.some((a) => a.id === folded.current!.id)) {
      e.preventDefault()
      const { id } = folded.current
      folded.current = null
      return change({ attachments: draft.attachments.filter((a) => a.id !== id) })
    }
    if (e.key === "ArrowUp" && !el.value && !draft.attachments.length && queue.length) { e.preventDefault(); return edit(queue.length - 1) }
    // Like a terminal: up for what you sent before, down to come back. Only while it is untouched.
    if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey && !main && !e.altKey && !draft.attachments.length && (el.value === "" ? e.key === "ArrowUp" : el.value === recalled.current)) {
      if (recall(e.key === "ArrowUp" ? 1 : -1)) { e.preventDefault(); recalling.current = true; return }
    }
    if (e.key === "Enter" && main) { e.preventDefault(); return enter === "line" ? send() : sendNow() }
    if (e.key === "Backspace" && !el.value && draft.quote) { e.preventDefault(); return change({ quote: undefined }) }
    if (e.key === "Backspace" && !el.value && draft.about) { e.preventDefault(); return change({ about: undefined }) }
    if (e.key === "Backspace" && el.selectionStart === el.selectionEnd) {
      // A mention goes in one press, as it came.
      const parts = split(draft.text, draft.mentions, commands)
      const hitPart = parts.find((p) => p.kind !== "text" && p.at + p.text.length === el.selectionStart)
      if (hitPart) { e.preventDefault(); type(el, hitPart.at, el.selectionStart, "") }
    }
    // A finger has no Shift, so there Enter only starts a line.
    if (e.key !== "Enter") return
    if (enter === "send" && !e.shiftKey && !matchMedia("(pointer: coarse)").matches) { e.preventDefault(); return send() }
    // A list goes on by itself. An empty point ends it.
    const from = el.value.lastIndexOf("\n", el.selectionStart - 1) + 1, point = /^(\s*)(?:([-*•])|(\d+)([.)]))\s+/.exec(el.value.slice(from, el.selectionStart))
    if (!point || el.selectionStart !== el.selectionEnd) return
    e.preventDefault()
    if (from + point[0].length === el.selectionStart) type(el, from, el.selectionStart, "")
    else type(el, el.selectionStart, el.selectionStart, `\n${point[1]}${point[2] ?? `${+point[3] + 1}${point[4]}`} `)
  }

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = [...e.clipboardData.files], text = e.clipboardData.getData("text"), plainly = asText.current
    asText.current = false
    if (talking) commit()
    // Spreadsheets and Word also hand over a picture of what you copied. You meant the words.
    const picture = text && e.clipboardData.types.includes("text/html") && files.every((f) => f.type.startsWith("image/"))
    if (files.length && !picture) { e.preventDefault(); return onFiles && take(files) }
    // A link pasted over words belongs to those words.
    const el = e.currentTarget, over = el.value.slice(el.selectionStart, el.selectionEnd)
    if (over.trim() && !over.includes("\n") && !plainly && /^https?:\/\/\S+$/.test(text.trim()) && !/^https?:/.test(over)) { e.preventDefault(); return type(el, el.selectionStart, el.selectionEnd, `[${over}](${text.trim()})`) }
    const long = text.length > taste.limits.paste.characters || text.split("\n").length > taste.limits.paste.lines
    if (!long || plainly || !tray.current) return
    e.preventDefault()
    const id = newId()
    folded.current = { id, text: draft.text }
    change({ attachments: [...draft.attachments, { id, ...describe(text) }] })
  }

  // Spoken words are drawn in place, though the box doesn't hold them yet.
  const cut = spoken?.at ?? spot, resume = cut === null ? 0 : cut + (typed && spoken ? written(spoken).length : 0)
  const times: Record<string, number> = {}
  const draw = (text: string, from: number, cmds = commands): ReactNode[] => split(text, draft.mentions, cmds).map((p) => {
    if (p.kind === "text") {
      return <span key={`t${from + p.at}`}>{p.text}</span>
    }
    const Icon = p.icon && icons.icons[p.icon]
    return (
      <span key={`${p.text}${(times[p.text] = (times[p.text] ?? 0) + 1)}`} data-part="mention" className={`-mx-px rounded-[4px] bg-wash px-px font-[inherit] ${motion.heat ? "animate-cool" : ""}`}>
        {Icon ? <span className="relative"><span className="opacity-0">@</span><span className="absolute inset-y-0 left-0 grid place-items-center text-soft"><Icon size={11} /></span></span> : p.text[0]}{p.text.slice(1)}
      </span>
    )
  })
  const drawn = cut === null ? draw(draft.text, 0) : [
    ...draw(draft.text.slice(0, cut), 0),
    spoken && <span key="spoken" data-slot="spoken">{spoken.lead}{spoken.words.map((w, i) => (
      <Fragment key={spoken.first + i}>{i > 0 && " "}<span key={i < spoken.sure ? "sure" : "guess"} className={i >= spoken.sure ? "text-hot-ink" : motion.heat ? "animate-cool" : ""}>{w}</span></Fragment>
    ))}</span>,
    talking && <span key="spot" data-slot="spot" className="relative"><span className="absolute -top-px left-px h-[1.25em] w-0.5 rounded-full bg-hot" />{"\u200b"}</span>,
    spoken?.tail,
    ...draw(draft.text.slice(resume), resume, []),
  ]

  return <>
    <Grow most={taste.limits.lines.px} smooth={motion.settle}>
      <div data-slot="field" className="relative px-(--edge) py-3 text-[15px] leading-6 @max-md/composer:py-2 pointer-coarse:text-base pointer-coarse:leading-[23px]">
        <div aria-hidden data-slot="drawn" className="break-words whitespace-pre-wrap">
          {drawn}{"\u200b"}
        </div>
        {/* Marks where the @ is, so the menu can open from it. Same words, never seen. */}
        {open && <div aria-hidden className="invisible absolute inset-x-(--edge) top-3 @max-md/composer:top-2 break-words whitespace-pre-wrap">{draft.text.slice(0, at)}<span ref={start} data-slot="sign">{sign}</span>{draft.text.slice(at + 1)}</div>}
        <textarea ref={field} aria-label="Message" value={draft.text} placeholder={talking ? (spoken ? "" : "Listening") : placeholder} rows={1} spellCheck
          role="combobox" aria-expanded={open} aria-controls="composer-find" aria-autocomplete="list" aria-activedescendant={open && items.length ? `composer-find-${pick}` : undefined}
          onChange={(e) => { place.current = e.target.selectionStart; follow(e.target.selectionStart); setActive(0); setShut(-1); change({ text: e.target.value }); setCaret(e.target.selectionStart) }}
          onSelect={(e) => { place.current = e.currentTarget.selectionEnd; if (!spoken || typed) follow(e.currentTarget.selectionEnd); setCaret(e.currentTarget.selectionStart === e.currentTarget.selectionEnd ? e.currentTarget.selectionStart : -1) }}
          onPointerDown={() => talking && commit()}
          onBlur={(e) => { place.current = e.target.selectionEnd; setCaret(-1) }} onKeyDown={onKeyDown} onPaste={onPaste}
          className={`absolute inset-0 size-full resize-none overflow-hidden bg-transparent px-(--edge) py-3 @max-md/composer:py-2 break-words whitespace-pre-wrap text-transparent outline-none ${talking ? "caret-transparent" : "caret-ink"} selection:bg-ink/15 placeholder:text-dim`} />
      </div>
    </Grow>
    {/* Outside the scrolling box, which would cut it off. */}
    {open && <Menu clear id="composer-find" label={sign === "@" ? "Point at something" : "Commands"} items={items} active={pick} onActive={setActive} onPick={choose}
        icons={icons} query={sign === "@" ? query : `/${query}`} grow={motion.open} unit={sign === "@" && refs.some((r) => r.tokens) ? "Tokens" : undefined} empty={`Nothing called “${query}”.`} anchor={() => start.current?.getBoundingClientRect()} />}
  </>
}
