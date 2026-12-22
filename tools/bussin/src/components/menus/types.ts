import type { ReactNode } from "react"
import type { IconName, IconSet, IconSetName } from "@/components/icons"
import type { Finish, Kind, Size } from "@/components/buttons/types"

export type { Finish } from "@/components/buttons/types"
/** Each can be switched off. All of them also follow the system setting. */
export type Motion = { roll: boolean; glide: boolean; swap: boolean; heat: boolean }
/** solid: a card. frost: blurred behind. glass: the same, and its rim bends what is behind it. */
export type Material = "solid" | "frost" | "glass"
export type Look = { material?: Material; /** For frost and glass: how much of what is behind comes through, from 0 to 1. The usual is 0.25. Clearer, it evens out what is behind it, so it can still be read. */ clear?: number;  finish?: Finish; icons?: IconSetName | IconSet; motion?: Partial<Motion>; size?: Size; kind?: Kind }

/** What any line shows, in a menu or in a list to pick from. */
export type Line = {
  id: string
  name: string
  icon?: IconName
  /** A logo, a face, a colour or a small drawing of what it does. It takes the place of the icon. */
  mark?: ReactNode
  /** A second, quieter line: what it means, or what happens. */
  note?: string
  /** Why it can't be picked now, in words for the person. It is shown under the name, so nobody has to guess. */
  off?: string | false
}

export type Item = Line & {
  /** Does it. Return a promise and the line waits for it. False, or an error, and it says that it didn't work. */
  go?: () => unknown
  /** "mod+shift+D". Shown as this computer writes it, and it works, as long as the menu's button is on the page. */
  keys?: string
  /** For something that is on or off. Pressing it leaves the menu open, so you see it change. */
  on?: boolean
  /** Said in its place for a moment once it is done: "Copied". */
  said?: string
  /** For what can't be taken back: held, not pressed. Words for that: "Hold to delete". */
  hold?: string
  /** More to choose from, one level further. */
  items?: Items
}
export type Group<T extends Line = Item> = { group: string; /** Without a name there is only a line above it. */ name?: string; items: T[] }
export type Items = (Item | Group)[]

export type Option = Line & { /** More words it can be found by. */ words?: string; /** How its name is drawn: a typeface in itself. */ style?: React.CSSProperties }
export type Options = (Option | Group<Option>)[]

type Trigger = Look & {
  icon?: IconName
  className?: string
  off?: string | false
  "data-part"?: string
}
export type MenuProps = Trigger & {
  /** What the button says, and what the menu is called. */
  label: string
  items: Items
  /** The button is the top of its menu: one piece, as wide as the button. For a workspace, an account, anything with room. */
  joined?: boolean
  /** A logo, a face or a letter in place of the icon. */
  mark?: ReactNode
  /** Only its icon is shown. */
  bare?: boolean
  /** Lines up with the right edge of its button. */
  right?: boolean
  /** The keys on its lines work while the menu is on the page. */
  live?: boolean
}
export type ContextProps = Look & { label: string; items: Items; children: ReactNode; className?: string }

export type SelectProps = Trigger & {
  label: string
  options: Options
  /** Shows the label in front of what is picked. */
  labelled?: boolean
  /** What it says while nothing is picked. */
  empty?: string
  /** A field to look for one. Left out, it comes with more than nine. */
  find?: boolean
  /** Told what is being pointed at, so you can show it before it is picked. Null once nothing is. */
  onLook?: (id: string | null) => void
  wide?: boolean
  /** For a form: the value is sent under this name. */
  name?: string
} & ({ many?: false; value: string | null; onChange: (id: string) => void } | { many: true; value: string[]; onChange: (ids: string[]) => void })
