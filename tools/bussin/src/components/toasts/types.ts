import type { ReactNode } from "react"
import type { IconName, IconSet, IconSetName } from "@/components/icons"

export type Finish = "compact" | "soft" | "outline"
/** solid: a card. frost: blurred behind. glass: its rim bends what is behind it. */
export type Material = "solid" | "frost" | "glass"
/** Start and end turn round where people read from right to left. */
export type Place = "top-start" | "top" | "top-end" | "bottom-start" | "bottom" | "bottom-end"
/** Each can be switched off. All of them also follow the system setting. */
export type Motion = { arrive: boolean; home: boolean; fan: boolean; swap: boolean; heat: boolean }

/** What a toast is about: a file, a person, a letter. It is in the toast, small, and goes to where it lives when the toast leaves. */
export type Thing = {
  /** Drawn to fill a square of 48px: a picture, a face, a small chart. An icon will do if there is nothing to see. */
  picture?: ReactNode
  icon?: IconName
  /** Where it lives: the data-home of an element. Several are tried in turn, so a file can go to its tile, or to the word Files when its tile is not on the screen. */
  home?: string | string[]
  /** Where it was until now. It is seen coming from there, and Undo puts it back. */
  from?: string | string[]
}
export type Answer = { name: string; icon?: IconName; /** The likely one. */ main?: boolean; /** Return nothing and the toast leaves. Change it yourself, with what toast() gave you, and return false to keep it. */ go?: () => void | false }
/** work: going on now. waits: for something outside, such as being online again. */
export type State = "news" | "work" | "waits" | "done" | "failed"

export type Toast = {
  /** What happened, in a few words. With a function, it is told how many there are by now. */
  title: string | ((count: number) => string)
  says?: string | ((count: number) => string)
  about?: Thing | Thing[]
  state?: State
  /** How far the work is, 0 to 1. The picture is uncovered as far. */
  far?: number
  /** Two with the same word become one, with a count. */
  same?: string
  /** How long it stays, in ms. False: until it is put away. Left out, 5 seconds, 8 with an undo. One with answers, at work, waiting or failed never leaves by itself. */
  stays?: number | false
  /** Takes it back. The time left is shown on the button. */
  undo?: () => void
  /** Goes to what it is about. The whole toast can be pressed. */
  go?: { name: string; icon?: IconName; go: () => void }
  /** Another try, for one that failed. */
  again?: () => void
  /** Stops the work. */
  stop?: () => void
  /** Up to two. It stays until one is given. */
  answers?: Answer[]
  /** Told once it is gone, and how. */
  onGone?: (how: Leaving["by"]) => void
}
export type Item = Toast & { id: string; count: number; /** When it last had something to say. */ at: number; /** It came while the window was hidden. */ away?: boolean }

/** How it left: its time was over, it was put away, thrown, taken back, or it was answered or followed. */
export type Leaving = { by: "time" | "hand" | "swipe" | "undo" | "answer" | "go" | "app"; /** Where a finger let go of it and how fast, in px and px per ms. */ x?: number; speed?: number }
/** What toast() gives back. */
export type Told = { id: string; /** The same toast, with something else to say. */ change: (to: Partial<Toast>) => void; close: () => void }

export type Doing = { /** Aborted when someone presses Stop. */ signal: AbortSignal; /** How far it is, 0 to 1, and what to say about it. */ progress: (far: number, says?: string) => void }
export type Work<T> = Omit<Toast, "state" | "far" | "again" | "stop" | "answers" | "undo"> & {
  /** What it becomes when it worked. */
  done?: Partial<Toast> | ((got: T) => Partial<Toast>)
  /** What it becomes when it did not. It offers another try by itself. */
  failed?: Partial<Toast> | ((why: unknown) => Partial<Toast>)
  /** Offers Stop while it works. */
  stops?: boolean
}

export type Look = { finish?: Finish; icons?: IconSetName | IconSet; motion?: Partial<Motion>; material?: Material; /** For frost and glass: how much of what is behind comes through, 0 to 1. Up to 0.25, the usual, the words can be read over anything. */ clear?: number }
