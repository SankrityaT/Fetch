import type { ReactNode, RefObject } from "react"
import type { ButtonProps, Doing, Says } from "@/components/buttons/types"
import type { IconName, IconSet, IconSetName } from "@/components/icons"

export type Finish = "compact" | "soft" | "outline"
/** solid: like a card. frost: blurred behind. glass: blurred, and bent at its rim. */
export type Material = "solid" | "frost" | "glass"
/** Each can be switched off. All of them also follow the system setting. `press` is for the buttons in it. */
export type Motion = { grow: boolean; back: boolean; size: boolean; go: boolean; press: boolean }
/** middle: over what you were doing. side: beside it, for a longer list. bottom: a sheet you can pull. Where it is narrow, all of them are a sheet. */
export type Place = "middle" | "side" | "bottom"
export type Look = { finish?: Finish; icons?: IconSetName | IconSet; motion?: Partial<Motion>; material?: Material; /** For frost and glass: how much of what is behind comes through, from 0 to 1. Up to 0.25, the usual, its words can be read over anything. */ clear?: number }

export type DialogProps = Look & {
  open: boolean
  /** Someone wants to leave, or the main button is done. Put `open` to false. What was changed has been asked about by then. */
  onClose: () => void
  /** It is gone, and the page has the keyboard again. */
  onClosed?: () => void
  /** What it grows out of. Left out, it is the button that was just pressed. */
  from?: RefObject<HTMLElement | null>
  /** Where it goes when it closes, if not back: into the thing it has made. Asked for at that moment. */
  lands?: () => Element | null | undefined
  place?: Place
  /** small: a question. medium: a form. large: something to look through. */
  size?: "small" | "medium" | "large"
  /** Something in it was changed and not kept. Closing then asks first, in the same place. Say what, if you can: "You changed the name." */
  dirty?: boolean | string
  /** It has to be answered: a question before something that can't be undone. */
  asks?: boolean
  /** Its name, if it has no DialogHead. */
  label?: string
  children: ReactNode
}

/** Something a question is about, drawn as itself. */
export type Thing = { id: string; name: string; picture?: ReactNode; icon?: IconName }
/** Something else that will happen, or that stays as it is. */
export type Also = { icon: IconName; says: string }

export type MainProps = Omit<ButtonProps, "onUndo"> & { /** Why it failed, in words for the person. */ why?: (error: unknown) => string }

export type QuestionProps = {
  /** Asks it, and names the thing: "Delete Bergen to Bodø?" */
  title: string
  says?: string
  /** What it is about. The things themselves, not how many. */
  things?: Thing[]
  /** How many more there are than you hand over. */
  more?: number
  /** Single ones can be taken out before saying yes. */
  picks?: boolean
  also?: Also[]
  /** One detail to settle first. */
  choice?: { label: string; options: { id: string; name: string; icon?: IconName }[]; value: string }
  /** The answer that changes nothing. */
  keep?: string
  /** The answer that does it, starting with a verb. */
  does: { name: string; icon?: IconName; says?: Says; /** It can't be undone, so it is held. */ hold?: boolean | number; why?: (error: unknown) => string }
  /** Gets the things that are still in, and the detail. Return a promise and the button follows it. */
  onDo: (things: Thing[], choice: string | undefined, d: Doing) => unknown
  onKeep: () => void
}
