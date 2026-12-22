import { createContext } from "react"
import type { IconName } from "@/components/icons"
import type { Attachment, Folder, Takes } from "./types"

/** One thing on its way in, as it is drawn while it falls. */
export type Paper = { icon: IconName; preview?: string; folder?: boolean; /** It bounces off instead of going in. */ refused?: boolean }
/** Something of your own that can be dragged onto the composer, such as a row in a file list. */
export type DropSource = {
  /** The type you gave to dataTransfer.setData. A browser tells nothing else until it is let go. */
  type: string
  count: () => number
  /** Real files and folders: the composer takes them in as if they came from the desktop. */
  things?: () => (File | Folder)[]
  /** Or draw what falls, and add it to the draft yourself. */
  papers?: () => Paper[]
  drop?: () => void
}
export const DropFrom = createContext<DropSource | null>(null)
/** For a press instead of a drag. `from` is where on the screen they come from. */
export type ComposerHandle = { take: (things: (File | Folder)[], from?: { x: number; y: number }) => void }

export const iconOf = (f: { name: string; type?: string }): IconName =>
  f.type?.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|heic|avif)$/i.test(f.name) ? "image" : f.type?.startsWith("video/") || /\.(mov|mp4|webm|mkv)$/i.test(f.name) ? "video" : /csv|sheet|excel|numbers|\.xlsx?$/i.test((f.type ?? "") + f.name) ? "sheet" : /\.(tsx?|jsx?|mjs|py|rs|go|rb|swift|kt|java|css|html|json|sh|sql|ya?ml|toml)$/i.test(f.name) ? "code" : "file"
export const sizeOf = (n: number) => (n < 1024 ? `${n} ${n === 1 ? "byte" : "bytes"}` : n < 1024 ** 2 ? `${Math.round(n / 1024)} KB` : n < 1024 ** 3 ? `${+(n / 1024 ** 2).toFixed(1)} MB` : `${+(n / 1024 ** 3).toFixed(1)} GB`)
export const isFolder = (x: File | Folder): x is Folder => "files" in x

const MOST = 2000
/** Never yours to send: what a tool made, what a system left behind, and the keys to your other accounts. */
const SKIP = /^(node_modules|\.git|\.next|\.venv|venv|__pycache__|\.DS_Store|Thumbs\.db|desktop\.ini|\.env(?!\.(example|sample|template)$).*)$/
const SILENT = /^(\.DS_Store|Thumbs\.db|desktop\.ini)$/

/** Everything in a dropped folder, with the paths inside it. */
export async function readFolder(entry: FileSystemDirectoryEntry): Promise<Folder> {
  const out: Folder = { name: entry.name, files: [], paths: [], left: [], more: false }
  const walk = async (dir: FileSystemDirectoryEntry, at: string) => {
    const reader = dir.createReader(), all: FileSystemEntry[] = []
    // A browser gives them a hundred at a time.
    for (;;) { const some = await new Promise<FileSystemEntry[]>((yes, no) => reader.readEntries(yes, no)); if (!some.length) break; all.push(...some) }
    all.sort((a, b) => +a.isDirectory - +b.isDirectory || a.name.localeCompare(b.name, "en", { numeric: true }))
    for (const e of all) {
      if (SKIP.test(e.name)) { if (!SILENT.test(e.name)) out.left.push(at + e.name); continue }
      if (out.files.length >= MOST) { out.more = true; return }
      try {
        if (e.isDirectory) await walk(e as FileSystemDirectoryEntry, `${at}${e.name}/`)
        else { const f = await new Promise<File>((yes, no) => (e as FileSystemFileEntry).file(yes, no)); out.files.push(f); out.paths.push(at + e.name) }
      } catch { out.left.push(at + e.name) }
    }
  }
  try { await walk(entry, "") } catch { out.left.push(entry.name) }
  return out
}
/** The same from a folder picker, which gives a flat list with a path on each file. */
export function pickedFolder(list: File[]): Folder {
  const out: Folder = { name: list[0].webkitRelativePath.split("/")[0], files: [], paths: [], left: [], more: false }
  for (const f of list) {
    const parts = f.webkitRelativePath.split("/").slice(1), bad = parts.findIndex((p) => SKIP.test(p))
    if (bad >= 0) { const name = parts.slice(0, bad + 1).join("/"); if (!SILENT.test(parts[bad]) && !out.left.includes(name)) out.left.push(name) }
    else if (out.files.length >= MOST) out.more = true
    else { out.files.push(f); out.paths.push(parts.join("/")) }
  }
  return out
}

/** Why it can't go in, in a few words. Undefined if it can. */
export function whyNot(f: File, takes?: Takes) {
  if (takes?.types && !takes.types.split(",").map((t) => t.trim().toLowerCase()).some((t) => (t.startsWith(".") ? f.name.toLowerCase().endsWith(t) : t.endsWith("/*") ? f.type.startsWith(t.slice(0, -1)) : f.type === t))) return "Can’t be read here"
  if (takes?.bytes && f.size > takes.bytes) return `Over ${sizeOf(takes.bytes)}`
}

/** A folder as one tile. Open it to see what is inside. */
export const describeFolder = (f: Folder): Omit<Attachment, "id"> => {
  const bytes = f.files.reduce((n, x) => n + x.size, 0), n = f.files.length
  return {
    name: f.name, icon: "folder", detail: `${n.toLocaleString("en")}${f.more ? "+" : ""} file${n === 1 ? "" : "s"}`, tokens: f.files.reduce((sum, x) => sum + (iconOf(x) === "image" ? 1600 : Math.round(x.size / 4)), 0),
    holds: { files: f.files.map((x, i) => ({ path: f.paths[i], icon: iconOf(x), detail: sizeOf(x.size) })), size: sizeOf(bytes), left: f.left, more: f.more },
  }
}
