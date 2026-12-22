"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Keys } from "@/components/menus/keys"
import { ASK, useSearch, type Kit } from "./kit"
import { Lit } from "./list"

/** The lit one itself, large, its words, and all that can be done with it. */
function Whole({ k }: { k: Kit }) {
  const l = k.line, t = k.seen?.thing, I = k.icons.icons
  if (t) {
    const kind = k.kinds.find((x) => x.id === t.kind), Icon = I[t.icon ?? kind?.icon ?? "file"], own = k.look_?.(t), line = k.seen!.line, i = line && t.text ? t.text.indexOf(line.says.replace(/^…|…$/g, "")) : -1, off = line ? (line.says.startsWith("…") ? 1 : 0) : 0
    return (
      <div className="flex h-full flex-col">
        {/* Everything in it is a number of lines of 20 high, so it always ends between two lines, never through one. */}
        <div className="min-h-0 flex-1"><div data-slot="scroll" style={{ maskImage: "linear-gradient(#000 calc(100% - var(--more)), rgb(0 0 0 / .45))" }} className="hold-scroll fade-more h-[calc(round(down,100%_-_26px,20px)_+_26px)] overflow-y-auto p-4 [scrollbar-width:none]">
          {own ?? <>
            <div data-part="large" className="grid h-[120px] place-items-center pb-2">{k.picture?.(t, 112) ?? <span className="grid size-20 place-items-center rounded-[20px] bg-wash text-soft"><Icon size={34} /></span>}</div>
            <h3 className="text-[1.0625rem] leading-5 font-semibold text-balance text-ink"><bdi>{t.name}</bdi></h3>{t.note && <p className="text-[.8125rem] leading-5 text-soft">{t.note}</p>}
          </>}
          {t.text && <p className="mt-2.5 text-[.8125rem] leading-5 text-pretty whitespace-pre-line text-soft">{i >= 0 ? <Lit text={t.text} marks={line!.marks.map(([a, b]) => [a + i - off, b + i - off])} /> : t.text}</p>}
        </div></div>
        <Acts k={k} />
      </div>
    )
  }
  const big = (face: ReactNode, name: ReactNode, note?: ReactNode) => <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">{face}<div className="max-w-full text-[1.0625rem] leading-6 font-semibold text-balance break-words text-ink">{name}</div>{note && <p className="text-[.8125rem] leading-[18px] text-balance text-soft">{note}</p>}</div>
  if (k.lit === ASK) return big(k.agent.face?.(72) ?? <I.chat size={40} />, `Ask ${k.agent.name}`, k.query.trim() ? "Sends what you typed" : "Type a question, and it goes to the chat")
  if (l?.is === "answer") return big(null, <span className="text-[1.75rem] leading-9 tabular-nums">{l.answer.says}</span>, l.answer.note ?? l.answer.asked)
  if (l?.is === "do") { const Icon = I[l.asks.icon]; return big(<Icon size={34} />, l.text ? <bdi>{l.text}</bdi> : l.asks.name, l.wrong) }
  return null
}
function Acts({ k }: { k: Kit }) {
  const t = k.seen!.thing, I = k.icons.icons, all = k.level ? [{ id: "pick", name: k.level.name, icon: k.level.icon, keys: undefined, done: undefined }] : k.actsOf(t), done = k.said[t.id]
  if (!all.length) return null
  return (
    <div data-part="acts" className="flex shrink-0 flex-col gap-0.5 border-t border-edge p-1.5">
      {all.map((a, i) => { const says = done && done === a.done, Icon = I[says ? "done" : a.icon], keys = i === 0 ? "enter" : a.keys ?? (i === 1 ? "mod+enter" : null); return (
        <button key={a.id} type="button" data-part="act" onPointerDown={(e) => e.preventDefault()} onClick={() => k.act(t, i)} style={{ borderRadius: Math.max(6, k.look.radius - k.look.gap - 6) }} className="flex h-8 items-center gap-2 px-2.5 text-start text-[.8125rem] font-medium text-ink outline-none hover:bg-ink/7 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink pointer-coarse:h-11">
          <span className={`text-soft ${a.icon === "next" ? "rtl:-scale-x-100" : ""}`}><Icon size={15} /></span><span className="min-w-0 flex-1 truncate">{says ? done : a.name}</span>{keys && <Keys keys={keys} className="pointer-coarse:hidden" />}
        </button>
      ) })}
    </div>
  )
}

/** Beside the list where there is room. The next look is laid over the one before, from the side you came from. */
export function SearchSeen({ flat = false }: { /** In the list itself, where it is narrow. */ flat?: boolean }) {
  const k = useSearch(), key = k.seen ? k.seen.thing.id : k.lit === ASK ? ASK : k.line?.is ?? "", place = k.lit ? k.ids.indexOf(k.lit) : 0, top = useRef<HTMLDivElement>(null), last = useRef({ key, place, at: 0 }), [old, setOld] = useState<{ key: string; kit: Kit } | null>(null), was = useRef<Kit>(k)
  useEffect(() => {
    const before = last.current, el = top.current, prior = was.current, now = performance.now()
    was.current = k
    if (before.key === key) { last.current.place = place; return }
    last.current = { key, place, at: now }
    // Held down, the arrow goes faster than a sheet can be laid.
    if (flat || !el || !k.moves.look || now - before.at < 140 || el.closest("[data-still]") || matchMedia("(prefers-reduced-motion: reduce)").matches) return setOld(null)
    setOld({ key: before.key, kit: prior })
    const down = place >= before.place, a = el.animate([{ clipPath: down ? "inset(100% 0 0 0)" : "inset(0 0 100% 0)", transform: `translateY(${down ? 18 : -18}px)` }, { clipPath: "inset(0)", transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" })
    a.onfinish = () => setOld(null)
  })
  if (flat) return <div style={{ borderRadius: k.look.radius - k.look.gap }} className="mt-1 overflow-clip bg-wash"><Whole k={k} /></div>
  return (
    <div data-part="look" style={{ borderRadius: k.look.radius - k.look.gap }} className="relative isolate h-full overflow-clip bg-wash">
      {old && old.key !== key && <div aria-hidden inert className="absolute inset-0"><Whole k={old.kit} /></div>}
      <div ref={top} className={`absolute inset-0 ${old ? "bg-[color-mix(in_oklab,var(--color-ink)_4%,var(--color-shell))]" : ""}`}><Whole k={k} /></div>
    </div>
  )
}
