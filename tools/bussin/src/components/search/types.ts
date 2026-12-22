import type { ReactNode } from "react"
import type { Voice } from "@/components/composer/types"
import type { IconName, IconSet, IconSetName } from "@/components/icons"

export type Finish = "compact" | "soft" | "outline"
export type Material = "solid" | "frost" | "glass"
/** Each can be switched off. All of them also follow the system setting. */
export type Motion = {
  /** The drawer comes out from under the bar, and goes back in. */ drawer: boolean
  /** Cards make room for each other when what you typed changes. */ leaf: boolean
  /** The light goes with you from line to line. */ glide: boolean
  /** The next look is laid over the one before. */ look: boolean
  /** The picture of what you chose goes to its place on the page that opens. */ pull: boolean
  /** Icons act out what is going on. */ work: boolean
}
export type Look = { finish?: Finish; icons?: IconSetName | IconSet; motion?: Partial<Motion>; material?: Material; /** For frost and glass: how much of what is behind comes through, from 0 to 1. Up to 0.25, the usual, its words can be read over anything. */ clear?: number }

/** What can be done with a thing. The first is Enter, the second is Enter with Cmd or Ctrl. */
export type Act = { id: string; name: string; icon: IconName; /** "mod+shift+M". Works while the thing is lit. */ keys?: string; go: (t: Thing) => unknown; /** The search stays open, so the next one can be done. */ stays?: boolean; /** What it says once it is done: "Watered". */ done?: string }
/** One level deeper: other things to pick from. */
export type Level = { id: string; name: string; hint: string; icon: IconName; things: Thing[]; pick: (t: Thing) => unknown; /** What it says when it is done. */ done?: (t: Thing) => string }
/** It needs a few words first. The bar takes them. */
export type Asks = { name: string; hint: string; icon: IconName; go: (text: string) => unknown; done?: string; /** Why these words won't do, for the person. */ wrong?: (text: string) => string | undefined }

/** Something that can be found. Pictures aren't in it, so five thousand of them weigh nothing: `picture` draws one when it is looked at. */
export type Thing = {
  id: string
  /** Which group it belongs to. */
  kind: string
  name: string
  /** One quiet line: what it is, or where. */
  note?: string
  /** All that is in it. It is searched too, and the line that matched is shown. */
  text?: string
  /** What else people call it. Searched, never shown. */
  words?: string
  /** When, in as few letters as there are: "2 d". */
  when?: string
  icon?: IconName
  /** How likely it is, from 0 to 1. Settles what comes first between equals. */
  weight?: number
  keys?: string
  /** Instead of the acts of its kind. */
  acts?: Act[]
  into?: Level | (() => Level)
  asks?: Asks
}
export type Kind = { id: string; /** "Plants". */ name: string; /** "plant". */ one: string; icon: IconName; acts?: Act[]; /** How many are shown before you ask for more. */ most?: number }
/** Something to narrow it down to. Within one facet they add up, between facets they cut. */
export type Filter = { id: string; name: string; facet: string; icon?: IconName; /** What else someone may type for it. */ words?: string; is: (t: Thing) => boolean; /** Not in the row under the bar, only when it is typed. */ quiet?: boolean }
/** Shown before anything is typed. */
export type Shelf = { id: string; name: string; things: { id: string; /** Why it is here: "Flowers tonight". */ why?: string }[] }
/** Results from somewhere that takes its time. Your app asks, and says how it is going. */
export type Late = { id: string; name: string; icon: IconName; state: "looking" | "here" | "failed" | "offline"; things?: Thing[]; /** "Looking through the letters". */ says?: string; retry?: () => void }
export type Agent = { name: string; face?: (size: number) => ReactNode }

export type SearchProps = Look & {
  /** Everything there is. Keep the same array while nothing changes: it is read once. */
  things: Thing[]
  kinds: Kind[]
  filters?: Filter[]
  shelves?: Shelf[]
  late?: Late[]
  /** Told when what is looked for changes, for results from elsewhere. */
  onQuery?: (query: string, filters: string[]) => void
  /** Enter, or a press. Left out, the first act of the thing. */
  onOpen?: (t: Thing) => void
  /** A question nothing here answers. It gets the words as they are. */
  onAsk?: (question: string) => void
  agent?: Agent
  picture?: (t: Thing, size: number) => ReactNode
  /** What is seen of the lit one beside the list. Left out: its picture, large, and its words. */
  look?: (t: Thing) => ReactNode
  /** Speech to text, as in the composer: useDictation(). */
  voice?: Voice
  hint?: string
  /** What is in it when it is first drawn: words, and filters by their id. */
  start?: { query?: string; on?: string[] }
  /** What opens it from anywhere, shown in the bar: "mod+K". */
  keys?: string
  /** What it is for a screen reader. */
  label?: string
  /** Sums, units and dates are answered. */
  answers?: boolean
  /** The day it is, for answers about dates. Left out: today. */
  today?: () => Date
}
