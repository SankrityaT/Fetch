import type { ComponentType } from "react"

export type Finish = "compact" | "soft" | "outline"
export type Mark = ComponentType<{ size: number }>
export type Reads = "text" | "image" | "pdf" | "video" | "audio"

/** Dollars for a million tokens. */
export type Price = { in: number; out: number; /** Many makers charge more once a chat is long. */ over?: { above: number; in: number; out: number }[] }

/** Only the first three are needed. Whatever you leave out is simply not shown. */
export type Model = {
  id: string
  name: string
  /** Tokens it can hold. */
  window: number
  /** What it is good for, in a few words. */
  note?: string
  price?: Price
  /** From least to most. Any words your maker uses. */
  effort?: string[]
  /** The effort to begin with. Otherwise medium, or the middle one. */
  start?: string
  reads?: Reads[]
  /** Such as 2026-12-21. Marked New for two weeks. */
  released?: string
  /** Anyone can download and run it. */
  open?: boolean
  /** Ids it replaces, so a saved choice moves on by itself. */
  was?: string[]
}

export type Maker = {
  id: string
  name: string
  /** Other words people search for. */
  aka?: string
  /** plan: paid for already. key: paid by use. none: has to be connected first. */
  access?: "plan" | "key" | "none"
  models: Model[]
}

export type Choice = { model: string; effort?: string }
export type Motion = { open: boolean; glide: boolean }
