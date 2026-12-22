"use client"

import { ConnectorMark } from "@/components/connectors/connectors"
import { useComposer } from "./composer"
import { Grow } from "./grow"

/** The words you are answering. They stand above your own, and go in one press. Backspace in an empty box takes them away too. */
export function ComposerReply() {
  const { draft, change, icons, motion, field } = useComposer()
  const { quote: Quote, close: Close } = icons.icons
  return (
    <Grow smooth={motion.settle}>
      {draft.quote && (
        <div data-slot="reply" className="m-(--gap) mb-0 flex items-start gap-2 rounded-[calc(var(--r)-var(--gap))] bg-wash py-1.5 pr-1.5 pl-[calc(var(--edge)-var(--gap))] text-sm leading-5 text-soft">
          <span className="grid h-7 shrink-0 place-items-center text-dim"><Quote size={15} /></span>
          <blockquote aria-label="Replying to" className="my-1 line-clamp-2 min-w-0 flex-1 break-words">{draft.quote}</blockquote>
          <button type="button" aria-label="Don’t reply to this" title="Don’t reply to this" onClick={() => { change({ quote: undefined }); field.current?.focus() }}
            className="relative grid size-7 shrink-0 place-items-center rounded-[8px] text-dim hover:bg-wash hover:text-ink pointer-coarse:after:absolute pointer-coarse:after:-inset-2"><Close size={13} /></button>
        </div>
      )}
    </Grow>
  )
}

/** What this message is about, as a tag. It follows along while you pick other words of it. Backspace in an empty box takes it away too. */
export function ComposerAbout() {
  const { draft, change, icons, motion, field, connectors } = useComposer(), { close: Close } = icons.icons, on = draft.about
  const Icon = icons.icons[on?.icon ?? "file"]
  return (
    <Grow smooth={motion.settle}>
      {on && (
        <div className="flex p-(--gap) pb-0">
          <span role="group" aria-label={`About ${on.name}`} data-slot="about" className={`flex h-8 min-w-0 items-center gap-2 rounded-[calc(var(--r)-var(--gap))] bg-wash pr-1 pl-[calc(var(--edge)-var(--gap))] text-sm ${motion.settle ? "animate-swap" : ""}`}>
            <span className="shrink-0 text-soft">{on.app ? <ConnectorMark id={on.app.id} name={on.app.name} size={16} logos={connectors?.logos} /> : <Icon size={15} />}</span>
            <span className={`truncate font-medium ${on.words ? "max-w-[50%] shrink-0" : ""}`}>{on.name}</span>
            {on.words && <span className="min-w-0 truncate text-soft">“{on.words}”</span>}
            <button type="button" aria-label={`Not about ${on.name}`} title="Take this away" onClick={() => { change({ about: undefined }); field.current?.focus() }}
              className="relative grid size-6 shrink-0 place-items-center rounded-[max(5px,calc(var(--r)-var(--gap)-4px))] text-dim hover:bg-wash hover:text-ink pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5"><Close size={11} /></button>
          </span>
        </div>
      )}
    </Grow>
  )
}
