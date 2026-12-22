"use client"

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react"
import type { Draft } from "./types"

/**
 * A draft that is still there after a reload or a crash. Give each chat its own key, or null to keep nothing.
 * Files are kept only once they have arrived, or when they are text: a half finished upload can't go on by itself.
 */
export function useDraft(key: string | null, first: Draft): [Draft, Dispatch<SetStateAction<Draft>>] {
  const [draft, setDraft] = useState(first)
  const ready = useRef(false)
  useEffect(() => {
    if (!key) return
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null")
      // Words typed while the page was loading win.
      if (saved) setDraft((now) => (now === first ? { ...first, ...saved } : now))
    } catch { /* private windows may refuse, or the saved draft is from another version */ }
    ready.current = true
    return () => { ready.current = false }
  }, [key])
  // Saved on a steady beat, not after a pause: an upload or a voice changes the draft without ever pausing.
  const save = useRef<() => void>(undefined), timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    if (!key || !ready.current || draft === first) return
    save.current = () => {
      clearTimeout(timer.current)
      timer.current = save.current = undefined
      const attachments = draft.attachments.filter((a) => a.text !== undefined || (a.progress === undefined && !a.preview?.startsWith("blob:")))
      try { localStorage.setItem(key, JSON.stringify({ ...draft, attachments })) } catch { /* full or refused: the draft still works, it just won't survive */ }
    }
    timer.current ??= setTimeout(() => save.current?.(), 250)
  }, [key, draft])
  useEffect(() => {
    const now = () => save.current?.()
    addEventListener("pagehide", now)
    return () => { removeEventListener("pagehide", now); now() }
  }, [key])
  return [draft, setDraft]
}
