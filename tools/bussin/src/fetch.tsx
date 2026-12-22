// Fetch's way in to Bussin UI. Fetch's pages are plain scripts, so each component is put
// into an element of theirs and told about changes with set(). Nothing here knows about
// films or recordings: ui/ask.js brings the words, the models and what @ can point at.
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import { Composer, ComposerAbout, ComposerAdd, ComposerBar, ComposerCard, ComposerField, ComposerLedge, ComposerMic, ComposerMode, ComposerModel, ComposerReply, ComposerSend, ComposerSpace, ComposerStop, ComposerTray, newId, Opener, split, useComposer, type ComposerProps } from "@/components/composer/composer"
import { iconOf, sizeOf } from "@/components/composer/drop"
import type { Attachment, Draft, Folder, Queued, Voice } from "@/components/composer/types"
import type { IconName } from "@/components/icons"
import { ContextMenu } from "@/components/menus/menus"
import type { Items } from "@/components/menus/types"
import { SearchPalette } from "@/components/search/search"
import type { SearchProps, Thing } from "@/components/search/types"
import { Toasts, toast } from "@/components/toasts/toasts"

/** What the film will be made from, and how recent it is. It stands under the words, before anything is directed. */
export type Source = {
  icon: IconName; name: string; says: string
  /** Something newer was found, or it can't be reached. Said in full, never only by colour. */
  warn?: string
  /** What puts the warning right, one press each. */
  acts?: { id: string; name: string }[]
  options?: { id: string; name: string; note?: string; icon?: IconName; group?: string }[]
  value?: string; busy?: boolean
}
type Own = {
  source?: Source | null; onSource?: (id: string) => void; onSourceOff?: () => void
  /** Turns the sound of a voice into words, on this Mac. */
  hear?: (sound: Uint8Array) => Promise<{ text?: string; error?: string }>
  /** Files the page knows the place of: Electron's webUtils. */
  where?: (file: File) => Promise<string> | string
  pointAtFolder?: (path: string, name: string) => void
  start?: Partial<Draft>; onDraft?: (draft: Draft) => void
  /** Messages already in line when it opens, and every change to them, so leaving the page loses none. */
  line?: Queued[]; onLine?: (queue: Queued[]) => void
}
type Props = Omit<ComposerProps, "draft" | "onChange" | "voice" | "onFiles" | "onFolder" | "queue" | "onQueue"> & Own
export type Box = { draft: () => Draft; change: (part: Partial<Draft>) => void; type: (text: string) => void; take: (files: File[]) => void; focus: () => void }

const EMPTY: Draft = { text: "", mentions: [], attachments: [], model: "", mode: "" }

/** Speaking, with the words made on this Mac. They come all at once when it stops, so until then the bars are what moves. */
function useHere(hear: Own["hear"]): Voice | undefined {
  const [state, set] = useState<{ on: boolean; said: string; guess: string; problem?: string }>({ on: false, said: "", guess: "" })
  const rec = useRef<MediaRecorder | null>(null), look = useRef<{ node: AnalyserNode; data: Uint8Array<ArrayBuffer>; ctx: AudioContext } | null>(null)
  const start = useCallback(async () => {
    if (rec.current) return
    let stream: MediaStream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch { return set((s) => ({ ...s, problem: "Fetch can’t hear the microphone. Allow it in System Settings, Privacy and Security." })) }
    const bits: Blob[] = [], r = new MediaRecorder(stream, { mimeType: "audio/webm" }), ctx = new AudioContext(), node = ctx.createAnalyser()
    node.fftSize = 512; ctx.createMediaStreamSource(stream).connect(node)
    look.current = { node, ctx, data: new Uint8Array(node.fftSize) }
    r.ondataavailable = (e) => e.data.size && bits.push(e.data)
    r.onstop = async () => {
      // Let go of the microphone first, so its light isn't on while the words are being made.
      stream.getTracks().forEach((t) => t.stop()); void ctx.close(); look.current = null; rec.current = null
      const sound = new Blob(bits, { type: "audio/webm" })
      if (sound.size < 2000) return set({ on: false, said: "", guess: "" })
      set((s) => ({ ...s, guess: "…" }))
      const got = await hear!(new Uint8Array(await sound.arrayBuffer())).catch(() => ({ error: "That could not be turned into words.", text: "" }))
      set({ on: false, said: got.text ?? "", guess: "", problem: got.text ? undefined : got.error ?? "Nothing was said." })
    }
    rec.current = r; set({ on: true, said: "", guess: "" }); r.start()
  }, [hear])
  const stop = useCallback(() => { if (rec.current?.state === "recording") rec.current.stop() }, [])
  // Two minutes: a microphone left open is nobody's wish.
  useEffect(() => { if (!state.on) return; const id = setTimeout(stop, 120000); return () => clearTimeout(id) }, [state.on, stop])
  useEffect(() => { if (state.on || !state.problem) return; const id = setTimeout(() => set((s) => ({ ...s, problem: undefined })), 8000); return () => clearTimeout(id) }, [state.on, state.problem])
  const level = useCallback(() => { const l = look.current; if (!l) return 0; l.node.getByteTimeDomainData(l.data); return Math.min(1, Math.sqrt(l.data.reduce((n, v) => n + (v - 128) ** 2, 0) / l.data.length) / 26) }, [])
  return useMemo(() => (hear ? { ...state, start, stop, level } : undefined), [hear, state, start, stop, level])
}

function SourceRow({ source: s, onSource, onOff }: { source: Source; onSource?: (id: string) => void; onOff?: () => void }) {
  const { icons } = useComposer(), I = icons.icons, Icon = I[s.icon], Fold = I.fold, Close = I.close, Warn = I.trouble
  return (
    <div data-slot="source" className="mx-(--gap) mb-1.5 rounded-[calc(var(--r)-var(--gap))] bg-wash text-[13px] leading-5">
      <div className="flex min-h-9 items-center gap-2 pr-1 pl-[calc(var(--edge)-var(--gap))]">
        <span className={`shrink-0 text-soft ${s.busy ? "animate-pulse text-hot" : ""}`}><Icon size={15} /></span>
        <span className="shrink-0 font-medium text-ink">{s.name}</span>
        <span role="status" className="min-w-0 flex-1 truncate text-soft" title={s.says}>{s.says}</span>
        {!!s.options?.length && <Opener label="Which one to film" align="end" items={s.options} checked={s.value ?? ""} onPick={(id) => onSource?.(id)} className="relative flex h-7 shrink-0 items-center gap-1.5 rounded-[8px] px-2 font-medium text-ink hover:bg-wash aria-expanded:bg-wash">
          {(open) => <>Change<span className={`text-dim transition-transform duration-200 ${open ? "rotate-180" : ""}`}><Fold size={9} /></span></>}
        </Opener>}
        {onOff && <button type="button" aria-label={`Leave ${s.name} out`} title="Leave it out" onClick={onOff} className="grid size-7 shrink-0 place-items-center rounded-[8px] text-dim hover:bg-wash hover:text-ink"><Close size={11} /></button>}
      </div>
      {s.warn && <p role="status" className="flex items-start gap-2 pr-3 pb-2 pl-[calc(var(--edge)-var(--gap))] text-hot-ink"><span className="mt-[3px] shrink-0"><Warn size={14} /></span><span className="min-w-0 flex-1">{s.warn}</span></p>}
      {!s.busy && !!s.warn && !!s.acts?.length && <div className="flex flex-wrap gap-1.5 pb-2.5 pl-[calc(var(--edge)-var(--gap)+22px)]">{s.acts.map((a) => <button key={a.id} type="button" onClick={() => onSource?.(a.id)} className="h-7 rounded-[8px] bg-wash px-2.5 leading-5 font-medium text-ink transition-colors duration-150 hover:bg-bar active:text-soft">{a.name}</button>)}</div>}
    </div>
  )
}

function Ask({ box, source, onSource, onSourceOff, hear, where, pointAtFolder, start, onDraft, onSend, line, onLine, ...rest }: Props & { box: Ref<Box> }) {
  const [draft, setDraft] = useState<Draft>(() => ({ ...EMPTY, ...start })), [queue, setQueue] = useState<Queued[]>(() => line ?? [])
  const now = useRef(draft), root = useRef<HTMLDivElement>(null), taker = useRef<{ take: (f: File[]) => void }>(null)
  const put = useCallback((d: Draft) => { now.current = d; setDraft(d); onDraft?.(d) }, [onDraft])
  const voice = useHere(hear)
  const field = () => root.current?.querySelector("textarea")
  useImperativeHandle(box, () => ({
    draft: () => now.current, change: (part) => put({ ...now.current, ...part }), focus: () => field()?.focus(), take: (files) => taker.current?.take(files),
    // Words put there by a press elsewhere, with the caret after them.
    type: (text) => { put({ ...now.current, text }); requestAnimationFrame(() => { const el = field(); el?.focus(); el?.setSelectionRange(text.length, text.length) }) },
  }), [put])
  const onFiles = async (files: File[]) => {
    for (const f of files) {
      const id = newId(), icon = iconOf(f), seen = icon === "image" || icon === "video"
      const tile: Attachment = { id, name: f.name, icon, detail: sizeOf(f.size), progress: 0 }
      put({ ...now.current, attachments: [...now.current.attachments, tile] })
      const set = (part: Partial<Attachment>) => put({ ...now.current, attachments: now.current.attachments.map((a) => (a.id === id ? { ...a, ...part } : a)) })
      try { const path = await where!(f); set({ progress: undefined, path, preview: seen && icon === "image" ? URL.createObjectURL(f) : undefined }) } catch { set({ progress: undefined, failed: true }) }
    }
  }
  const onFolder = async (f: Folder) => {
    const first = await where!(f.files[0]), path = first.slice(0, first.length - f.paths[0].length - 1)
    pointAtFolder?.(path, f.name)
  }
  return (
    <div ref={root} className="contents">
      <Composer {...rest} handle={taker as never} draft={draft} onChange={put} voice={voice} queue={queue} onQueue={rest.onStop ? (q) => { setQueue(q); onLine?.(q) } : undefined}
        onSend={onSend} onFiles={where ? onFiles : undefined} onFolder={where && pointAtFolder ? onFolder : undefined} meter={false}>
        <ComposerLedge />
        <ComposerCard>
          <ComposerAbout /><ComposerReply /><ComposerTray /><ComposerField />
          {source && <SourceRow source={source} onSource={onSource} onOff={onSourceOff} />}
          <ComposerBar><ComposerAdd /><ComposerMode /><ComposerSpace /><ComposerModel /><ComposerStop /><ComposerMic /><ComposerSend /></ComposerBar>
        </ComposerCard>
      </Composer>
    </div>
  )
}

function composer(host: HTMLElement, first: Props) {
  host.classList.add("bsn")
  const root = createRoot(host), box: { current: Box | null } = { current: null }
  let props = first
  const draw = () => root.render(<Ask {...props} box={box} />)
  flushSync(draw)
  return { set: (part: Partial<Props>) => { props = { ...props, ...part }; draw() }, get box() { return box.current! }, off: () => root.unmount() }
}

/** What lies over every page: the search, a menu where the pointer is, and what just happened. One of each, in one place. */
type Found = Omit<SearchProps, "picture"> & { pictureOf?: (t: Thing) => string | undefined }
const over = { root: null as ReturnType<typeof createRoot> | null, host: null as HTMLElement | null, menu: { label: "", items: [] as Items }, find: null as Found | null, open: false, place: "bottom" as "bottom" | "top" }
function Over() {
  const f = over.find
  const picture = useCallback((t: Thing, size: number) => { const u = over.find?.pictureOf?.(t); return u ? <img src={u} alt="" draggable={false} className="object-cover object-top" style={size > 60 ? { height: size, maxWidth: "100%", borderRadius: 10 } : { width: size, height: size, borderRadius: 8 }} /> : undefined }, [])
  return (
    <>
      <ContextMenu label={over.menu.label} items={over.menu.items} finish="soft" icons="line" className="absolute size-0"><i data-over-menu /></ContextMenu>
      {f && <SearchPalette {...f} picture={picture} open={over.open} onOpenChange={(v) => { over.open = v; draw() }} />}
      <Toasts place={over.place} finish="soft" icons="line" />
    </>
  )
}
function draw() {
  if (!over.root) {
    over.host = document.createElement("div"); over.host.className = "bsn"; over.host.dataset.over = ""
    document.body.append(over.host); over.root = createRoot(over.host)
  }
  over.root.render(<Over />)
}
/** A menu where the pointer is, or at x and y when a button asked for it. */
function menu(x: number, y: number, label: string, items: Items) {
  over.menu = { label, items }; flushSync(draw)
  over.host!.querySelector("[data-over-menu]")!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y }))
}
const search = {
  /** Everything that can be found. Keep the arrays while nothing changed: they are read once. */
  set: (find: Found) => { over.find = find; draw() },
  show: (on = true) => { over.open = on; draw() },
  get shown() { return over.open },
}
const tell = Object.assign((t: Parameters<typeof toast>[0]) => { if (!over.root) flushSync(draw); return toast(t) }, { at: (place: "bottom" | "top") => { if (over.place !== place) { over.place = place; if (over.root) draw() } } })

Object.assign(window, { Bussin: { composer, split, menu, search, toast: tell } })
