"use client"

import { createContext, useCallback, useContext, useEffect, useId, useImperativeHandle, useRef, useState, type CSSProperties, type ReactNode, type Ref, type RefObject } from "react"
import { iconSets, type IconName, type IconSet, type IconSetName } from "@/components/icons"
import { Connectors, type ConnectorsProps } from "@/components/connectors/connectors"
import { findModel, ModelPicker } from "@/components/model-picker/model-picker"
import { amount } from "@/components/model-picker/models"
import taste from "./composer.taste.json"
import { DropFrom, iconOf, isFolder, pickedFolder, readFolder, whyNot, type ComposerHandle, type Paper } from "./drop"
import { ComposerField } from "./field"
import { ComposerLedge, ComposerMemory, ComposerMeter } from "./ledge"
import { Menu, steer, type Item } from "./menu"
import { ComposerQueue } from "./queue"
import { REACH } from "./reach"
import { useTake, type Spoken } from "./take"
import { ComposerAbout, ComposerReply } from "./reply"
import { ComposerTray, Ring } from "./tray"
import type { Ask, Attachment, Command, Doing, Draft, Finish, Folder, Maker, Mode, Model, Motion, Place, Queued, Reference, Takes, Tool, Trouble, Voice } from "./types"

export { ComposerAbout, ComposerField, ComposerLedge, ComposerMemory, ComposerMeter, ComposerQueue, ComposerReply, ComposerTray }
export { useDictation } from "./use-dictation"
export { useDraft } from "./use-draft"
export { describeFolder, DropFrom, iconOf, sizeOf, type ComposerHandle, type DropSource } from "./drop"
const ALL: Motion = { ring: true, heat: true, open: true, settle: true, drop: true }
const CARD: Record<Finish, string> = { compact: "bg-shell shadow-compact", soft: "bg-shell shadow-soft", outline: "bg-page shadow-outline" }

export type ComposerProps = {
  draft: Draft
  onChange: (draft: Draft) => void
  /** The box empties itself. Return a promise, and if it fails the message comes back. `now` means: do not wait for the agent, interrupt it. */
  onSend: (draft: Draft, how: { now: boolean }) => void | Promise<unknown>
  /** Models, grouped by who makes them. */
  makers?: Maker[]
  /** Or a plain list, when there is only one maker. Leave both out and there is nothing to choose. */
  models?: Model[]
  /** Ids of models used lately, newest first. */
  recent?: string[]
  /** Someone picked a maker that isn't connected yet. */
  onConnect?: (maker: Maker) => void
  /** What the agent may use, on or off, under Add. */
  tools?: Tool[]
  /** Other apps it can reach, in the bar and under Add. */
  connectors?: Pick<ConnectorsProps, "connectors" | "onChange" | "onConnect" | "onCancel" | "onDisconnect" | "onAdd" | "logos">
  trouble?: Trouble
  /** What Enter does with a keyboard. Command and Enter always sends. */
  enter?: "send" | "line"
  modes?: Mode[]
  /** What @ can point at. */
  references?: Reference[]
  /** What / can start. */
  commands?: Command[]
  /** What this chat is about, on the strip: a branch and a folder, your next appointment, an order. One to three. */
  places?: Place[]
  /** False leaves the memory number out, for people who never have to think about it. */
  meter?: boolean
  /** What the agent does this second. Shown on the strip while it is busy. */
  doing?: Doing
  /** What someone could ask next, two or three. On the strip while the box is empty; one press sends. */
  asks?: Ask[]
  /** What `used` is made of, if you know more than its total. */
  fills?: { name: string; icon: IconName; tokens: number }[]
  /** Offered where people look at what fills the memory. */
  onMakeRoom?: () => void
  /** Tokens the conversation already takes. */
  used?: number
  /** Files picked, dropped or pasted. Add them to the draft with progress, then update it. */
  onFiles?: (files: File[]) => void
  /** A folder dropped or picked, already read. Add it as one tile with describeFolder(). Leave out, and its files come to onFiles one by one. */
  onFolder?: (folder: Folder) => void
  /** Which files, and how large. What it can't take bounces off and says why. */
  takes?: Takes
  /** Where files can be let go: the whole chat, for example. Leave out for the composer alone. */
  dropOn?: RefObject<HTMLElement | null>
  /** Hands you take(), to put files in from a button of your own. */
  handle?: Ref<ComposerHandle>
  onRetry?: (file: Attachment) => void
  /** True while the agent works. Stop appears beside Send. */
  busy?: boolean
  onStop?: () => void
  /** Messages waiting for the agent. Leave out, and Send always sends at once. */
  queue?: Queued[]
  onQueue?: (queue: Queued[]) => void
  /** Leave out to hide the microphone. */
  voice?: Voice
  placeholder?: string
  finish?: Finish
  icons?: IconSetName | IconSet
  motion?: Partial<Motion>
  /** Leave out for the full composer, or arrange the parts yourself. */
  children?: ReactNode
}

export type Refused = { id: string; name: string; icon: IconName; why: string }
export type Fallen = { n: number; papers: Paper[]; from: { x: number; y: number }; before: Set<string>; /** A folder is still being read. */ reading?: string }
type Would = { tokens?: number; window?: number } | null
type State = Omit<ComposerProps, "onChange" | "onSend" | "icons" | "motion" | "children" | "onQueue"> & Required<Pick<ComposerProps, "references" | "commands" | "modes" | "used" | "finish" | "queue" | "makers" | "tools">> & {
  change: (part: Partial<Draft>) => void; send: () => void; waiting: boolean; ready: boolean; icons: IconSet; motion: Motion
  field: RefObject<HTMLTextAreaElement | null>; pickFiles: () => void; pickFolder: () => void
  /** How many are held over it now. Zero when none. */
  dropping: number
  /** The last ones let go, to be drawn falling in. */
  fallen: Fallen | null; hand: RefObject<((at: { x: number; y: number } | null) => void) | null>
  refused: Refused[]; dismiss: (id?: string) => void
  /** Takes in files from anywhere, and says no to what it can't take. */
  take: (files: File[]) => void
  /** Show on the meter what a choice would do. Null puts it back. */
  preview: (w: Would) => void; would: Would
  /** Room this message and the conversation take, and what the model holds. */
  taken: number; room: number
  /** Words being spoken, not yet typed. `spot` is where the next one lands. */
  spoken: Spoken | null; /** The spoken words are already in the box, and only cooling. */ typed: boolean; spot: number | null; talking: boolean; commit: () => void; follow: (at: number) => void; discard: () => void
  /** The caret, remembered after the box loses focus. */
  place: RefObject<number | null>
  setQueue: (queue: Queued[]) => void
  /** Takes a waiting message back into the box. What was in the box waits in its place. */
  edit: (i: number) => void
  /** Without a number, sends what is in the box. */
  sendNow: (i?: number) => void
  paused: boolean; resume: () => void; stop: () => void
  queues: boolean
  failed: boolean
  /** Steps through what was sent before. Returns false if there is nothing there. */
  recall: (by: 1 | -1) => boolean
  /** Sends these words as they are. */
  ask: (text: string) => void
  /** What fills the memory is open. It needs a strip to open in. */
  connecting: boolean; setConnecting: (open: boolean) => void
  memory: boolean; setMemory: (open: boolean) => void; ledged: boolean; setLedged: (there: boolean) => void
  /** True while a tray is there to hold a long paste. */
  tray: RefObject<boolean>
}
const NOTHING = { text: "", mentions: [], attachments: [], quote: undefined, about: undefined }
let made = 0
/** Works on a plain http address too, where crypto.randomUUID does not. */
export const newId = () => `${Date.now().toString(36)}-${made++}`
const Context = createContext<State | null>(null)
/** The draft and what can be done with it, for parts of your own. */
export const useComposer = () => {
  const c = useContext(Context)
  if (!c) throw new Error("Composer parts must sit inside <Composer>.")
  return c
}

type Piece = { kind: "text" | "mention" | "command"; at: number; text: string; icon?: IconName; ref?: Reference }
const plain = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
/** Cuts the text into words, mentions and a command. A mention that has been edited is only text again. */
export const split = (text: string, mentions: Reference[], commands: Command[] = []): Piece[] => {
  const names = [...mentions].sort((a, b) => b.name.length - a.name.length).map((m) => plain(m.name))
  const find = new RegExp([names.length && `(?<=^|\\s)@(?:${names.join("|")})(?![\\w/-])`, commands.length && `^/(?:${commands.map((x) => plain(x.name)).join("|")})(?=\\s|$)`].filter(Boolean).join("|") || "(?!)", "g")
  const out: Piece[] = []
  let from = 0
  for (const m of text.matchAll(find)) {
    if (m.index > from) out.push({ kind: "text", at: from, text: text.slice(from, m.index) })
    const ref = m[0][0] === "@" ? mentions.find((r) => r.name === m[0].slice(1)) : undefined
    out.push({ kind: ref ? "mention" : "command", at: m.index, text: m[0], icon: ref?.icon, ref })
    from = m.index + m[0].length
  }
  if (from < text.length) out.push({ kind: "text", at: from, text: text.slice(from) })
  return out
}

export function Composer(props: ComposerProps) {
  const { draft, onChange, onSend, onFiles, voice, queue = [], onQueue, busy, finish = "compact", icons = "dots", motion, children } = props
  const f = taste.finishes[finish]
  const field = useRef<HTMLTextAreaElement>(null), picker = useRef<HTMLInputElement>(null)
  const [waiting, setWaiting] = useState(false)
  const [dropping, setDropping] = useState(0), [fallen, setFallen] = useState<Fallen | null>(null), [refused, setRefused] = useState<Refused[]>([]), [told, tell] = useState("")
  const section = useRef<HTMLElement>(null), folderPicker = useRef<HTMLInputElement>(null), hand = useRef<((at: { x: number; y: number } | null) => void) | null>(null), source = useContext(DropFrom)
  const [would, preview] = useState<Would>(null)
  const [memory, setMemory] = useState(false), [ledged, setLedged] = useState(false)
  const [paused, setPaused] = useState(false), [connecting, setConnecting] = useState(false)
  const place = useRef<number | null>(null), tray = useRef(false), opening = useRef<number | null>(null)
  const [failed, setFailed] = useState(false)
  const latest = useRef(draft), past = useRef<Draft[]>([]), back = useRef(0)
  const makers = props.makers ?? [{ id: "", name: "", models: props.models ?? [] }]
  useEffect(() => { latest.current = draft })

  // Two changes in one moment, such as a mention and its text, must both survive.
  const change = useCallback((part: Partial<Draft>) => { latest.current = { ...latest.current, ...part }; onChange(latest.current) }, [onChange])
  const take = useTake(voice, draft.text, field, place, useCallback((text: string) => change({ text }), [change]))
  const talking = !!voice?.on && take.at !== null
  const sum = (list: { tokens?: number }[]) => list.reduce((n, x) => n + (x.tokens ?? 0), 0)
  const room = findModel(makers, draft.model)?.model.window ?? Infinity
  const taken = (props.used ?? 0) + Math.round((draft.text.length + (draft.quote?.length ?? 0)) / 4) + sum(draft.attachments) + sum([...new Set(split(draft.text, draft.mentions).flatMap((p) => p.ref ?? []))])
  const ready = (draft.text.trim() !== "" || draft.attachments.length > 0 || !!take.live) && taken <= room
  const held = draft.attachments.some((a) => a.failed || a.progress !== undefined)

  /** Gives it to the app. If that fails, the words come back: into the box, or first in line if you have started another. */
  const give = (message: Draft, now: boolean) => {
    setFailed(false)
    Promise.resolve(onSend(message, { now })).catch(() => {
      const mine = latest.current
      setFailed(true)
      if (!mine.text.trim() && !mine.attachments.length) change({ ...NOTHING, ...message })
      else if (onQueue) { setPaused(true); onQueue([{ ...message, id: newId() }, ...line.current]) }
      else change({ about: message.about ?? mine.about, quote: message.quote ?? mine.quote, text: `${message.text}\n\n${mine.text}`, mentions: [...message.mentions, ...mine.mentions], attachments: [...message.attachments, ...mine.attachments] })
    })
  }
  const recall = (by: 1 | -1) => {
    const n = back.current + by, was = past.current.at(-n)
    if (n < 0 || (n > 0 && !was)) return false
    back.current = n
    change(n ? { text: was!.text, mentions: was!.mentions, quote: was!.quote } : { ...NOTHING, about: latest.current.about })
    requestAnimationFrame(() => { const el = field.current; el?.setSelectionRange(el.value.length, el.value.length) })
    return true
  }
  // Pointing at something means you are about to say something about it. Only after a press of your own: nothing else may take the focus.
  const about = useRef(draft.about?.id), pressed = useRef(-Infinity)
  useEffect(() => { const on = (e: Event) => { if (e.isTrusted) pressed.current = performance.now() }; addEventListener("click", on, true); return () => removeEventListener("click", on, true) }, [])
  useEffect(() => { if (draft.about && draft.about.id !== about.current && performance.now() - pressed.current < 400) field.current?.focus({ preventScroll: true }); about.current = draft.about?.id }, [draft.about])
  const line = useRef(queue)
  useEffect(() => { line.current = queue })

  /** Spoken words count as written the moment they are needed. */
  const finishTalking = () => { take.commit(); take.drop(); if (voice?.on) voice.stop() }
  const go = (now = false) => {
    setWaiting(false)
    setRefused([])
    finishTalking()
    const d = latest.current, kept = new Set(split(d.text, d.mentions).map((p) => p.ref?.id))
    const message = { ...d, mentions: d.mentions.filter((m) => kept.has(m.id)) }
    place.current = null
    past.current = [...past.current.slice(-49), message]
    back.current = 0
    if ((busy || props.trouble?.hold) && !now && onQueue) {
      const next = [...queue]
      next.splice(opening.current ?? queue.length, 0, { ...message, id: newId() })
      // Writing another one is starting again.
      setPaused(false)
      onQueue(next)
      change(NOTHING)
    } else { setPaused(false); change(NOTHING); give(message, !!busy && now) }
    opening.current = null
  }
  const send = () => { if (!ready) return; if (waiting) setWaiting(false); else if (held) { finishTalking(); setWaiting(true) } else go() }

  const release = (i: number, now: boolean) => {
    const { id: _, ...message } = queue[i]
    if (opening.current !== null && i < opening.current) opening.current--
    setPaused(false)
    onQueue?.(queue.filter((_, k) => k !== i))
    give(message, now)
  }
  const edit = (i: number) => {
    finishTalking()
    const { id: _, ...message } = queue[i], mine = latest.current, next = queue.filter((_, k) => k !== i)
    if (mine.text.trim() || mine.attachments.length) next.splice(i, 0, { ...mine, id: newId() })
    opening.current = i
    onQueue?.(next)
    change({ ...NOTHING, ...message })
    requestAnimationFrame(() => { const el = field.current; el?.focus(); el?.setSelectionRange(el.value.length, el.value.length) })
  }
  // The next one leaves when the agent finishes. Not after Stop: stopping and starting again is not stopping.
  const worked = useRef(false)
  useEffect(() => {
    const stuck = !!busy || !!props.trouble?.hold
    if (worked.current && !stuck && !paused && queue.length) release(0, false)
    worked.current = stuck
  })
  useEffect(() => { if (waiting && !ready) setWaiting(false); else if (waiting && !held) go() })

  /** Takes them in. With `from` they are seen falling in from there. */
  const accept = (things: (File | Folder)[], from?: { x: number; y: number }, reading?: string, /** The rest of the same drop. What was said about the first part stays. */ more?: boolean) => {
    const no: Refused[] = [], files: File[] = [], folders: Folder[] = [], papers: Paper[] = []
    for (const t of things) {
      if (isFolder(t)) {
        const out = t.files.flatMap((f, i) => (whyNot(f, props.takes) ? [i] : [])), keep = <T,>(list: T[]) => list.filter((_, i) => !out.includes(i))
        const folder = { ...t, files: keep(t.files), paths: keep(t.paths), left: [...t.left, ...out.map((i) => t.paths[i])] }
        if (!folder.files.length) no.push({ id: newId(), name: t.name, icon: "folder", why: t.files.length || t.left.length ? "Nothing it can use" : "Nothing in it" })
        else if (props.onFolder) folders.push(folder)
        else files.push(...folder.files)
        papers.push({ icon: "folder", folder: true, refused: !folder.files.length })
      } else {
        const why = whyNot(t, props.takes)
        if (why) no.push({ id: newId(), name: t.name, icon: iconOf(t), why }); else files.push(t)
        papers.push({ icon: iconOf(t), refused: !!why, preview: !why && t.type.startsWith("image/") ? URL.createObjectURL(t) : undefined })
      }
    }
    if (from) { setFallen({ n: made++, papers, from, reading, before: new Set(latest.current.attachments.map((a) => a.id)) }); setTimeout(() => papers.forEach((p) => p.preview && URL.revokeObjectURL(p.preview)), 5000) }
    setRefused((was) => (more ? [...was, ...no] : no))
    const n = files.length + folders.length
    const said = [n && `${n === 1 ? (files[0] ?? folders[0]).name : `${n} things`} added.`, ...no.map((r) => `${r.name} was not added. ${r.why}.`)].filter(Boolean).join(" ")
    tell((was) => (more ? `${was} ${said}`.trim() : said))
    if (files.length) onFiles?.(files)
    folders.forEach((f) => props.onFolder!(f))
  }
  const land = (t: DataTransfer, from: { x: number; y: number }) => {
    // The browser forgets what was dropped as soon as this moment is over, so everything is asked for now.
    const entries = [...t.items].filter((i) => i.kind === "file").map((i) => i.webkitGetAsEntry?.()), given = [...t.files]
    const dirs = entries.filter((e) => e?.isDirectory) as FileSystemDirectoryEntry[], files = dirs.length ? given.filter((_, i) => !entries[i]?.isDirectory) : given
    if (!dirs.length) return accept(files, from)
    // The folder falls at once. Its tile follows when it has been read.
    accept(files, from, dirs[0].name)
    setFallen((f) => f && { ...f, papers: [...dirs.map(() => ({ icon: "folder" as const, folder: true })), ...f.papers] })
    void Promise.all(dirs.map(readFolder)).then((all) => { newest.current(all, undefined, undefined, true); setFallen((f) => f && { ...f, reading: undefined }) })
  }
  const newest = useRef(accept)
  useEffect(() => { newest.current = accept })
  useImperativeHandle(props.handle, () => ({ take: (things, from) => { const b = section.current!.getBoundingClientRect(); accept(things, from ?? { x: b.left + b.width / 2, y: b.top }) } }))

  const now = { land, accept, source, onFiles }, drag = useRef(now)
  useEffect(() => { drag.current = now })
  const dropOn = props.dropOn
  useEffect(() => {
    const el = dropOn?.current ?? section.current!
    let at: EventTarget | null = null
    const mine = (e: DragEvent) => { const { source, onFiles } = drag.current, types = e.dataTransfer?.types ?? []; return source && types.includes(source.type) ? "source" : onFiles && types.includes("Files") ? "files" : null }
    let quiet = 0
    const leave = () => { clearTimeout(quiet); at = null; setDropping(0); hand.current?.(null) }
    // A drag that is over calls again and again, also when the hand is still. Silence means it was lost on the way out.
    const here = () => { clearTimeout(quiet); quiet = window.setTimeout(leave, 1200) }
    const enter = (e: DragEvent) => { const how = mine(e); if (!how) return; e.preventDefault(); here(); at = e.target; setDropping((how === "source" ? drag.current.source!.count() : [...e.dataTransfer!.items].filter((i) => i.kind === "file").length) || 1) }
    const over = (e: DragEvent) => { if (!mine(e)) return; e.preventDefault(); here(); e.dataTransfer!.dropEffect = "copy"; hand.current?.({ x: e.clientX, y: e.clientY }) }
    // Going from one thing to another inside it enters the new one first. Safari never says where to.
    const out = (e: DragEvent) => { if (e.target === at) leave() }
    const drop = (e: DragEvent) => {
      const how = mine(e), { land, accept, source } = drag.current, from = { x: e.clientX, y: e.clientY }
      if (!how) return
      e.preventDefault()
      leave()
      if (how === "files") land(e.dataTransfer!, from)
      else if (source!.things) accept(source!.things(), from)
      else { setFallen({ n: made++, papers: source!.papers?.() ?? [], from, before: new Set(latest.current.attachments.map((a) => a.id)) }); source!.drop?.() }
      field.current?.focus({ preventScroll: true })
    }
    // Missing the chat by a little would make the browser open the file, and the page with your message would be gone.
    const miss = (e: DragEvent) => { if (!e.defaultPrevented && drag.current.onFiles && e.dataTransfer?.types.includes("Files") && !(e.target as Element).closest?.("input[type=file]")) { e.preventDefault(); e.dataTransfer.dropEffect = "none" } }
    el.addEventListener("dragenter", enter); el.addEventListener("dragover", over); el.addEventListener("dragleave", out); el.addEventListener("drop", drop)
    addEventListener("dragover", miss); addEventListener("drop", miss); addEventListener("dragend", leave)
    return () => {
      clearTimeout(quiet)
      el.removeEventListener("dragenter", enter); el.removeEventListener("dragover", over); el.removeEventListener("dragleave", out); el.removeEventListener("drop", drop)
      removeEventListener("dragover", miss); removeEventListener("drop", miss); removeEventListener("dragend", leave)
    }
  }, [dropOn])
  return (
    <Context value={{
      ...props, references: props.references ?? [], commands: props.commands ?? [], modes: props.modes ?? [], tools: props.tools ?? [], makers, used: props.used ?? 0, finish, queue,
      icons: typeof icons === "string" ? iconSets[icons] : icons, motion: { ...ALL, ...motion },
      change, send, waiting, ready, field, pickFiles: () => picker.current?.click(), pickFolder: () => folderPicker.current?.click(), dropping, fallen, hand, refused, dismiss: (id) => setRefused((all) => all.filter((r) => id && r.id !== id)), take: (files) => accept(files), preview, would, taken, room, tray, place,
      spoken: take.spoken, typed: !take.live, spot: take.at, talking, commit: take.commit, follow: take.follow, discard: () => { take.drop(); voice?.stop() },
      ask: (text) => { change({ text }); go() }, memory, setMemory, connecting, setConnecting, ledged, setLedged,
      failed, recall, queues: !!onQueue, setQueue: (q) => onQueue?.(q), edit, paused: paused && !busy && queue.length > 0, resume: () => release(0, false), stop: () => { setPaused(true); props.onStop?.() },
      sendNow: (i) => { if (i !== undefined) release(i, !!busy); else if (ready && !held) go(true); else send() },
    }}>
      <section ref={section} aria-label="Write a message" data-composer data-finish={finish}
        onKeyDown={(e) => { if (e.key === "Escape" && talking && !e.defaultPrevented) { e.preventDefault(); take.drop(); voice?.stop() } }}
        style={{ "--R": `${f.radius}px`, "--G": `${f.gap}px`, "--C": `${f.control}px`, "--T": `${f.tile}px`, "--Rp": `${f.phone.radius}px`, "--Gp": `${f.phone.gap}px`, "--Cp": `${f.phone.control}px`, "--Tp": `${f.phone.tile}px` } as CSSProperties}
        className="@container/composer relative w-full max-w-[680px] min-w-[288px] text-start text-ink">
        {/* The text starts where the add icon starts, whatever the finish or the size of the button round it. */}
        <div className="[--r:var(--R)] [--gap:var(--G)] [--ctl:var(--C)] [--tile:var(--T)] @max-md/composer:[--r:var(--Rp)] @max-md/composer:[--gap:var(--Gp)] @max-md/composer:[--ctl:var(--Cp)] @max-md/composer:[--tile:var(--Tp)] [--edge:calc(var(--gap)+(var(--ctl)-16px)/2)]">
        {children ?? <>
          <ComposerLedge>{props.meter !== false && <ComposerMeter />}</ComposerLedge>
          <ComposerCard>
            <ComposerAbout />
            <ComposerReply />
            <ComposerTray />
            <ComposerField />
            <ComposerBar><ComposerAdd /><ComposerConnectors /><ComposerTools /><ComposerMode /><ComposerSpace /><ComposerModel /><ComposerStop /><ComposerMic /><ComposerSend /></ComposerBar>
          </ComposerCard>
        </>}
        </div>
        {onFiles && <>
          <input ref={picker} type="file" multiple hidden tabIndex={-1} accept={props.takes?.types} onChange={(e) => { accept([...e.target.files!]); e.target.value = ""; field.current?.focus() }} />
          <input ref={folderPicker} type="file" webkitdirectory="" hidden tabIndex={-1} aria-label="Folder" onChange={(e) => { const all = [...e.target.files!]; if (all.length) accept([pickedFolder(all)]); e.target.value = ""; field.current?.focus() }} />
          <p role="status" className="sr-only">{told}</p>
        </>}
      </section>
    </Context>
  )
}

export function ComposerCard({ children }: { children: ReactNode }) {
  const { finish, field } = useComposer()
  return (
    <div data-part="shell" className={`relative rounded-(--r) ${CARD[finish]}`}
      // Any empty spot leads to the text.
      onPointerDown={(e) => { if (!(e.target as Element).closest("button, textarea, [role=option], li, [data-models], [data-connectors]")) { e.preventDefault(); field.current?.focus() } }}>
      {children}
    </div>
  )
}

export function ComposerBar({ children }: { children: ReactNode }) {
  const { talking } = useComposer()
  return <div data-bar data-listening={talking || undefined} className="group/bar flex items-center gap-1 p-(--gap) pt-0">{children}</div>
}

/** Pushes what follows to the right. While listening, it holds the sound of your voice. */
export function ComposerSpace() {
  const { talking, voice } = useComposer()
  const level = voice?.level
  const box = useRef<HTMLSpanElement>(null)
  const [seen, setSeen] = useState(false)
  const [bars, setBars] = useState<number[]>([])
  const [secs, setSecs] = useState(0)
  // Out of sight nothing is drawn, but the time goes on: it is still recording.
  const began = useRef(0)
  useEffect(() => {
    if (!talking) return
    began.current = performance.now()
    setSecs(0)
    const el = box.current
    if (!el) return
    let near = false
    const tell = () => setSeen(near && !document.hidden)
    const io = new IntersectionObserver((all) => { near = all.at(-1)!.isIntersecting; tell() })
    io.observe(el)
    document.addEventListener("visibilitychange", tell)
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", tell) }
  }, [talking])
  useEffect(() => {
    if (!talking) return setBars([])
    if (!seen) return
    const id = setInterval(() => { setBars((b) => [...b.slice(-95), level?.() ?? 0]); setSecs(Math.floor((performance.now() - began.current) / 1000)) }, 70)
    return () => clearInterval(id)
  }, [talking, seen, level])
  return <>
    <span ref={box} className="flex h-6 min-w-0 flex-1 items-center justify-end gap-0.5 overflow-hidden px-2" aria-hidden>
      {bars.map((v, i) => {
        const age = bars.length - 1 - i
        return <span key={i} className="w-0.5 shrink-0 rounded-full" style={{ height: 3 + v * 19, background: `color-mix(in oklab, var(--color-hot) ${Math.max(0, 100 - age * 9)}%, var(--color-bar))` }} />
      })}
    </span>
    {talking && <span className="shrink-0 text-[13px] text-soft tabular-nums">{Math.floor(secs / 60)}:{`${secs % 60}`.padStart(2, "0")}</span>}
  </>
}

const ROUND = `${REACH} grid size-(--ctl) shrink-0 place-items-center rounded-[calc(var(--r)-var(--gap))] transition-[scale,background-color,color] duration-150 active:scale-94`
const QUIET = `${REACH} flex h-(--ctl) min-w-0 items-center gap-1.5 rounded-[calc(var(--r)-var(--gap))] px-2.5 text-[13.5px] font-medium text-soft hover:bg-wash hover:text-ink aria-expanded:bg-wash aria-expanded:text-ink group-data-listening/bar:hidden @max-md/composer:px-2 @max-md/composer:text-[13px]`

/** A button and the menu that grows out of it. */
export function Opener({ label, items, checked, onPick, onLook, align, className, slot, children }: {
  label: string; items: Item[]; checked?: string; onPick: (id: string) => void; onLook?: (id: string | null) => void
  align?: "start" | "end"; className: string; slot?: string; children: (open: boolean) => ReactNode
}) {
  const { icons, motion } = useComposer()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const button = useRef<HTMLButtonElement>(null), id = useId()
  const to = (i: number) => { setActive(i); onLook?.(items[i].id) }
  const shut = () => { setOpen(false); onLook?.(null) }
  const pick = (i: number) => { shut(); onPick(items[i].id) }
  return <>
    <button ref={button} type="button" data-slot={slot} aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} aria-activedescendant={open ? `${id}-${active}` : undefined}
      onClick={(e) => { e.currentTarget.focus(); if (open) shut(); else { setActive(Math.max(0, items.findIndex((i) => i.id === checked))); setOpen(true) } }}
      onKeyDown={(e) => { if (open) { if (!steer(e, items.length, active, { to, pick: () => pick(active), shut }) && e.key === " ") { e.preventDefault(); pick(active) } } else if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); e.currentTarget.click() } }}
      onBlur={shut} className={className}>{children(open)}</button>
    {open && <Menu id={id} label={label} items={items} active={active} checked={checked} onActive={to} onPick={pick} icons={icons} grow={motion.open} align={align} anchor={() => button.current?.getBoundingClientRect()} />}
  </>
}

const flip = (on: string[] = [], id: string) => (on.includes(id) ? on.filter((t) => t !== id) : [...on, id])

export function ComposerAdd() {
  const { icons, onFiles, onFolder, pickFiles, pickFolder, references, commands, tools, field, draft, change, connectors, setConnecting } = useComposer()
  const on = connectors?.connectors.filter((c) => c.state === "on").map((c) => c.name) ?? []
  const Add = icons.icons.add
  const items: Item[] = [
    ...(onFiles ? [{ id: "files", name: "Files", note: "Or drop them anywhere here", icon: "file" as const }] : []),
    // Only read while the menu is open. Phones have no folders to pick.
    ...(onFiles && onFolder && typeof document !== "undefined" && matchMedia("(any-pointer: fine)").matches ? [{ id: "folder", name: "Folder", note: "Everything in it, as one", icon: "folder" as const }] : []),
    ...(references.length ? [{ id: "@", name: "Point at something", note: "A project, a film, a recording", icon: "mention" as const, end: "@" }] : []),
    ...(commands.length ? [{ id: "/", name: "Run a command", note: "At the start of a message", icon: "run" as const, end: "/" }] : []),
    ...(connectors ? [{ id: "connectors", name: "Connectors", note: on.length ? `${on.slice(0, 2).join(", ")}${on.length > 2 ? ` and ${on.length - 2} more` : ""}` : "Let it use your other apps", icon: "branch" as const }] : []),
    ...tools.map((t) => ({ ...t, on: !!draft.tools?.includes(t.id), group: "Let it use" })),
  ]
  const put = (sign: string) => {
    const el = field.current!
    const at = sign === "/" ? 0 : el.selectionStart
    el.focus()
    el.setSelectionRange(at, at)
    const text = sign === "@" && at > 0 && !/\s/.test(draft.text[at - 1]) ? " @" : sign
    if (!document.execCommand("insertText", false, text)) change({ text: draft.text.slice(0, at) + text + draft.text.slice(at) })
  }
  return (
    <Opener label="Add" slot="corner" items={items} onPick={(id) => (id === "files" ? pickFiles() : id === "folder" ? pickFolder() : id === "connectors" ? setConnecting(true) : tools.some((t) => t.id === id) ? change({ tools: flip(draft.tools, id) }) : put(id))} className={`${ROUND} bg-wash text-ink hover:bg-edge`}>
      {(open) => <span data-slot="start"><span className={`block transition-transform duration-200 ease-out ${open ? "rotate-45" : ""}`}><Add size={16} /></span></span>}
    </Opener>
  )
}

/** The marks of the apps it can reach now. Opens the list. */
export function ComposerConnectors() {
  const { connectors, connecting, setConnecting, icons, finish, motion, busy } = useComposer()
  if (!connectors) return null
  return <Connectors {...connectors} open={connecting} onOpen={setConnecting} finish={finish} icons={icons} motion={{ open: motion.open, heat: motion.heat, unfold: motion.settle }} className={`${QUIET} shrink-0 gap-2! ${busy && !connecting ? "@max-md/composer:hidden" : ""}`} />
}

/** What is on shows here, because it changes the answer. One you turn off stays, dimmed, so the same press brings it back. */
export function ComposerTools() {
  const { tools, draft, change, icons, busy, motion } = useComposer()
  const [met, setMet] = useState<string[]>([])
  const fresh = (draft.tools ?? []).filter((id) => !met.includes(id))
  if (fresh.length) setMet([...met, ...fresh])
  return tools.filter((t) => met.includes(t.id)).map((t) => {
    const Icon = icons.icons[t.icon], on = !!draft.tools?.includes(t.id)
    return <button key={t.id} type="button" title={`${t.name} is ${on ? "on" : "off"}`} aria-label={t.name} aria-pressed={on} onClick={() => change({ tools: flip(draft.tools, t.id) })}
      className={`${ROUND} text-dim hover:text-soft aria-pressed:bg-wash aria-pressed:text-ink aria-pressed:hover:bg-edge group-data-listening/bar:hidden ${busy ? "@max-md/composer:hidden" : ""} ${motion.open ? "animate-grow" : ""}`}><Icon size={16} /></button>
  })
}

export function ComposerMode() {
  const { modes, draft, change, icons, busy } = useComposer()
  const mode = modes.find((m) => m.id === draft.mode)
  if (!mode) return null
  const Icon = icons.icons[mode.icon ?? "guard"]
  return (
    <Opener label={mode.name} items={modes} checked={mode.id} onPick={(id) => change({ mode: id })} className={`${QUIET} shrink-0 ${busy ? "@max-[300px]/composer:hidden" : ""}`}>
      {() => <><Icon size={16} /><span className="hidden truncate @md/composer:inline">{mode.name}</span></>}
    </Opener>
  )
}

export function ComposerModel() {
  const { makers, draft, change, preview, icons, motion, finish, taken, recent, onConnect, connectors } = useComposer()
  if (!makers.some((m) => m.models.length)) return null
  return <ModelPicker makers={makers} value={{ model: draft.model, effort: draft.effort }} onChange={(c) => change({ effort: undefined, ...c })} tokens={taken} recent={recent} onConnect={onConnect}
    onLook={(m) => preview(m && { window: m.window })} align="end" finish={finish} icons={icons} motion={{ open: motion.open, glide: motion.open }}
    // On the smallest phones, beside the marks of your apps, the maker's mark stands for the name. Half a name says less.
    className={`${QUIET} ${connectors ? "@max-[300px]/composer:[&>.truncate]:hidden" : ""}`} />
}

/** Appears beside Send, never in its place. */
export function ComposerStop() {
  const { busy, onStop, stop, icons } = useComposer()
  const Icon = icons.icons.stopped
  return busy && onStop ? <button type="button" data-slot="stop" aria-label="Stop" onClick={stop} className={`${ROUND} bg-wash text-ink hover:bg-edge`}><Icon size={14} /></button> : null
}

/** Press to speak, press again to keep the words. Discard appears beside it, never in its place. */
export function ComposerMic() {
  const { voice, talking, discard, icons, ready, field } = useComposer()
  const Mic = icons.icons.mic
  if (!voice) return null
  // With a keyboard, the box keeps focus: Enter sends, Escape discards, typing goes on where you are.
  const press = () => { if (talking) return voice.stop(); voice.start(); if (!matchMedia("(pointer: coarse)").matches) field.current?.focus() }
  return <>
    {talking && <button type="button" onClick={discard} className={`${REACH} h-(--ctl) shrink-0 rounded-[calc(var(--r)-var(--gap))] px-2.5 text-[13px] font-medium text-soft hover:bg-wash hover:text-ink`}>Discard</button>}
    <button type="button" aria-label={talking ? "Stop and keep the words" : "Speak"} aria-pressed={talking} onClick={press}
      className={`${ROUND} ${ready && !talking ? "@max-[300px]/composer:hidden" : ""} text-soft hover:bg-wash hover:text-ink aria-pressed:bg-hot/12 aria-pressed:text-hot`}><Mic size={16} /></button>
  </>
}

export function ComposerSend() {
  const { ready, waiting, send, icons, draft, motion, busy, queues, trouble } = useComposer()
  const Send = icons.icons.send, Close = icons.icons.close
  const going = draft.attachments.filter((a) => a.progress !== undefined && !a.failed)
  return (
    <button type="button" data-part="send" data-slot="send" onClick={send} aria-disabled={!ready} aria-label={waiting ? "Don’t send" : (busy || trouble?.hold) && queues ? "Send after this" : "Send"}
      className={`${ROUND} ${waiting ? "bg-wash text-ink" : ready ? "bg-ink text-page" : "cursor-default bg-wash text-dim active:scale-100"}`}>
      {waiting ? <Close size={13} /> : <Send size={16} />}
      {waiting && going.length > 0 && <Ring value={Math.min(...going.map((a) => a.progress!))} radius="calc(var(--r) - var(--gap))" smooth={motion.ring} />}
    </button>
  )
}
