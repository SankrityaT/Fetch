"use client"

import { useId, useRef, useState, type CSSProperties } from "react"
import { iconSets, type IconSet, type IconSetName } from "@/components/icons"
import { ALL, CARD, ConnectorMark } from "./connectors"
import taste from "./connectors.taste.json"
import type { Connector, Finish, Mark, Motion, Request, Step } from "./types"

type Look = { /** To name them and draw their marks. */ connectors: Connector[]; logos?: Record<string, Mark>; finish?: Finish; icons?: IconSetName | IconSet; motion?: Partial<Motion> }
const look = ({ finish = "compact", icons = "dots", motion }: Look) => ({ finish, set: (typeof icons === "string" ? iconSets[icons] : icons).icons, moves: { ...ALL, ...motion }, style: { "--r": `${taste.finishes[finish].radius}px`, "--gap": `${taste.finishes[finish].gap}px` } as CSSProperties })
const nameOf = (all: Connector[], id: string) => all.find((c) => c.id === id)?.name ?? id

/**
 * The agent wants to change something, and waits. Shows exactly what will be sent, before it is.
 * Once answered it folds to one line that says what came of it.
 */
export function ConnectorAsk({ request, onAnswer, ...props }: Look & { request: Request; /** always: don't ask again for this in this chat. */ onAnswer: (answer: "once" | "always" | "never") => void }) {
  const { finish, set, moves, style } = look(props), { connector, says, fields = [], state = "waiting", result } = request
  const name = nameOf(props.connectors, connector), waits = state === "waiting", id = useId(), card = useRef<HTMLElement>(null)
  // The buttons go once one is pressed, so the card takes the focus from them.
  const say = (a: "once" | "always" | "never") => { card.current?.focus({ preventScroll: true }); onAnswer(a) }
  const told = { waiting: `Wants to use ${name}`, running: "Doing it now", done: result?.says ?? "Done", refused: "You said no. Nothing was sent.", failed: result?.says ?? "That didn’t work. Nothing was changed." }[state]
  const End = { waiting: set.guard, running: set.run, done: set.done, refused: set.stopped, failed: set.trouble }[state]
  return (
    <section ref={card} tabIndex={-1} role="group" aria-labelledby={id} data-part="ask" data-state={state} style={style} className={`@container/ask w-full overflow-hidden rounded-(--r) outline-none text-start text-sm text-ink ${CARD[finish]}`}>
      {/* The mark's tile and the box under it are both filled shapes, so they share an edge. The words share the next one. */}
      <div className="flex items-center gap-3.5 p-(--gap) pr-[calc(var(--gap)+10px)]">
        <span className="grid size-[46px] shrink-0 place-items-center rounded-[calc(var(--r)-var(--gap))] bg-wash"><ConnectorMark id={connector} name={name} size={20} logos={props.logos} /></span>
        <span id={id} className="min-w-0 flex-1 leading-[18px]"><span className={`block text-[13px] ${state === "running" ? "text-hot-ink" : "text-soft"}`} role="status">{told}</span><span className="block truncate font-medium">{says}</span></span>
        {result?.go && state === "done" && <button type="button" onClick={result.go} className="h-9 shrink-0 rounded-[9px] px-2.5 text-[13px] font-medium text-soft hover:bg-wash hover:text-ink pointer-coarse:h-11">Open</button>}
        <span className={`shrink-0 ${waits || state === "running" ? `text-hot ${moves.heat ? "animate-pulse" : ""}` : "text-soft"}`}><End size={16} /></span>
      </div>
      {waits && <>
        {fields.length > 0 && (
          <dl data-slot="corner" className={`mx-(--gap) grid grid-cols-[minmax(34px,auto)_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-[calc(var(--r)-var(--gap))] px-2.5 py-2.5 leading-5 ${finish === "outline" ? "shadow-well-outline" : "bg-wash"}`}>
            {fields.map((f) => <div key={f.name} className="contents"><dt className="text-soft">{f.name}</dt><dd className="line-clamp-6 min-w-0 break-words whitespace-pre-wrap">{f.value}</dd></div>)}
          </dl>
        )}
        <div className="flex items-center justify-end gap-1 p-(--gap) @max-[300px]/ask:grid @max-[300px]/ask:grid-cols-2 [&>:first-child]:mr-auto @max-[300px]/ask:[&>:first-child]:mr-0 @max-[300px]/ask:[&>:last-child]:col-span-2">
          <Answer icon={<set.close size={14} />} onClick={() => say("never")}>Don’t</Answer>
          <Answer icon={<set.free size={14} />} onClick={() => say("always")}>Always</Answer>
          <Answer icon={<set.done size={14} />} onClick={() => say("once")} main>Allow</Answer>
        </div>
      </>}
    </section>
  )
}

const Answer = ({ icon, onClick, main, children }: { icon: React.ReactNode; onClick: () => void; main?: boolean; children: string }) => (
  <button type="button" onClick={onClick} className={`flex h-9 items-center justify-center gap-2 rounded-[calc(var(--r)-var(--gap))] px-3 font-medium pointer-coarse:h-11 pointer-coarse:px-2.5 ${main ? "bg-ink text-page hover:opacity-90" : "text-soft hover:bg-wash hover:text-ink"}`}>{icon}{children}</button>
)

/** What it used on the way to an answer. The one it is on now shows by itself; afterwards all of them fold to one line. */
export function ConnectorSteps({ steps, ...props }: Look & { steps: Step[] }) {
  const { set, moves, style } = look(props), [open, setOpen] = useState(false), id = useId()
  const now = steps.findLast((s) => s.state === "running"), used = [...new Set(steps.map((s) => s.connector))], names = used.map((u) => nameOf(props.connectors, u))
  if (!steps.length) return null
  return (
    <div style={style} className="text-start text-sm">
      <button type="button" data-part="steps" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} className="flex h-9 max-w-full items-center gap-2.5 text-soft hover:text-ink pointer-coarse:h-11">
        <span className="flex shrink-0 gap-1.5 text-ink">{(now ? [now.connector] : used.slice(0, 4)).map((u) => <ConnectorMark key={u} id={u} name={nameOf(props.connectors, u)} size={16} logos={props.logos} />)}</span>
        {now ? <span key={now.id} role="status" className={`min-w-0 truncate text-hot-ink ${moves.unfold ? "animate-swap" : ""}`}>{now.says}{now.what && <> <span className="font-medium">{now.what}</span></>}</span>
          : <span className="min-w-0 truncate">Used {new Intl.ListFormat("en").format(names)}</span>}
        {!now && <span className="shrink-0 text-[13px] text-dim tabular-nums">{steps.length} {steps.length > 1 ? "steps" : "step"}</span>}
        <span className={`shrink-0 text-dim ${moves.unfold ? "transition-transform duration-200" : ""} ${open ? "rotate-180" : ""}`}><set.fold size={12} /></span>
      </button>
      {open && (
        <ol id={id} className={`mb-1 ml-[7px] border-l border-edge pl-[18px] ${moves.unfold ? "animate-swap" : ""}`}>
          {steps.map((s) => (
            <li key={s.id} className="flex min-h-8 items-center gap-2.5 leading-5">
              <span className="shrink-0 text-soft"><ConnectorMark id={s.connector} name={nameOf(props.connectors, s.connector)} size={14} logos={props.logos} /></span>
              <span className="min-w-0 flex-1 truncate text-soft">{s.says}{s.what && <> <span className="font-medium text-ink">{s.what}</span></>}</span>
              {s.state === "failed" ? <span className="flex shrink-0 items-center gap-1.5 text-[13px]"><set.trouble size={13} />Failed</span> : s.state === "running" ? <span className="shrink-0 text-[13px] text-hot-ink">Now</span> : s.seconds !== undefined && <span className="shrink-0 text-[13px] text-dim tabular-nums">{s.seconds.toFixed(1)}s</span>}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
