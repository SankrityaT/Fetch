import type { ComponentType } from "react"

/** What an icon means, never what it looks like. A set may draw each one however it wants. */
export type IconName =
  | "think" | "read" | "search" | "run" | "edit" | "done" | "stopped" | "fold"
  | "add" | "close" | "undo" | "send" | "mic" | "guard" | "branch" | "folder"
  | "file" | "image" | "sheet" | "code" | "web" | "chat" | "grip" | "again" | "free" | "video" | "sound"
  | "copy" | "good" | "bad" | "quote" | "back" | "next" | "trouble"
  | "chart" | "up" | "down" | "filter" | "sort" | "download" | "large" | "small"
  | "panel" | "pin" | "more" | "share" | "archive" | "bell" | "people" | "play" | "pause" | "tune"
  | "tiles" | "list" | "link" | "bin" | "slides" | "compare" | "attach" | "upload"
  | "bold" | "italic" | "heading" | "history" | "note" | "shorter" | "moon" | "print" | "plant" | "water" | "place" | "clock"
  | "phone" | "mail" | "mention" | "agent" | "question" | "see" | "move" | "air" | "call" | "flower" | "equals"
  | "less" | "unseen" | "calendar"

export type IconProps = {
  size: number
  /** Seconds, for sets that draw their own movement. Missing means hold still. */
  t?: number
  /** The icon this one is taking over from, and how many seconds ago that began. */
  from?: IconName
  since?: number
}

export type IconSet = {
  icons: Record<IconName, ComponentType<IconProps>>
  /** True if the set uses `t` itself. Otherwise the component breathes it by fading. */
  moves?: boolean
  /** Where an icon comes apart when it is at work, in % from the top: an arrow from its tray, a lid from its bin. */
  parts?: { tray?: number; lid?: number; /** The clapper of a bell. */ clapper?: number; /** Drawn on a grid of five, so it moves a step at a time. */ grid?: boolean; /** A globe that turns while something is put on the web. Left out, the icon itself rocks. */ globe?: ComponentType<IconProps> }
}
