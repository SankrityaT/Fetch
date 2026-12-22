import { useId } from "react"
import type { IconProps } from "./types"

/** A half circle from pole to pole. Squeezed towards the middle it is a line of the globe seen at an angle. */
const Lines = ({ r, wide }: { r: number; wide: number }) => <>
  {[0, 1].map((i) => <path key={i} data-w="line" style={{ "--k": i ? 0.5 : -0.5, "--i": i } as React.CSSProperties} d={`M10 ${10 - r}A${r} ${r} 0 0 1 10 ${10 + r}`} strokeWidth={wide} vectorEffect="non-scaling-stroke" />)}
  <path d={`M${10 - r} 10H${10 + r}`} strokeWidth={wide} vectorEffect="non-scaling-stroke" />
</>
/** A globe that turns, drawn with a pen: only its lines from pole to pole move, round the back and in again. `wide` in px. */
export const drawnGlobe = (r: number, wide: number) => function Globe({ size }: IconProps) {
  return <svg className="block shrink-0" width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden><circle cx="10" cy="10" r={r} strokeWidth={wide} vectorEffect="non-scaling-stroke" /><Lines r={r} wide={wide} /></svg>
}
/** The same, cut out of something solid. `shade`: a part of it that lies in the shade. */
export const cutGlobe = (shape: string, wide: number, shade?: string) => function Globe({ size }: IconProps) {
  const id = useId()
  return (
    <svg className="block shrink-0 fill-current" width={size} height={size} viewBox="0 0 20 20" aria-hidden>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="20" height="20"><path d="M0 0h20v20H0z" fill="#fff" /><g fill="none" stroke="#000"><Lines r={8.6} wide={wide} /></g></mask>
      <g mask={`url(#${id})`}><path d={shape} opacity={shade ? 0.5 : 1} />{shade && <path d={shade} />}</g>
    </svg>
  )
}
/** Drawn as pictures one after the other, for a set on a grid. */
export const steppedGlobe = (frames: ((p: IconProps) => React.ReactNode)[]) => function Globe(p: IconProps) {
  return <span className="relative block" style={{ width: p.size, height: p.size }}>{frames.map((F, i) => <span key={i} data-w="frame" style={{ "--i": i } as React.CSSProperties} className="absolute inset-0">{F(p)}</span>)}</span>
}
