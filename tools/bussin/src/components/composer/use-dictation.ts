"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { Voice } from "./types"

type Heard = { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }
type Recognizer = {
  lang: string; continuous: boolean; interimResults: boolean
  onresult: (e: Heard) => void; onend: () => void; onerror: (e: { error: string }) => void
  start: () => void; stop: () => void; abort: () => void
}
const QUIET = 6000, GIVE_UP = 30000
const NO_SERVICE = "Hearing you, but no words are coming back. Try Chrome or Safari."
const PROBLEMS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it beside the page address.",
  "service-not-allowed": "This browser won’t turn speech into text here.",
  "audio-capture": "No microphone found.",
  network: "Lost the connection. What you said so far is kept.",
}

/**
 * The browser's own speech to text, shaped for <Composer voice>. Chrome sends the sound to Google to do this.
 * For another service, return the same Voice object from a hook of your own.
 */
export function useDictation(lang?: string): Voice {
  const [state, setState] = useState<{ on: boolean; said: string; guess: string; problem?: string }>({ on: false, said: "", guess: "" })
  const rec = useRef<Recognizer | null>(null), wanted = useRef(false), last = useRef(0), loud = useRef(false)
  const ear = useRef<{ stream: MediaStream; ctx: AudioContext; look: AnalyserNode; data: Uint8Array<ArrayBuffer> } | null>(null)

  const deafen = () => { ear.current?.stream.getTracks().forEach((t) => t.stop()); void ear.current?.ctx.close(); ear.current = null }
  const stop = useCallback(() => {
    if (!wanted.current) return
    wanted.current = false
    rec.current?.stop() // the last words still arrive, then onend
  }, [])

  const start = useCallback(() => {
    if (wanted.current) return
    if (!window.isSecureContext) return setState((s) => ({ ...s, problem: "Browsers only allow the microphone on localhost or https." }))
    const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer }
    const Make = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (!Make) return setState((s) => ({ ...s, problem: "This browser can’t turn speech into text." }))
    rec.current?.abort()
    deafen()
    const r = new Make()
    let kept = "", now = ""
    r.lang = lang ?? navigator.language
    r.continuous = r.interimResults = true
    r.onresult = (e) => {
      const all = Array.from(e.results), join = (final: boolean) => all.filter((x) => x.isFinal === final).map((x) => x[0].transcript.trim()).join(" ")
      now = join(true)
      last.current = performance.now()
      setState({ on: true, said: `${kept} ${now}`.trim(), guess: join(false) })
    }
    r.onerror = (e) => {
      if (!PROBLEMS[e.error]) return // silence and our own stop are not problems
      wanted.current = false
      // Some browsers have the button but no service behind it, and call that a lost connection.
      const none = e.error === "network" && !kept && !now
      setState((s) => ({ ...s, problem: none ? NO_SERVICE : PROBLEMS[e.error] }))
    }
    r.onend = () => {
      if (rec.current !== r) return
      // Browsers stop by themselves after a pause. A pause is not the end.
      if (wanted.current && performance.now() - last.current < GIVE_UP) { kept = `${kept} ${now}`.trim(); now = ""; try { r.start(); return } catch { /* it is really over */ } }
      wanted.current = false
      deafen()
      // Words it was still unsure of are better than none.
      setState((s) => ({ ...s, on: false, said: `${s.said} ${s.guess}`.trim(), guess: "" }))
    }
    rec.current = r
    wanted.current = true
    loud.current = false
    last.current = performance.now()
    setState({ on: true, said: "", guess: "" })
    r.start()
    // Loudness, for the bars. Phones let only one listener have the microphone, so there the words matter more.
    if (!matchMedia("(pointer: coarse)").matches) navigator.mediaDevices?.getUserMedia({ audio: true }).then((stream) => {
      if (!wanted.current || rec.current !== r) return stream.getTracks().forEach((t) => t.stop())
      const ctx = new AudioContext(), look = ctx.createAnalyser()
      look.fftSize = 512
      ctx.createMediaStreamSource(stream).connect(look)
      ear.current = { stream, ctx, look, data: new Uint8Array(look.fftSize) }
    }, () => {})
  }, [lang])

  useEffect(() => {
    if (!state.on) return
    const id = setInterval(() => { if (performance.now() - last.current > QUIET) setState((s) => (s.problem ? s : { ...s, problem: loud.current && !s.said && !s.guess ? NO_SERVICE : "Can’t hear anything yet." })) }, 1000)
    return () => clearInterval(id)
  }, [state.on])
  // Said once is enough. Then the strip goes back to what it was showing.
  useEffect(() => {
    if (state.on || !state.problem) return
    const id = setTimeout(() => setState((s) => ({ ...s, problem: undefined })), 8000)
    return () => clearTimeout(id)
  }, [state.on, state.problem])
  useEffect(() => () => { wanted.current = false; rec.current?.abort(); deafen() }, [])

  const level = useCallback(() => {
    const e = ear.current
    if (!e) return Math.max(0, 0.7 - (performance.now() - last.current) / 900)
    e.look.getByteTimeDomainData(e.data)
    const now = Math.min(1, Math.sqrt(e.data.reduce((n, v) => n + (v - 128) ** 2, 0) / e.data.length) / 26)
    if (now > 0.25) loud.current = true
    return now
  }, [])
  return { ...state, start, stop, level }
}
