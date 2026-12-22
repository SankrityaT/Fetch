"use client"

import { useEffect, useRef, useSyncExternalStore } from "react"
import type { Group, Item, Items, Line } from "./types"

const none = () => () => {}
const apple = () => /Mac|iP(hone|ad|od)/.test(navigator.platform)
/** The server can't know, so it says nothing until the page does. */
export const useApple = () => useSyncExternalStore(none, apple, () => null)

const MAC: Record<string, string> = { mod: "⌘", shift: "⇧", alt: "⌥", ctrl: "⌃", enter: "↩", backspace: "⌫", up: "↑", down: "↓", left: "←", right: "→" }
const PC: Record<string, string> = { mod: "Ctrl", shift: "Shift", alt: "Alt", ctrl: "Ctrl", enter: "Enter", backspace: "Backspace", up: "↑", down: "↓", left: "←", right: "→" }
export const spell = (keys: string, mac: boolean) => { const all = keys.toLowerCase().split("+").map((k) => (mac ? MAC : PC)[k] ?? k.toUpperCase()); return mac ? all.join("") : all.join("+") }

export function Keys({ keys, className = "" }: { keys: string; className?: string }) {
  const mac = useApple()
  return <kbd aria-hidden className={`shrink-0 font-sans text-[.8125rem] tracking-[.04em] text-soft tabular-nums ${mac === null ? "invisible" : ""} ${className}`}>{spell(keys, mac !== false)}</kbd>
}

export const isGroup = <T extends Line>(x: T | Group<T>): x is Group<T> => "group" in x
export const flat = (items: Items): Item[] => items.flatMap((x) => (isGroup(x) ? x.items : [x]))
const deep = (items: Items): Item[] => flat(items).flatMap((i) => [i, ...(i.items ? deep(i.items) : [])])

/** Makes the keys that are written on the lines work. */
export function useKeys(items: Items, on: boolean) {
  const latest = useRef(items)
  useEffect(() => { latest.current = items })
  useEffect(() => {
    if (!on) return
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented) return
      const typing = (e.target as Element).closest?.("input, textarea, [contenteditable]")
      const hit = deep(latest.current).find((i) => {
        if (!i.keys || i.off || i.hold || !i.go) return false
        const k = i.keys.toLowerCase().split("+"), last = k.at(-1)!, mod = k.includes("mod")
        if (typing && !mod) return false
        const cmd = apple() ? e.metaKey : e.ctrlKey, ctrl = apple() ? e.ctrlKey : false
        return cmd === mod && ctrl === k.includes("ctrl") && e.shiftKey === k.includes("shift") && e.altKey === k.includes("alt") && (e.key.toLowerCase() === last || e.code === `Key${last.toUpperCase()}` || e.key.toLowerCase() === `arrow${last}`)
      })
      if (hit) { e.preventDefault(); void hit.go!() }
    }
    addEventListener("keydown", key)
    return () => removeEventListener("keydown", key)
  }, [on])
}
