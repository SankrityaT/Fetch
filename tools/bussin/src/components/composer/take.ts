"use client"

import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import type { Voice } from "./types"

const words = (s = "") => s.trim().split(/\s+/).filter(Boolean)
/** Types at the caret the way a person would, so the browser's own undo still works. */
export const type = (el: HTMLTextAreaElement, from: number, to: number, text: string) => {
  el.focus()
  el.setSelectionRange(from, to)
  if (document.execCommand(text ? "insertText" : "delete", false, text)) return
  el.setRangeText(text, from, to, "end")
  el.dispatchEvent(new Event("input", { bubbles: true }))
}

/** Spoken words as they are drawn: `sure` of them are settled, the rest may still change. */
export type Spoken = { at: number; lead: string; words: string[]; sure: number; first: number; tail: string }
export const written = (s: Spoken) => s.lead + s.words.join(" ") + s.tail

/**
 * Spoken words are drawn where the caret was, but only typed into the box once they stop changing hands:
 * when you stop, send, type or click. So one undo takes back the whole thing you said.
 */
export function useTake(voice: Voice | undefined, text: string, field: RefObject<HTMLTextAreaElement | null>, place: RefObject<number | null>, write: (text: string) => void) {
  // `used` counts words that are already in the box, so a late correction never writes them twice.
  const [spot, setSpot] = useState<{ at: number; used: number } | null>(null)
  const [typed, setTyped] = useState<Spoken | null>(null)
  const on = !!voice?.on, was = useRef(false), late = useRef(() => {})

  let live: Spoken | null = null
  if (spot && voice) {
    const said = words(voice.said), all = [...said, ...words(voice.guess)].slice(spot.used)
    if (all.length) {
      const at = Math.min(spot.at, text.length), before = text.slice(0, at), after = text.slice(at)
      if (!before.trim() || /[.!?]\s*$/.test(before)) all[0] = all[0][0].toUpperCase() + all[0].slice(1)
      live = { at, words: all, sure: Math.max(0, said.length - spot.used), first: spot.used, lead: /\S$/.test(before) ? " " : "", tail: /^[^\s.,!?;:)]/.test(after) ? " " : "" }
    }
  }

  const commit = () => {
    if (!live) return
    const piece = written(live), el = field.current
    setTyped({ ...live, sure: live.words.length })
    setSpot(on ? { at: live.at + piece.length, used: live.first + live.words.length } : null)
    // On a phone, focusing the box would throw the keyboard up over what you just said.
    if (el && (document.activeElement === el || !matchMedia("(pointer: coarse)").matches)) type(el, live.at, live.at, piece)
    else write(text.slice(0, live.at) + piece + text.slice(live.at))
    place.current = live.at + piece.length
  }

  useEffect(() => {
    if (on && !was.current) setSpot({ at: place.current ?? text.length, used: 0 })
    // Outside React's own update: typing in the middle of one makes React set the box again, which wipes undo.
    if (!on && was.current) setTimeout(() => { late.current(); setSpot(null) })
    late.current = commit
    was.current = on
  })

  return {
    live,
    /** What to draw: words still arriving, or the last ones while they cool. */
    spoken: live ?? (typed && text.slice(typed.at).startsWith(written(typed)) ? typed : null),
    /** Where the next word will land. */
    at: on && spot ? Math.min(spot.at, text.length) : null,
    commit,
    /** The next word lands where the caret is now. */
    follow: useCallback((at: number) => setSpot((s) => (s && s.at !== at ? { ...s, at } : s)), []),
    /** Stops taking words in. What is drawn but not typed is gone. */
    drop: useCallback(() => setSpot(null), []),
  }
}
