"use client"

import { useLayoutEffect, type ReactNode } from "react"
import { findModel } from "@/components/model-picker/model-picker"
import type { IconName } from "@/components/icons"
import { amount } from "@/components/model-picker/models"
import { Opener, useComposer } from "./composer"
import { Grow } from "./grow"
import { ComposerQueue } from "./queue"
import type { Model, Place } from "./types"

/** The strip is too thin for a ring without touching its edge, so the keys are shown by a line under the words. */
const KEYS = "outline-none focus-visible:text-ink focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4"

/**
 * It is too thin for boxes: what you point at lights up instead of getting a shape that would touch the strip's edge.
 * A strip behind the card for whatever matters right now, one thing at a time: something in the way, then what the agent
 * is doing, then what you could ask next, then where the work happens. Messages in line and the memory unfold above it.
 */
export function ComposerLedge({ children }: { children?: ReactNode }) {
  const { waiting, draft, send, queue, places, icons, voice, taken, room, makers, change, paused, resume, trouble, failed, busy, doing, asks, ask, motion, setLedged } = useComposer()
  useLayoutEffect(() => { setLedged(true); return () => setLedged(false) }, [setLedged])
  const stuck = draft.attachments.find((a) => a.failed) ?? draft.attachments.find((a) => a.progress !== undefined)
  const model = findModel(makers, draft.model)
  // The nearest thing to what you had: the same maker if it can, and only one you are able to use.
  const other = (fits: (m: Model) => boolean) => {
    const to = makers.filter((m) => m.access !== "none").sort((a, b) => +(b === model?.maker) - +(a === model?.maker)).flatMap((m) => m.models.filter(fits).sort((a, b) => a.window - b.window))[0]
    return to && { does: `Use ${to.name}`, go: () => change({ model: to.id, effort: undefined }) }
  }
  const sees = (m: Model) => !m.reads || m.reads.includes("image")
  const unseen = model && !sees(model.model) ? draft.attachments.filter((a) => a.icon === "image") : []
  const note: { says: string; does?: string; go?: () => void } | null =
    waiting && stuck ? { says: stuck.failed ? `${stuck.name} failed. Try it again or remove it.` : `Sends when ${stuck.name} is up`, does: "Don’t send", go: send }
    : taken > room ? { says: `Too long for ${model?.model.name ?? "this model"} by ${amount(taken - room)} tokens`, ...other((m) => m.window >= taken && (!draft.attachments.some((a) => a.icon === "image") || sees(m))) }
    : failed ? { says: paused ? "One didn’t send. It’s first in line." : "That didn’t send. It’s back in the box.", does: "Try again", go: paused ? resume : send }
    : trouble ? trouble
    : unseen.length ? { says: `${model!.model.name} can’t see ${unseen.length > 1 ? `these ${unseen.length} pictures` : unseen[0].name}`, ...other((m) => sees(m) && m.window >= taken) }
    : voice?.problem ? { says: voice.problem }
    : paused ? { says: "Waiting, because you pressed Stop", does: "Send next", go: resume } : null
  const now = busy ? doing : undefined, Now = now && icons.icons[now.icon]
  // Only while the box is empty: once you write, you have made up your mind.
  const next = !note && !now && !busy && !draft.text && !draft.attachments.length && !draft.quote ? draft.about ? draft.about.asks : asks : undefined
  const came = motion.settle ? "animate-swap" : ""
  // With nothing else to say it names the number at its end, and with no number either it isn't there: never an empty strip.
  // Where it is tight one place gives way: the last one you can change. A fact, such as a word count, is no use cut in half.
  const pressed = places?.findLastIndex((p) => p.go || p.options?.length) ?? -1, gives = pressed < 0 ? (places?.length ?? 0) - 1 : pressed
  const counts = !!children && room !== Infinity, says = !!(note || now || next?.length || places?.length), Chat = icons.icons.chat
  if (!says && !counts && !queue.length) return null
  return (
    <div data-ledge className="mx-[calc(var(--r)*.3)] -mb-(--r) rounded-t-[calc(var(--r)*.75)] bg-wash pb-(--r)">
    <ComposerQueue />
    <ComposerMemory />
    {(says || counts) && <div data-strip data-shared={(!!now || !!next?.length) || undefined} className={`group/strip flex min-h-10 items-center gap-3.5 ${asks ? "pointer-coarse:min-h-11!" : ""} ${note ? "@max-md/composer:py-1.5 @max-md/composer:leading-5! @max-md/composer:[&>[data-slot=meter]]:hidden" : ""} @max-md/composer:min-h-8 @max-md/composer:text-[12.5px] @max-md/composer:leading-8 px-[calc(var(--edge)-var(--r)*.3)] text-[13px] leading-10 text-soft`}>
      {/* In a narrow box the words need the whole strip, and may take a second line. The meter comes back after. */}
      {note ? (
        <span role="status" className="flex min-w-0 flex-1 gap-2.5 @max-md/composer:flex-wrap @max-md/composer:gap-y-0"><span className="truncate @max-md/composer:whitespace-normal" title={note.says}>{note.says}</span>
          {note.go && <button type="button" onClick={note.go} className="relative shrink-0 font-medium pointer-coarse:after:absolute pointer-coarse:after:-inset-3 text-ink hover:underline">{note.does}</button>}</span>
      ) : now && Now ? (
        <NowTag go={now.go} says={`${now.says} ${now.what ?? ""}`}>
          <span className={`text-hot ${motion.heat ? "animate-pulse" : ""}`}><Now size={14} /></span>
          <span key={now.says + now.what} className={`truncate ${came}`}>{now.says}{now.what && <> <span className="font-medium text-ink">{now.what}</span></>}</span>
          {now.seconds !== undefined && <span aria-hidden className="shrink-0 text-dim tabular-nums">{Math.floor(now.seconds)}s</span>}
        </NowTag>
      ) : next?.length ? (
        <span role="group" aria-label={draft.about ? `Change ${draft.about.name}` : "Ask next"} className="fade-aside -ml-2 flex min-w-0 flex-1 items-center gap-1 self-stretch overflow-x-auto overscroll-x-contain [scrollbar-width:none]"><span className={`flex items-center gap-1 ${came}`}>{next.map((a) => {
          // Without one of its own it gets the undo arrow turned round: it goes on from here. So any set has it.
          const Icon = icons.icons[a.icon ?? "undo"]
          return <button key={a.says} type="button" onClick={() => ask(a.says)} className={`flex h-7 shrink-0 items-center gap-1.5 rounded-[8px] px-2 leading-5 font-medium whitespace-nowrap ${KEYS} transition-colors duration-150 hover:text-ink active:text-soft pointer-coarse:h-11`}><span className={`text-dim transition-colors duration-150 [button:hover>&]:text-ink ${a.icon ? "" : "rotate-180"}`}><Icon size={13} /></span>{a.says}</button>
        })}</span></span>
      ) : (
        <span className="flex min-w-0 flex-1 items-center gap-3.5">{!places?.length && counts && <span className="flex min-w-0 items-center gap-1.5"><Chat size={14} /><span className="truncate">Memory in this chat</span></span>}{places?.map((p, i) => <About key={i} place={p} gives={i === gives} />)}</span>
      )}
      {children}
    </div>}
    </div>
  )
}

/** One thing about this chat. It only looks pressable if a press does something. */
function About({ place: { icon, name, go, options, onPick }, gives }: { place: Place; gives: boolean }) {
  const { icons, motion } = useComposer(), Fold = icons.icons.fold, Icon = typeof icon === "string" && icon in icons.icons ? icons.icons[icon as IconName] : null
  const drawn = <><span className="shrink-0">{Icon ? <Icon size={14} /> : icon as ReactNode}</span><span key={name} className={`truncate ${motion.settle ? "animate-swap" : ""}`}>{name}</span></>
  const look = `group/place flex items-center gap-1.5 ${gives ? "min-w-0 shrink" : "shrink-0"}`, press = `${look} relative h-7 leading-5 transition-colors duration-150 ${KEYS} hover:text-ink aria-expanded:text-ink pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2 pointer-coarse:after:-inset-x-1`
  if (options?.length) return <Opener label={name} items={options} checked={options.find((o) => o.name === name)?.id ?? ""} onPick={(id) => onPick?.(id)} className={press}>{(open) => <>{drawn}<span className={`shrink-0 text-dim @max-[300px]/composer:hidden ${motion.open ? "transition-transform duration-200" : ""} ${open ? "rotate-180" : ""}`}><Fold size={9} /></span></>}</Opener>
  return go ? <button type="button" onClick={go} className={press}>{drawn}</button> : <span className={look}>{drawn}</span>
}

const TICKS = 16

export function ComposerMeter() {
  const { taken: now, room, would, ledged, memory, setMemory } = useComposer()
  if (room === Infinity) return null
  const then = now + (would?.tokens ?? 0), limit = would?.window ?? room
  const [a, b] = [now / room, then / limit]
  const shown = Math.round(b * 100), changed = would && shown !== Math.round(a * 100)
  const tick = (x: number) => Math.min(TICKS, Math.round(x * TICKS))
  return (
    <span data-slot="meter" className="group/meter relative flex shrink-0">
    <span role="meter" aria-label="Memory used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, shown)} aria-valuetext={`${amount(then)} of ${amount(limit)}`}
      className="flex h-8 @max-md/composer:h-7 shrink-0 items-center gap-2 rounded-[6px] text-[13px] text-soft group-hover/meter:text-ink group-has-focus-visible/meter:text-ink group-has-aria-expanded/meter:text-ink [[data-bar]_&]:px-2 @max-[300px]/composer:[[data-bar]_&]:px-0.5 @max-md/composer:text-[12.5px]" tabIndex={ledged ? undefined : 0}>
      <span data-part="meter" className={`min-w-[36px] text-end leading-5 @max-md/composer:leading-4 tabular-nums group-has-focus-visible/meter:underline decoration-2 underline-offset-4 ${changed ? "text-hot-ink" : shown > 100 ? "font-semibold text-ink" : ""}`}>{shown}%</span>
      <span className="flex gap-0.5 @max-md/composer:group-data-shared/strip:hidden @max-md/composer:[[data-bar]_&]:hidden" aria-hidden>
        {Array.from({ length: TICKS }, (_, i) => (
          <span key={i} className={`h-2.5 w-0.5 rounded-full transition-colors duration-150 ${i < Math.min(tick(a), tick(b)) ? "bg-soft" : i < tick(b) ? "bg-hot" : "bg-line"}`} />
        ))}
      </span>
    </span>
      {/* With a strip to unfold in, a press shows what the number is made of. */}
      {ledged && <button type="button" data-slot="press" aria-expanded={memory} aria-label={`Memory: ${Math.min(100, shown)}% full. ${memory ? "Hide" : "Show"} what is in it`} onClick={() => setMemory(!memory)} className="absolute -inset-x-1.5 inset-y-0.5 outline-none pointer-coarse:-inset-y-1.5" />}
      {/* This label is the answer, not a reminder, so it shows at once. */}
      <span className={`pointer-events-none absolute -right-1 bottom-full z-10 mb-2.5 [[data-bar]_&]:mb-1 rounded-[7px] bg-ink px-2 text-[12px] leading-6 whitespace-nowrap text-page opacity-0 ${memory ? "" : "group-hover/meter:opacity-100 group-has-focus-visible/meter:opacity-100"}`}>{amount(then)} of {amount(limit)} tokens</span>
    </span>
  )
}

/** Presses lead to where it is happening, if the app says where that is. */
function NowTag({ go, says, children }: { go?: () => void; says: string; children: ReactNode }) {
  const look = "flex min-w-0 flex-1 items-center gap-2 text-start"
  return <>
    <span role="status" className="sr-only">{says}</span>
    {go ? <button type="button" onClick={go} aria-label={`${says}. Go to it`} className={`${look} group/now relative leading-5 ${KEYS} hover:text-ink pointer-coarse:after:absolute pointer-coarse:after:-inset-y-3 pointer-coarse:after:inset-x-0`}>{children}</button> : <span aria-hidden className={look}>{children}</span>}
  </>
}

/** Greys from strong to faint, in the order they fill up. No colours: nothing here is happening now. */
const SHADE = ["bg-ink", "bg-soft", "bg-dim", "bg-bar"]

/** What the number on the meter is made of. Opens upward, so the meter stays under the pointer that pressed it. */
export function ComposerMemory() {
  const { draft, used, fills, taken, room, memory, icons, motion, onMakeRoom } = useComposer()
  if (room === Infinity) return null
  const sum = (list: { tokens?: number }[]) => list.reduce((n, x) => n + (x.tokens ?? 0), 0)
  const words = Math.round((draft.text.length + (draft.quote?.length ?? 0)) / 4), files = sum(draft.attachments)
  const parts = [...(fills ?? [{ name: "This conversation", icon: "chat" as const, tokens: used }]),
    { name: "Files", icon: "file" as const, tokens: files }, { name: "Pointed at with @", icon: "read" as const, tokens: Math.max(0, taken - used - words - files) }, { name: "Your message", icon: "edit" as const, tokens: words }].filter((p) => p.tokens > 0)
  const { add: Room, read: Squeeze } = icons.icons
  return (
    <Grow smooth={motion.settle}>
      {memory && (
        <section aria-label="What fills the memory" data-slot="memory" className="px-[calc(var(--edge)-var(--r)*.3)] pt-3.5 pb-1 text-[13px] leading-5 text-soft">
          <div aria-hidden className="flex h-2 gap-0.5">
            {parts.map((p, i) => <span key={p.name} style={{ flexGrow: p.tokens }} className={`min-w-2 basis-0 rounded-[2px] first:rounded-l-full ${SHADE[Math.min(i, 3)]}`} />)}
            {room > taken && <span style={{ flexGrow: room - taken }} className="basis-0 rounded-[2px] rounded-r-full bg-line" />}
          </div>
          <ul className="mt-2.5 grid grid-cols-2 gap-x-8 @max-md/composer:grid-cols-1">
            {parts.map((p, i) => { const Icon = icons.icons[p.icon]; return <Row key={p.name} icon={<Icon size={14} />} shade={SHADE[Math.min(i, 3)]} name={p.name} tokens={p.tokens} /> })}
            <Row icon={<Room size={14} />} shade="bg-line" name={room < taken ? "Too much by" : "Room left"} tokens={Math.abs(room - taken)} />
          </ul>
          {onMakeRoom && <button type="button" onClick={onMakeRoom} title="Older messages are summed up. You can still read them." className={`-ml-2 mt-0.5 flex h-8 items-center gap-2 px-2 font-medium text-soft ${KEYS} transition-colors duration-150 hover:text-ink pointer-coarse:h-11`}><Squeeze size={13} />Sum up older messages</button>}
        </section>
      )}
    </Grow>
  )
}
function Row({ icon, shade, name, tokens }: { icon: ReactNode; shade: string; name: string; tokens: number }) {
  return <li className="flex h-7 items-center gap-2"><span className={`size-2 shrink-0 rounded-[2.5px] ${shade}`} /><span className="text-dim">{icon}</span><span className="min-w-0 flex-1 truncate">{name}</span><span className="text-ink tabular-nums">{amount(tokens)}</span></li>
}
