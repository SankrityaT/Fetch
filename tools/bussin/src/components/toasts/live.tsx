"use client"

/** Small drawings for a toast that move only while that means something. Each fills the square of 48px. A picture of your own does as well. */

/** The way out to the world. Parted, one end keeps trying; joined, it clicks in once and lies still. */
export function LineLive({ on }: { on: boolean }) {
  const s = { fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" } as const
  return (
    <svg aria-hidden viewBox="0 0 48 48" data-live={on ? "joined" : "parted"} className="size-full overflow-hidden">
      <g data-end="a"><path {...s} d="M-8 30C2 30 2 24 10 24h3" /><path d="M13 17.500h5.500a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H13a1.500 1.500 0 0 1-1.500-1.500V19a1.500 1.500 0 0 1 1.500-1.500Z" fill="currentColor" /><path {...s} d="M21.500 21.500h4M21.500 26.500h4" /></g>
      <g data-end="b"><path {...s} d="M56 18c-10 0-10 6-18 6h-3" /><path d="M35 17.500h-5.500a3 3 0 0 0-3 3v7a3 3 0 0 0 3 3H35a1.500 1.500 0 0 0 1.500-1.500V19a1.500 1.500 0 0 0-1.500-1.500Z" fill="currentColor" /></g>
      {on && <g data-sparks><path {...s} strokeWidth={2} d="M24 12.500V8M17.500 13.500l-2-3.500M30.500 13.500l2-3.500" /></g>}
    </svg>
  )
}

/** What a number did. Its line is drawn once, up to where it is now. */
export function ChartLive({ values }: { values: number[] }) {
  const hi = Math.max(...values), lo = Math.min(...values), at = (v: number, i: number) => [7 + (i * 32) / Math.max(1, values.length - 1), 14 + 20 * (1 - (v - lo) / (hi - lo || 1))] as const, p = values.map(at), [x, y] = p[p.length - 1]
  const line = p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("")
  return (
    <svg aria-hidden viewBox="0 0 48 48" data-live="chart" className="size-full">
      <path d={`${line}V41H7Z`} fill="currentColor" className="opacity-8" />
      <path data-line d={line} pathLength={100} fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" />
      <circle data-dot cx={x} cy={y} r="3.400" fill="currentColor" />
    </svg>
  )
}
