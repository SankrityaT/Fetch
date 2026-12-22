import type { ComponentType } from "react"

export type Finish = "compact" | "soft" | "outline"
export type Motion = { open: boolean; heat: boolean; unfold: boolean }
export type Mark = ComponentType<{ size: number }>

/** Whether the agent may use it: without asking, after asking, or not at all. */
export type May = "always" | "ask" | "never"

/** One thing a connector can do. MCP calls these tools. */
export type Ability = {
  id: string
  /** In plain words: "Search issues", not "list_issues". */
  name: string
  /** It changes, sends or removes something. Leave out when it only looks. */
  changes?: boolean
  /** Leave out for the safe answer: always when it only looks, ask when it changes something. */
  may?: May
}

export type Connector = {
  id: string
  name: string
  /** What it is good for, in a few words. */
  does?: string
  /**
   * on and off: connected, and used in this chat or not. ready: not connected yet. joining: waiting for the person to
   * finish signing in. failed: that didn't work. expired: it was connected, and has to be signed in to again.
   */
  state: "on" | "off" | "ready" | "joining" | "failed" | "expired"
  /** What went wrong, and that nothing was lost. */
  trouble?: string
  /** Whose account it is, so two accounts are never confused. */
  account?: string
  abilities?: Ability[]
}

/** One use of a connector while the agent works. */
export type Step = { id: string; connector: string; says: string; what?: string; state?: "running" | "failed"; seconds?: number }

/** Something the agent wants to do, and waits for. */
export type Request = {
  connector: string
  /** Begins with what it does: "Create an issue". */
  says: string
  /** Everything that will be sent, as it will be sent. */
  fields?: { name: string; value: string }[]
  state?: "waiting" | "running" | "done" | "refused" | "failed"
  /** What came of it, and where to see it. */
  result?: { says: string; go?: () => void }
}
