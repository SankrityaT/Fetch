import type { IconName } from "@/components/icons"
import type { Maker, Model, Reads } from "./types"

/** The model behind an id. An id that has since been replaced leads to the one that replaced it. */
export const findModel = (makers: Maker[], id: string) => {
  const all = makers.flatMap((maker) => maker.models.map((model) => ({ maker, model })))
  return all.find((x) => x.model.id === id) ?? all.find((x) => x.model.was?.includes(id))
}

/** What it charges at this length. Dearer steps cover the whole chat, not only the part above them. */
export const rate = ({ price }: Model, tokens: number) => {
  if (!price) return
  const step = price.over?.filter((o) => tokens > o.above).sort((a, b) => b.above - a.above)[0]
  return { in: (step ?? price).in, out: (step ?? price).out, dearer: !!step }
}
export const toRead = (model: Model, tokens: number) => { const r = rate(model, tokens); return r && (r.in * tokens) / 1e6 }

export const money = (n: number) => (n === 0 ? "Free" : n < 0.01 ? "<$0.01" : `$${n.toFixed(n < 100 ? 2 : 0)}`)
/** A price as people say it: $4, $0.15, $1.41. */
export const dollars = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`
export const amount = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : `${Math.max(1, Math.round(n / 1000))}K`)

const EFFORTS: Record<string, string> = { none: "Off", xhigh: "Extra" }
/** Unknown words are shown as they are, so a new level needs nothing here. */
export const effortName = (e: string) => EFFORTS[e] ?? e[0].toUpperCase() + e.slice(1)
export const usual = (m: Model) => m.effort && (m.start && m.effort.includes(m.start) ? m.start : m.effort.includes("medium") ? "medium" : m.effort[Math.floor((m.effort.length - 1) / 2)])

/** The maker is already named by its header or mark, so "Claude Opus 5.6" can be "Opus 5.6". A number alone says nothing, so "Grok 4.7" stays whole. */
export const shortName = (maker: Maker, m: Model) => {
  const rest = maker.name && m.name.startsWith(`${maker.name} `) ? m.name.slice(maker.name.length + 1) : ""
  return /^\p{L}/u.test(rest) ? rest : m.name
}

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")
/** Every word has to be somewhere. "gpt6 luna", "glm 5.4" and "anthropic" all find what they mean. */
export const matches = (maker: Maker, m: Model, query: string) => {
  const hay = plain([maker.name, maker.aka, m.name, m.id, m.note, m.open && "open weights"].filter(Boolean).join(" "))
  return query.split(/\s+/).every((w) => hay.includes(plain(w)))
}

const FORTNIGHT = 14 * 864e5
export const isNew = (m: Model) => !!m.released && Date.now() - Date.parse(m.released) < FORTNIGHT

/** Always in this order, so the same thing is always in the same place. */
export const SENSES: { id: Reads; name: string; icon: IconName }[] = [
  { id: "image", name: "Pictures", icon: "image" }, { id: "pdf", name: "PDFs", icon: "file" }, { id: "video", name: "Video", icon: "video" }, { id: "audio", name: "Sound", icon: "sound" },
]
