import { memo } from "react"
import { steppedGlobe } from "./globe"
import type { IconName, IconProps, IconSet } from "./types"

/** Every icon is lit dots on the same 5 by 5 grid. */
const DOTS = {
  think: "..#.. .#.#. #...# .#.#. ..#..",
  read: "##### ..... ####. ..... ###..",
  search: ".##.. #..#. #..#. .###. ....#",
  run: "#.... .#... ..#.. .#... #..##",
  edit: "...## ..### .###. ###.. #....",
  done: "..... ....# ...#. #.#.. .#...",
  stopped: "..... .###. .###. .###. .....",
  fold: "..... #...# .#.#. ..#.. .....",
  add: "..#.. ..#.. ##### ..#.. ..#..",
  close: "#...# .#.#. ..#.. .#.#. #...#",
  undo: "..#.. .#... ####. .#..# ..#.#",
  send: "..#.. .###. #.#.# ..#.. ..#..",
  mic: "..#.. #.#.# #.#.# #.#.# ..#..",
  guard: "##### #...# #...# .#.#. ..#..",
  branch: "#...# #...# #.##. ##... #....",
  folder: "##... ##### #...# #...# #####",
  file: "###.. #..#. #...# #...# #####",
  image: "##### #...# #.#.# ##.## #####",
  sheet: "##### #.#.# ##### #.#.# #####",
  code: "..... .#.#. #...# .#.#. .....",
  web: ".###. #.#.# ##### #.#.# .###.",
  chat: "##### ##### ##### ##... #....",
  grip: ".#.#. ..... .#.#. ..... .#.#.",
  again: ".##.# #..## #.### #.... .###.",
  free: "..##. .##.. ##### ..##. .##..",
  video: "#.... ###.. ##### ###.. #....",
  sound: "..#.. #.#.. #.#.# #.#.. ..#..",
  copy: "###.. #.... #.### ..### ..###",
  good: "..#.. .##.. ##### #.### #.##.",
  bad: "#.##. #.### ##### .##.. ..#..",
  quote: "##.## ##.## .#..# #..#. .....",
  back: "...#. ..#.. .#... ..#.. ...#.",
  trouble: "..#.. .#.#. .#.#. #...# #####",
  next: ".#... ..#.. ...#. ..#.. .#...",
  chart: "....# ..#.# ..#.# #.#.# #.#.#",
  up: ".#### ...## ..#.# .#..# #....",
  down: "#.... .#..# ..#.# ...## .####",
  filter: "##### ..... .###. ..... ..#..",
  sort: ".#.#. ##.#. .#.#. .#.## .#.#.",
  download: "..#.. #.#.# .###. ..#.. #####",
  large: "..### ....# #...# #.... ###..", small: "...#. ...## ..... ##... .#...",
  panel: "##### ##..# ##..# ##..# #####",
  pin: ".###. .###. ##### ..#.. ..#..",
  more: "..... ..... #.#.# ..... .....",
  share: "..#.. .###. #.#.# #...# #####",
  archive: "##### ..... ##### #.#.# #####",
  bell: "..#.. .###. .###. ##### ..#..",
  people: "##.## ##.## ..... ##.## ##.##",
  play: ".#... .###. .#### .###. .#...",
  pause: ".#.#. .#.#. .#.#. .#.#. .#.#.",
  tune: ".#... ##### ..... ##### ...#.",
  tiles: "##### ##### ..... ##.## ##.##", list: "#.### ..... #.### ..... #.###", link: "..##. .#..# #.#.# #..#. .##..", bin: ".###. ##### .#.#. .#.#. .###.",
  slides: "##### #...# #...# ##### ..#..", compare: "##.## ##..# ##..# ##..# ##.##", attach: ".###. #...# #.#.# #.#.# ..##.",
  upload: "..#.. .###. #.#.# ..#.. #####",
  bold: "####. #...# ####. #...# ####.",
  italic: "..### ...#. ..#.. .#... ###..",
  heading: "#...# #...# ##### #...# #...#",
  history: ".###. #.#.# #.### #...# .###.",
  note: "#.### #.... #.### #.... #.##.",
  shorter: "##### ..... ###.. ..... #....",
  moon: ".##.. ##... ##..# ##### .###.",
  print: ".###. ..... ##### #...# .###.",
  plant: "...## #.##. ##.#. .##.. ..#..",
  water: "..#.. .###. ##### ##### .###.",
  less: "..... ..... ##### ..... .....",
  unseen: "#...# .###. ..... #.#.# .....",
  calendar: ".#.#. ##### ##### #...# #####",
  place: ".###. ##.## .###. ..#.. ..#..",
  clock: ".###. #.#.# #.#.# #..## .###.",
  phone: ".###. .#.#. .#.#. .###. .###.",
  mail: "##### ##.## #.#.# #...# #####",
  mention: ".###. #.#.# #.### #.... .###.",
  agent: "..#.. ##### #.#.# ##### .#.#.",
  question: ".###. #...# ..##. ..... ..#..",
  see: "..... .###. #.#.# .###. .....",
  move: "..#.. ...#. ##### ...#. ..#..",
  air: ".#..# #.##. ..... .#..# #.##.",
  call: "##... ##... .##.. ..### ...##",
  flower: "..#.. .#.#. ..#.. .##.. ..#..",
  equals: "..... ##### ..... ##### .....",
} as const
type Dotted = keyof typeof DOTS
type Kind = "think" | "read" | "search" | "run" | "edit"
/** Controls show only their lit dots: a faint grid behind an arrow makes it harder to read. */
const BARE = new Set<IconName>(["fold", "add", "close", "undo", "send", "mic", "code", "branch", "grip", "again", "free", "video", "sound", "copy", "good", "bad", "quote", "back", "next", "trouble", "chart", "up", "down", "filter", "sort", "download", "large", "small", "pin", "more", "share", "bell", "people", "play", "pause", "tune", "tiles", "list", "link", "bin", "compare", "attach", "upload", "bold", "italic", "heading", "history", "note", "shorter", "plant", "water", "place", "clock", "phone", "agent", "question", "see", "unseen", "mention", "move", "air", "call", "flower", "chat", "note", "equals"])

const MASK = Object.fromEntries(
  Object.entries(DOTS).map(([k, v]) => [k, [...v.replaceAll(" ", "")].map((c) => (c === "#" ? 1 : 0))]),
) as Record<Dotted, number[]>

const TAU = Math.PI * 2
const BREATH = 2.4 // seconds, about a resting breath
const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c) }

/** Where in the breath each dot is. The direction is what tells the kinds apart. */
const PHASE: Record<Kind, (x: number, y: number) => number> = {
  think: (x, y) => Math.hypot(x - 2, y - 2) / 4.2, // outward from the middle
  read: (x, y) => (y * 5 + x) / 25, // along each line, then down
  search: (x, y) => Math.atan2(y - 1.5, x - 1.5) / TAU, // round the lens
  run: (x) => x / 6, // left to right
  edit: (x, y) => (x + 4 - y) / 10, // up the pencil
}

const lit = (name: Dotted, i: number, t: number) => {
  const m = MASK[name][i]
  if (!(name in PHASE)) return m // only work in progress moves
  const wave = Math.max(0, Math.sin((t / BREATH - PHASE[name as Kind](i % 5, Math.floor(i / 5))) * TAU))
  return m * (0.5 + 0.5 * wave) + (1 - m) * 0.42 * wave ** 3
}

const Dots = memo(function Dots({ name, size, t, from, since = 1 }: IconProps & { name: IconName }) {
  const k = from ? smooth(since / 0.36) : 1
  const at = (n: IconName, i: number) => (t === undefined ? MASK[n][i] : lit(n, i, t))
  return (
    <svg className="block shrink-0 fill-current" width={size} height={size} viewBox="0 0 20 20" aria-hidden>
      {MASK[name].map((_, i) => {
        const v = k < 1 ? at(from!, i) * (1 - k) + at(name, i) * k : at(name, i)
        return (
          <circle key={i} cx={2 + (i % 5) * 4} cy={2 + Math.floor(i / 5) * 4}
            r={+(1.05 + 0.6 * v).toFixed(2)} opacity={+(BARE.has(name) || size < 14 ? v : 0.17 + 0.83 * v).toFixed(2)} />
        )
      })}
    </svg>
  )
})

/** Any five by five, held still. */
const pattern = (rows: string) => function Pattern({ size }: IconProps) {
  return <svg className="block shrink-0 fill-current" width={size} height={size} viewBox="0 0 20 20" aria-hidden>{[...rows.replaceAll(" ", "")].map((c, i) => <circle key={i} cx={2 + (i % 5) * 4} cy={2 + Math.floor(i / 5) * 4} r={c === "#" ? 1.65 : 1.05} opacity={c === "#" ? 1 : 0} />)}</svg>
}

export const dots: IconSet = {
  moves: true,
  parts: { tray: 81.5, lid: 40, clapper: 80, grid: true, globe: steppedGlobe(["#.#.#", "#..##", "##..#"].map((row) => pattern(`.###. ${row} ##### ${row} .###.`))) },
  icons: Object.fromEntries((Object.keys(DOTS) as IconName[]).map((name) => [name, (p: IconProps) => <Dots name={name} {...p} />])) as IconSet["icons"],
}
