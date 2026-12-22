import type { ReactNode } from "react"
import type { IconName, IconSet, IconSetName } from "@/components/icons"

export type Finish = "compact" | "soft" | "outline"
export type Size = "small" | "medium" | "large"
/** main: the one thing to do here. quiet: anything else. plain: a helper, no more than words until you point at it. */
export type Kind = "main" | "quiet" | "plain"
/** Each can be switched off. All of them also follow the system setting. */
export type Motion = { press: boolean; glide: boolean; swap: boolean; heat: boolean }
/** Where a button is with what it was asked. */
export type Phase = "rest" | "holding" | "hint" | "busy" | "done" | "undo" | "failed"

/** What a button says besides its name. Room for the longest is kept from the start, so it never changes its width. */
export type Says = { busy?: string; done?: string; failed?: string; hint?: string }
/** Handed to what the button does. */
export type Doing = { /** Aborted when someone presses Stop. */ signal: AbortSignal; /** How far it is, from 0 to 1, if you know. */ progress: (n: number) => void }

export type Look = { finish?: Finish; icons?: IconSetName | IconSet; motion?: Partial<Motion>; size?: Size; kind?: Kind }

export type ButtonProps = Look & {
  /** What it does, starting with a verb. */
  children: string
  icon?: IconName
  /** Only the icon is shown. The words are still there for a screen reader, and when someone rests on it. */
  bare?: boolean
  /** Return a promise and the button follows it: busy, then done, or failed if it throws or gives back false. */
  onPress?: (d: Doing) => unknown
  says?: Says
  /** After it is done, the same button says Undo for a few seconds, and takes it back. */
  onUndo?: () => void
  /** While it is busy, pressing again stops it. Its signal is aborted. */
  stops?: boolean
  /** For what can't be taken back: it has to be held this many milliseconds. True is 900. */
  hold?: boolean | number
  /** For one that stays pressed, such as Bold. */
  on?: boolean
  /** Why it can't be pressed now, in words for the person: "Add a name first". Pressing it says so. */
  off?: string | false
  /** Something small after the words: a count, or the keys that do the same. */
  end?: ReactNode
  className?: string
  id?: string
  /** Told whenever it goes on: busy, done, undo, failed, rest. */
  onPhase?: (p: Phase) => void
  /** Other words it may get later. Room is kept for them too. */
  room?: { name: string; icon?: IconName }[]
  "data-part"?: string
  type?: "button" | "submit"
  "aria-haspopup"?: "menu"
  "aria-expanded"?: boolean
}

export type Way = { id: string; name: string; icon?: IconName; note?: string; says?: Says }

export type SplitProps = Look & Pick<ButtonProps, "onUndo" | "off" | "className"> & {
  /** The ways of doing one thing: send now, send later. The first is the usual one. */
  ways: Way[]
  /** Which one is on the button. It stays there for next time. */
  value: string
  onChange: (id: string) => void
  onPress: (id: string, d: Doing) => unknown
  /** Names the list: "Ways to send". */
  label: string
  "data-part"?: string
}

export type GroupProps = Look & { /** What they have in common: "Format". */ label: string; children: ReactNode; className?: string; "data-part"?: string }

export type Option = { id: string; name: string; icon?: IconName; /** How many are in there, or anything as small. */ end?: ReactNode; off?: boolean }
/** pill: round ends. squircle: corners that ease in. block: nearly square. leaf: two round corners, two sharp. Left out, the finish decides. */
export type Shape = "pill" | "squircle" | "block" | "leaf"
/** solid: a tray with a raised thumb. frost: blurred behind. glass: a lens that bends what is behind it. ink: a dark thumb. line: no tray, only a line under it. */
export type Material = "solid" | "frost" | "glass" | "ink" | "line"

export type SegmentsProps = Look & {
  shape?: Shape
  material?: Material
  /** For frost and glass: how much of what is behind comes through, from 0 to 1. Up to 0.25, the usual, its words can be read over anything. */
  clear?: number
  /** Only the icons are shown. The names stay for a screen reader, and when someone rests on one. */
  bare?: boolean
  label: string
  options: Option[]
  value: string
  onChange: (id: string) => void
  /** Fills the width it is given. */
  wide?: boolean
  /** For a form: the value is sent under this name. */
  name?: string
  className?: string
  "data-part"?: string
}
