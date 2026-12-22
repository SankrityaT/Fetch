"use client"

import { useLayoutEffect, useRef, useState, type PointerEvent } from "react"
import { useComposer } from "./composer"
import taste from "./composer.taste.json"
import { useGone } from "./gone"
import { Grow } from "./grow"
import type { Queued } from "./types"

const says = (q: Queued) => q.text.trim().replace(/\s+/g, " ") || q.attachments[0]?.name || ""
const SMALL = "grid size-7 shrink-0 place-items-center rounded-[8px] text-dim hover:bg-wash hover:text-ink pointer-coarse:size-9"

/** Messages written while the agent works. The top one goes next, by itself, when the agent is done. */
export function ComposerQueue() {
  const { queue, setQueue, edit, sendNow, icons, motion, field } = useComposer()
  const { list, leave, back, watch } = useGone(queue, motion.settle)
  const [drag, setDrag] = useState<{ id: string; from: number; to: number; dy: number; tall: number; y: number } | null>(null)
  const rows = useRef<HTMLOListElement>(null)
  const landed = useRef<{ id: string; off: number; focus: boolean } | null>(null)
  const { grip: Grip, close: Close, send: Send, undo: Undo, file: File } = icons.icons

  const move = (id: string, to: number, off: number, focus: boolean) => {
    const from = queue.findIndex((q) => q.id === id), next = [...queue]
    if (from < 0) return
    next.splice(Math.max(0, Math.min(queue.length - 1, to)), 0, ...next.splice(from, 1))
    landed.current = { id, off, focus }
    setQueue(next)
  }
  // Let go anywhere, and it finishes the last few pixels by itself.
  useLayoutEffect(() => {
    const l = landed.current, el = l && rows.current?.querySelector<HTMLElement>(`[data-id="${l.id}"]`)
    if (!l || !el || drag) return
    landed.current = null
    if (l.focus) el.querySelector<HTMLElement>("[data-grip]")?.focus()
    if (motion.settle && l.off) el.animate([{ translate: `0 ${l.off}px` }, { translate: "0 0" }], { duration: taste.motion.settle.ms, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" })
  })

  const lift = (e: PointerEvent<HTMLElement>, id: string, from: number) => {
    if (e.button || queue.length < 2) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ id, from, to: from, dy: 0, y: e.clientY, tall: e.currentTarget.closest("li")!.offsetHeight })
  }
  const pull = (e: PointerEvent) => {
    if (!drag) return
    const dy = Math.max(-drag.from * drag.tall, Math.min((queue.length - 1 - drag.from) * drag.tall, e.clientY - drag.y))
    setDrag({ ...drag, dy, to: drag.from + Math.round(dy / drag.tall) })
  }
  const drop = () => { if (drag) { move(drag.id, drag.to, drag.dy - (drag.to - drag.from) * drag.tall, false); setDrag(null) } }

  return (
    <Grow keep="start" most={taste.limits.queue.px} smooth={motion.settle}>
      {list.length > 0 && <ol ref={rows} {...watch} data-part="queue" aria-label="Messages waiting to be sent" className="px-[calc(var(--edge)-var(--r)*.3)] pt-1.5">
        {list.map(({ item, was, shut }, i) => {
          const at = queue.findIndex((q) => q.id === item.id), up = drag?.id === item.id
          const make = drag && !up && at >= 0 ? (at > drag.from && at <= drag.to ? -drag.tall : at < drag.from && at >= drag.to ? drag.tall : 0) : 0
          return (
            <li key={item.id} data-id={item.id} data-slot="row" data-shut={shut}
              style={{ translate: `0 ${up ? drag.dy : make}px`, transitionProperty: up ? "none" : drag ? "translate" : "max-height, opacity", transitionDuration: motion.settle ? "180ms" : "0ms" }}
              className={`group/row relative flex h-9 max-h-9 items-center gap-1.5 text-[13px] ease-out data-shut:max-h-0 data-shut:opacity-0 ${up ? "z-10" : ""}`}>
              {was ? <>
                <span className="flex-1 truncate pl-5 text-dim">Removed</span>
                <button type="button" autoFocus aria-label="Bring it back" onClick={() => setQueue(back(i))} className={`${SMALL} -mr-[7px] text-ink pointer-coarse:-mr-[11px]`}><Undo size={14} /></button>
              </> : <>
                {up && <span aria-hidden className="absolute -inset-x-[calc(var(--edge)-var(--r)*.3-3px)] inset-y-0.5 rounded-[9px] bg-shell shadow-compact" />}
                <button type="button" data-grip aria-label={`Move “${says(item)}”. Use the arrow keys.`} onPointerDown={(e) => lift(e, item.id, at)} onPointerMove={pull} onPointerUp={drop} onPointerCancel={() => setDrag(null)}
                  onKeyDown={(e) => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (by) { e.preventDefault(); move(item.id, at + by, 0, true) } }}
                  className={`relative flex h-9 shrink-0 touch-none rounded-[8px] -outline-offset-2 items-center text-dim hover:text-ink ${queue.length < 2 ? "cursor-default" : up ? "cursor-grabbing" : "cursor-grab"}`}><Grip size={14} /></button>
                <button type="button" title="Edit" onClick={() => edit(at)} className="relative flex h-full min-w-0 flex-1 items-center gap-2.5 rounded-[8px] -outline-offset-2 text-start text-ink">
                  <span className={`truncate ${motion.heat ? "animate-cool" : ""}`}>{says(item)}</span>
                  {item.attachments.length > 0 && <span className="flex shrink-0 items-center gap-1 text-dim tabular-nums"><File size={13} />{item.attachments.length}</span>}
                </button>
                <span className="relative -mr-[7px] flex gap-1 pointer-coarse:-mr-[11px] pointer-coarse:gap-0 opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 pointer-coarse:opacity-100">
                  <button type="button" title="Send now" aria-label="Send now, without waiting" onClick={() => sendNow(at)} className={SMALL}><Send size={14} /></button>
                  <button type="button" title="Remove" aria-label="Remove" onClick={() => { leave(item, i); setQueue(queue.filter((q) => q.id !== item.id)); if (matchMedia("(pointer: coarse)").matches) field.current?.blur() }} className={SMALL}><Close size={12} /></button>
                </span>
              </>}
            </li>
          )
        })}
      </ol>}
    </Grow>
  )
}
