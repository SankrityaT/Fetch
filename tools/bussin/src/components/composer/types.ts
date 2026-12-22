import type { ReactNode } from "react"
import type { IconName } from "@/components/icons"

export type { Maker, Model } from "@/components/model-picker/types"

export type Finish = "compact" | "soft" | "outline"
export type Motion = { ring: boolean; heat: boolean; open: boolean; settle: boolean; /** The card opens as a pocket for what you drag onto it. */ drop: boolean }

/**
 * Something the strip says about this chat. What that is depends on the chat: a branch and a folder for code, your next
 * appointment for an assistant, an order for support.
 */
export type Place = {
  /** One of the set's icons by name, or anything of your own, such as an app's mark. */
  icon: IconName | ReactNode
  name: string
  /** Press to go there. */
  go?: () => void
  /** Press to choose another. `name` is the one chosen now. */
  options?: { id: string; name: string; note?: string; icon?: IconName }[]
  onPick?: (id: string) => void
}

/** Anything the agent can be pointed at: a file, a folder, a page, an earlier chat. */
export type Reference = {
  id: string
  /** What appears in the sentence after the @. */
  name: string
  icon: IconName
  detail?: string
  group?: string
  /** Other words it is found by: a branch, a repo. */
  aka?: string
  /** Said at the end of its row, such as how long ago it was touched. */
  end?: string
  /** Whatever the app needs to find it again. */
  data?: Record<string, unknown>
  /** Room it takes in the model's memory. */
  tokens?: number
}

export type Attachment = {
  id: string
  name: string
  icon: IconName
  /** Size or length, in words: "48 KB". */
  detail?: string
  tokens?: number
  /** 0 to 1 while it uploads. Leave out once it has arrived. */
  progress?: number
  failed?: boolean
  /** Where it is on this Mac. */
  path?: string
  /** An image to show instead of the icon. */
  preview?: string
  /** The words themselves, when it is a long paste. It can then be opened, edited and put back in the message. */
  text?: string
  /** What is in it, when it is a folder. describeFolder() fills this in. */
  holds?: { files: { path: string; icon: IconName; detail?: string }[]; size: string; /** Left out on purpose. */ left: string[]; more?: boolean }
}

/** A folder that was dropped or picked, already read. */
export type Folder = {
  name: string
  files: File[]
  /** Where each file stands inside the folder. */
  paths: string[]
  /** What was left out: node_modules, .git and files with keys in them. */
  left: string[]
  /** There was more than 2,000 files. */
  more: boolean
}
/** What it can take. The rest bounces off and says why. */
export type Takes = { /** As in <input accept>. */ types?: string; /** The largest one file may be. */ bytes?: number }

/** Speech turned into words. useDictation() gives you one, or make your own from any service. */
export type Voice = {
  on: boolean
  start: () => void
  /** Ends it. Turn `on` off only once the last words are in. */
  stop: () => void
  /** Words since start that won't change any more. */
  said: string
  /** Words it may still correct. */
  guess: string
  /** Loudness now, 0 to 1. Asked for while it is on. */
  level: () => number
  /** What went wrong, and what to do about it. */
  problem?: string
}

/** Its icon stands in the bar too, so how free the agent is can be seen without reading. */
export type Mode = { id: string; name: string; note: string; icon?: IconName }
/** Something the agent may use for this message, such as searching the web. */
export type Tool = { id: string; name: string; note?: string; icon: IconName }
/** Something in the way that only your app knows about: a limit reached, no connection. */
export type Trouble = { says: string; does?: string; go?: () => void; /** Send puts messages in line until this is gone. */ hold?: boolean }
/** The one thing it does right now: "Reading" and "auth/session.ts". `go` leads to where it happens. */
export type Doing = { says: string; what?: string; icon: IconName; seconds?: number; go?: () => void }
/** Something to ask next. Without an icon it gets an arrow that goes on from here. */
export type Ask = { says: string; icon?: IconName }
/**
 * Something in the chat that this message is about: a draft, a file, a chart. It stands as a tag above the text, and what is
 * written next is meant for it alone. Plain data, so it is saved with the draft.
 */
export type Topic = {
  id: string
  name: string
  icon?: IconName
  /** The app it belongs to, for its mark instead of an icon. */
  app?: { id: string; name: string }
  /** Only these words of it, and where they stand. */
  words?: string
  part?: { from: number; to: number }
  /** What people often want from it. On the strip while the box is empty; one press sends. */
  asks?: Ask[]
}
export type Command = { id: string; name: string; note: string; icon?: IconName }

/** Everything the person has put together but not sent. One object, so it can be saved and restored. */
export type Draft = {
  text: string
  /** Picked references. Only those whose @name is still in the text count. */
  mentions: Reference[]
  attachments: Attachment[]
  /** Words of an earlier message this one answers. */
  quote?: string
  /** The thing in the chat this is about. */
  about?: Topic
  model: string
  /** How hard it should think, in the maker's own words. */
  effort?: string
  mode: string
  /** Ids of the tools that are on. */
  tools?: string[]
}

/** A message written while the agent was busy. */
export type Queued = Draft & { id: string }
