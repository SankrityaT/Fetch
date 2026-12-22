"use client"

import { useEffect, useId, useState, type CSSProperties, type RefObject } from "react"

export type Bend = { /** How wide the bent rim is, in px. */ rim: number; /** How far the rim moves what is behind it, in px. */ by: number; /** Blurred first, in px. */ blur?: number; /** How far the colours come apart at the rim, 0 to 1. */ split?: number }

/** How far a point is from the edge, and which way the edge faces there. Corners are circles, or squircles. */
function edge(x: number, y: number, w: number, h: number, corners: number[], squircle: boolean) {
  const left = x < w / 2, top = y < h / 2, r = Math.min(corners[top ? (left ? 0 : 1) : left ? 3 : 2], w / 2, h / 2), sx = left ? 1 : -1, sy = top ? 1 : -1
  const dx = left ? x : w - x, dy = top ? y : h - y
  if (dx < r && dy < r) {
    const p = squircle ? 4 : 2, u = 1 - dx / r, v = 1 - dy / r, t = (u ** p + v ** p) ** (1 / p), nx = u ** (p - 1), ny = v ** (p - 1), l = Math.hypot(nx, ny) || 1
    return { d: (1 - t) * r, nx: (sx * nx) / l, ny: (sy * ny) / l }
  }
  return dx < dy ? { d: dx, nx: sx, ny: 0 } : { d: dy, nx: 0, ny: sy }
}

/** A picture of where each point looks: red for sideways, green for up and down, the middle of both for straight through. */
function draw(w: number, h: number, corners: number[], squircle: boolean, rim: number) {
  const c = document.createElement("canvas"), k = 2
  c.width = w * k; c.height = h * k
  const g = c.getContext("2d")!, p = g.createImageData(c.width, c.height), reach = Math.ceil(Math.max(rim, ...corners) * k)
  // Behind the middle nothing moves, so it is filled at once and only the rim is worked out.
  new Uint32Array(p.data.buffer).fill(0xff008080)
  for (let j = 0; j < c.height; j++) for (let n = 0; n < c.width; n++) {
    if (n === reach && j >= reach && j < c.height - reach && n < c.width - reach) n = c.width - reach
    const i = (j * c.width + n) * 4, e = edge((n + 0.5) / k, (j + 0.5) / k, w, h, corners, squircle), t = Math.max(0, 1 - Math.max(0, e.d) / rim), m = t * t
    p.data[i] = 127.5 + e.nx * m * 127.5; p.data[i + 1] = 127.5 + e.ny * m * 127.5; p.data[i + 2] = 0; p.data[i + 3] = 255
  }
  g.putImageData(p, 0, 0)
  return c.toDataURL()
}
/** The last few, since a menu opens at the same size again and again. */
const drawn = new Map<string, string>()
const lens = (...a: Parameters<typeof draw>) => {
  const key = a.join(), had = drawn.get(key), url = had ?? draw(...a)
  if (!had) { if (drawn.size > 23) drawn.delete(drawn.keys().next().value!); drawn.set(key, url) }
  return url
}

const ONLY = ["1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0", "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0", "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"]

/**
 * Glass that bends what is behind it, as the rim of a real lens does. Give it the element it is for.
 * Put `filter` anywhere, and `style` on that element. Browsers that can't bend (all but Chrome and Edge) only blur, if there is a blur.
 */
export function useGlass(ref: RefObject<HTMLElement | null>, on: boolean, { rim, by, blur = 0, split = 0 }: Bend, watch = "") {
  const id = `glass${useId().replace(/\W/g, "")}`, [map, setMap] = useState<{ url: string; w: number; h: number }>()
  useEffect(() => {
    const el = ref.current
    if (!on || !el || !("userAgentData" in navigator)) return setMap(undefined)
    const read = () => {
      const w = el.offsetWidth, h = el.offsetHeight, s = getComputedStyle(el)
      if (w && h) setMap({ w, h, url: lens(w, h, [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map(parseFloat), s.getPropertyValue("corner-shape").includes("squircle"), Math.min(rim, h / 2)) })
    }
    const o = new ResizeObserver(read)
    o.observe(el)
    return () => o.disconnect()
  }, [ref, on, rim, watch])
  const plain = `blur(${Math.max(blur, 8)}px) saturate(1.3)`
  const style: CSSProperties = !on ? {} : map ? { backdropFilter: `${blur ? `blur(${blur}px) ` : ""}url(#${id})${blur ? " saturate(1.15)" : ""}` } : blur ? { backdropFilter: plain, WebkitBackdropFilter: plain } : {}
  const filter = on && map && (
    <svg aria-hidden width="0" height="0" className="pointer-events-none absolute">
      <filter id={id} x="0" y="0" width={map.w} height={map.h} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
        <feImage href={map.url} x="0" y="0" width={map.w} height={map.h} preserveAspectRatio="none" result="map" />
        {split ? <>
          {ONLY.map((m, i) => [<feDisplacementMap key={`d${i}`} in="SourceGraphic" in2="map" scale={by * 2 * (1 - i * split * 0.5)} xChannelSelector="R" yChannelSelector="G" result={`d${i}`} />, <feColorMatrix key={`c${i}`} in={`d${i}`} values={m} result={`c${i}`} />])}
          <feBlend in="c0" in2="c1" mode="screen" result="rg" /><feBlend in="rg" in2="c2" mode="screen" />
        </> : <feDisplacementMap in="SourceGraphic" in2="map" scale={by * 2} xChannelSelector="R" yChannelSelector="G" />}
      </filter>
    </svg>
  )
  return { style, filter, bends: !!map }
}
