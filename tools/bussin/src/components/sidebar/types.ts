import type { ReactNode } from "react"
import type { IconName } from "@/components/icons"

export type Finish = "compact" | "soft" | "outline"
export type Motion = { fold: boolean; heat: boolean; open: boolean; glide: boolean }

/** working: the agent is at it now. waiting: it can't go on without you. failed: it gave up. Leave out when nothing is going on. */
export type State = "working" | "waiting" | "failed" | "done"

export type Chat = {
  id: string
  name: string
  /** What it is about, so it can be told apart when only icons are left. */
  icon?: IconName
  state?: State
  /** What it is doing this second, what it asks you, or how it ended: "Running pnpm test", "Asks to open a pull request". */
  says?: string
  /** When something last happened in it, in milliseconds. */
  at: number
  /** Something was said in it that you haven't seen. */
  unread?: boolean
  pinned?: boolean
  /** While it waits: what it wants to do, for the card you answer on. Without it the card only leads to the chat. */
  asks?: Asks
  /** Agents it sent out, or chats that grew out of it. They hang under it, one level deep. */
  under?: Chat[]
}
/** `what` is the thing itself: "Refund $48 to Ines". `with`: the mark of the app it goes to. */
export type Asks = { what: string; with?: ReactNode; /** Instead of Allow: "Refund". */ yes?: string; /** Instead of Don't. */ no?: string }

/** What can be done to a whole chat. Leave one out and it isn't offered anywhere. The sidebar and the header share these. */
export type Does = {
  onRename?: (id: string, name: string) => void
  onPin?: (id: string, pinned: boolean) => void
  onRead?: (id: string, read: boolean) => void
  onArchive?: (id: string) => void
  /** Brings back what was just put away. Without it no Undo is offered. */
  onRestore?: (id: string) => void
  /** Your answer to what a chat asks. It comes after the few seconds in which it can be taken back. */
  onAnswer?: (id: string, yes: boolean) => void
}

/** A place in your app that isn't a chat. */
export type Place = { id: string; name: string; icon: IconName; /** A few characters at the end, such as a count. */ end?: ReactNode }
/** A workspace, a team or an account that has chats of its own. */
export type Space = { id: string; name: string; note?: string; /** Its logo. Without one it gets its first letter. */ mark?: ReactNode }
/** One line in a menu. `said` takes the place of its name for a moment once it is done: "Copied". */
export type Action = { id: string; name: string; note?: string; icon?: IconName; mark?: ReactNode; go: () => unknown; on?: boolean; said?: string }

export type Account = {
  name: string
  picture?: ReactNode
  /** How much is left of what they may use, 0 to 1, and in words: "62% left until Monday". */
  left?: { of: number; says: string }
  /** What the line does when there is nothing to measure: "Free plan". */
  note?: string
  does?: Action[]
}
