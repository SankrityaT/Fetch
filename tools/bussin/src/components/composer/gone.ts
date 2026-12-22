"use client"

import { useEffect, useRef, useState, type PointerEvent } from "react"
import taste from "./composer.taste.json"

/**
 * Something removed leaves its place behind, holding Undo where the cross was. The place closes only once
 * the pointer has left, so nothing slides under your hand.
 */
export function useGone<T extends { id: string }>(now: T[], smooth: boolean) {
  const [gone, setGone] = useState<{ item: T; at: number; wide: number; shut?: boolean }[]>([])
  const inside = useRef(false)
  const list = now.map((item) => ({ item, was: false, wide: 0, shut: undefined as boolean | undefined }))
  for (const g of [...gone].sort((a, b) => a.at - b.at)) if (!now.some((x) => x.id === g.item.id)) list.splice(Math.min(g.at, list.length), 0, { item: g.item, was: true, wide: g.wide, shut: g.shut })

  const tidy = () => {
    setGone((all) => all.map((g) => ({ ...g, shut: true })))
    setTimeout(() => setGone((all) => all.filter((g) => !g.shut)), smooth ? taste.motion.settle.ms : 0)
  }
  useEffect(() => {
    if (!gone.length || gone.some((g) => g.shut)) return
    const id = setTimeout(() => { if (!inside.current) tidy() }, taste.limits.undo.seconds * 1000)
    return () => clearTimeout(id)
  })
  return {
    list,
    /** Say where it was, so the place can stay. Then take it out of your own list. */
    leave: (item: T, at: number, wide = 0) => setGone((all) => [...all.filter((g) => !g.shut), { item, at, wide }]),
    /** Your own list again, with this one back where it was. */
    back: (i: number) => {
      const { item } = list[i]
      setGone((all) => all.filter((g) => g.item.id !== item.id))
      return list.slice(0, i).filter((l) => !l.was).map((l) => l.item).concat(item, list.slice(i + 1).filter((l) => !l.was).map((l) => l.item))
    },
    watch: {
      onPointerEnter: (e: PointerEvent) => { inside.current = e.pointerType === "mouse" },
      onPointerLeave: (e: PointerEvent) => { if (e.pointerType === "mouse") { inside.current = false; if (gone.length) tidy() } },
    },
  }
}
