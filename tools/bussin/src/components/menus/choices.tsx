"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Button } from "@/components/buttons/button"
import { Row, useMenuLook } from "./rows"
import type { Asked } from "./tool"
import type { Look } from "./types"

type Props = Look & { asked: Asked; /** What was taken. Null while it is open. */ value: string[] | null; onChange: (ids: string[] | null) => void; className?: string; "data-part"?: string }

/** A question from the agent, answered with a press instead of a sentence. Answered, only the answer stays, with a way back. */
export function Choices({ asked, value, onChange, className = "", ...own }: Props) {
  const look = useMenuLook(own), id = useId(), [lit, setLit] = useState<string | null>(null), [some, setSome] = useState<string[]>(value ?? []), { many, options } = asked
  // Answering takes the pressed line away, and changing it takes the button away. The keyboard goes to what came instead.
  const root = useRef<HTMLDivElement>(null), was = useRef(value)
  useEffect(() => {
    if (!!was.current === !!value) return
    was.current = value
    const now = document.activeElement
    if (now === document.body ? mine.current : root.current?.contains(now)) root.current?.querySelector<HTMLElement>(value ? "[data-change] button" : "[data-choice] button")?.focus({ preventScroll: true })
  }, [value])
  const mine = useRef(false)
  const take = (o: string) => { if (value) return; if (many) setSome((s) => (s.includes(o) ? s.filter((x) => x !== o) : [...s, o])); else onChange([o]) }
  const skin = look.finish === "outline" ? "shadow-outline" : look.finish === "soft" ? "bg-shell shadow-soft" : "bg-shell shadow-compact"
  return (
    <div ref={root} onFocus={() => { mine.current = true }} onBlur={(e) => { if (e.relatedTarget) mine.current = false }} data-choices data-part={own["data-part"]} data-done={value ? "" : undefined} className={`w-full max-w-[420px] min-w-0 text-sm ${skin} ${className}`} style={{ borderRadius: look.radius, padding: look.pad }}>
      <p id={id} className="px-2.5 pt-1.5 pb-1 text-[13px] leading-5 text-pretty text-soft">{asked.question}</p>
      <div role="group" aria-labelledby={id} onPointerLeave={() => setLit(null)}>
        {options.map((o) => {
          const kept = !value || value.includes(o.id), on = (value ?? some).includes(o.id)
          return (
            <div key={o.id} data-choice={o.id} inert={!kept} className={`grid ${kept ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"} ${look.motion.swap ? "transition-[grid-template-rows,opacity] duration-280 ease-out motion-reduce:transition-none" : ""}`}>
              <button type="button" role={many ? "checkbox" : undefined} aria-checked={many ? on : undefined} tabIndex={value ? -1 : 0} onClick={() => take(o.id)} onPointerMove={(e) => e.pointerType === "mouse" && setLit(o.id)}
                style={{ borderRadius: Math.max(5, look.radius - look.pad) }} className={`min-h-0 w-full min-w-0 overflow-hidden text-start -outline-offset-2 ${value ? "cursor-default" : lit === o.id ? "bg-wash" : ""}`}>
                <Row line={o} look={look} role="presentation" id={`${id}${o.id}`} lit={false} on={on} ticks marks={options.some((x) => x.icon)} />
              </button>
            </div>
          )
        })}
      </div>
      {(many || value) && <div data-change={value ? "" : undefined} className="flex justify-end px-0 pt-1">
        {value ? <Button finish={look.finish} icons={own.icons} size="small" kind="plain" icon="undo" onPress={() => { setSome(value); onChange(null) }}>Change</Button>
          : <Button finish={look.finish} icons={own.icons} size="small" kind="main" off={!some.length && "Pick at least one"} onPress={() => onChange(options.filter((o) => some.includes(o.id)).map((o) => o.id))}>{some.length > 1 ? `Take these ${some.length}` : "Take this"}</Button>}
      </div>}
    </div>
  )
}
