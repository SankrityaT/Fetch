"use client"

import { createContext, useContext } from "react"
import { iconSets, type IconSet } from "@/components/icons"
import taste from "./buttons.taste.json"
import type { Finish, Kind, Look, Motion, Size } from "./types"

/** What a group hands to the buttons in it, so it is said once. */
export type Shared = Look & { group?: boolean }
export const LookContext = createContext<Shared>({})

export const HEIGHT: Record<Size, number> = { small: 30, medium: 36, large: 44 }
/** In rem, so a button grows with the size of text someone has chosen. */
export const rem = (px: number) => `${px / 16}rem`
export const TEXT: Record<Size, string> = { small: "text-[.8125rem]", medium: "text-sm", large: "text-[.9375rem]" }
export const ICON: Record<Size, number> = { small: 14, medium: 16, large: 18 }
const ALL: Motion = { press: true, glide: true, swap: true, heat: true }

/** Its own settings first, then its group's, then the usual ones. */
export function useLook(own: Look) {
  const up = useContext(LookContext), finish: Finish = own.finish ?? up.finish ?? "compact", size: Size = own.size ?? up.size ?? "medium", kind: Kind = own.kind ?? up.kind ?? "quiet", icons = own.icons ?? up.icons ?? "dots"
  const f = taste.finishes[finish]
  return {
    finish, size, kind, icons: (typeof icons === "string" ? iconSets[icons] : icons) as IconSet, motion: { ...ALL, ...up.motion, ...own.motion } as Motion, group: !!up.group,
    /** The corner of a button on its own is the inner corner of a card, so it fits into one. */
    height: HEIGHT[size], gap: 4, corner: Math.min(f.radius - f.gap, HEIGHT[size] / 2),
  }
}
