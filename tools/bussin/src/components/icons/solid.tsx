import { useId, type ReactNode } from "react"
import { cutGlobe } from "./globe"
import type { IconProps, IconSet } from "./types"

/** A filled shape with its details cut out, so it works on any ground without knowing its colour. */
const solid = (shape: ReactNode, cut?: ReactNode) => function Solid({ size }: IconProps) {
  const id = useId()
  return (
    <svg className="block shrink-0 fill-current" width={size} height={size} viewBox="0 0 20 20" aria-hidden>
      {cut && (
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="20" height="20">
          <path d="M0 0h20v20H0z" fill="#fff" />
          <g fill="none" stroke="#000" strokeWidth={(1.5 * 20) / size} strokeLinecap="round" strokeLinejoin="round">{cut}</g>
        </mask>
      )}
      <g mask={cut ? `url(#${id})` : undefined}>{shape}</g>
    </svg>
  )
}
const stroke = (d: string) => <path d={d} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

const icons: IconSet["icons"] = {
  think: solid(<path d="M8.4 2.2a2.3 2.3 0 0 1 3.2 0l6.2 6.2a2.3 2.3 0 0 1 0 3.2l-6.2 6.2a2.3 2.3 0 0 1-3.2 0l-6.2-6.2a2.3 2.3 0 0 1 0-3.2Z" />, <path d="M10 10h.01" strokeWidth="4.5" />),
  read: solid(<rect x="2.5" y="1.5" width="15" height="17" rx="3.5" />, <path d="M6.5 7h7M6.5 12h4" />),
  search: solid(<><circle cx="8.5" cy="8.5" r="7" />{stroke("m13 13 4.2 4.2")}</>, <path d="M5.4 8.5a3.1 3.1 0 0 1 3.1-3.1" />),
  run: solid(<rect x="1.5" y="2.5" width="17" height="15" rx="3.5" />, <path d="m5.5 7 3 3-3 3M11 13.2h3.5" />),
  edit: solid(<path d="m2.2 17.8 1.2-5.3 9.3-9.3a2.9 2.9 0 0 1 4.1 4.1l-9.3 9.3Z" />, <path d="m11.3 4.8 3.9 3.9" />),
  done: solid(<circle cx="10" cy="10" r="8.5" />, <path d="m6.2 10.4 2.6 2.6 5-5.6" />),
  stopped: solid(<rect x="3" y="3" width="14" height="14" rx="3.5" />),
  fold: solid(stroke("m5.5 8 4.5 4.5L14.5 8")),
  add: solid(stroke("M10 4v12M4 10h12")),
  close: solid(stroke("m5.5 5.5 9 9M14.5 5.5l-9 9")),
  undo: solid(stroke("M7 4 4 7l3 3M4.5 7h7a4.5 4.5 0 0 1 0 9H7.5")),
  send: solid(stroke("M10 16V4M5 9l5-5 5 5")),
  mic: solid(<><rect x="6.2" y="1.5" width="7.6" height="11" rx="3.8" /><path d="M3.5 10a6.5 6.5 0 0 0 13 0M10 16.5v2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>),
  guard: solid(<path d="M10 1.5 17.5 4.5v5c0 4.5-3 7.7-7.5 9-4.5-1.3-7.5-4.5-7.5-9v-5Z" />, <path d="m6.8 10 2.3 2.3 4.2-4.6" />),
  branch: solid(<><circle cx="5.5" cy="4.5" r="3" /><circle cx="5.5" cy="15.5" r="3" /><circle cx="14.5" cy="6.5" r="3" /><path d="M5.5 6v8M14.5 8.5c0 3-3 3.250-5.5 3.250-2 0-3.5.5-3.5 1.75" fill="none" stroke="currentColor" strokeWidth="2" /></>),
  folder: solid(<path d="M1.5 6A3.5 3.5 0 0 1 5 2.5h2.2c1 0 1.9.4 2.5 1.2l.6.8H15A3.5 3.5 0 0 1 18.5 8v6a3.5 3.5 0 0 1-3.5 3.5H5A3.5 3.5 0 0 1 1.5 14Z" />, <path d="M1.5 8.2h17" />),
  file: solid(<path d="M12 1.5H6.5A3.5 3.5 0 0 0 3 5v10a3.5 3.5 0 0 0 3.5 3.5h7A3.5 3.5 0 0 0 17 15V6.5Z" />, <path d="M7 10h6M7 13.7h3.5" />),
  image: solid(<rect x="1.5" y="2.5" width="17" height="15" rx="3.5" />, <path d="m2 14.5 4.2-4.2a1.5 1.5 0 0 1 2.1 0l7 7M13.5 7.2h.01" />),
  sheet: solid(<rect x="1.5" y="2.5" width="17" height="15" rx="3.5" />, <path d="M1.5 8h17M8 8v9.5" />),
  code: solid(<rect x="1.5" y="2.5" width="17" height="15" rx="3.5" />, <path d="M7.3 7 4.5 10l2.8 3M12.7 7l2.8 3-2.8 3" />),
  web: solid(<circle cx="10" cy="10" r="8.5" />, <path d="M1.5 10h17M10 1.5c4.3 5 4.3 12 0 17-4.3-5-4.3-12 0-17Z" />),
  chat: solid(<path d="M5 2.5h10A3.5 3.5 0 0 1 18.5 6v5.5A3.5 3.5 0 0 1 15 15h-4l-4 3.5V15H5a3.5 3.5 0 0 1-3.5-3.5V6A3.5 3.5 0 0 1 5 2.5Z" />, <path d="M6 7h8M6 10.7h4.5" />),
  grip: solid(stroke("M7 4.5h.01M13 4.5h.01M7 10h.01M13 10h.01M7 15.5h.01M13 15.5h.01")),
  free: solid(<path d="M11.9 1.6c.6-.7 1.700-.2 1.500.7L12.500 7.600h3.900c.9 0 1.300 1 .8 1.700l-8.700 9.200c-.6.7-1.700.2-1.500-.7l.8-5.500H3.900c-.9 0-1.300-1-.7-1.700Z" />),
  video: solid(<rect x="1.500" y="2.500" width="17" height="15" rx="3.500" />, <path d="M8.300 7.300v5.400l4.400-2.700Z" />),
  sound: solid(<path d="M3 8.500v3M6.500 5.500v9M10 3v14M13.500 6.500v7M17 8.500v3" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" />),
  copy: solid(<><rect x="7" y="7" width="11.5" height="11.5" rx="3" /><path d="M5.500 13H4.500A3 3 0 0 1 1.500 10V4.500A3 3 0 0 1 4.500 1.500H10A3 3 0 0 1 13 4.500v1H8.500a3 3 0 0 0-3 3Z" /></>),
  good: solid(<path d="M5.500 8.500h-1.200A2.300 2.300 0 0 0 2 10.800v4.400a2.300 2.300 0 0 0 2.300 2.300h1.200ZM7 17.500h6.800a3 3 0 0 0 3-2.500l.9-4.700a2.500 2.500 0 0 0-2.500-3h-2.700V4.500A2.700 2.700 0 0 0 9.300 1.800L7 7.500Z" />),
  bad: solid(<path d="M5.500 8.500h-1.200A2.300 2.300 0 0 0 2 10.800v4.400a2.300 2.300 0 0 0 2.300 2.300h1.200ZM7 17.500h6.800a3 3 0 0 0 3-2.500l.9-4.700a2.500 2.500 0 0 0-2.500-3h-2.700V4.500A2.700 2.700 0 0 0 9.300 1.800L7 7.500Z" transform="matrix(1 0 0 -1 0 20)" />),
  quote: solid(<path d="M3.500 5h3.200A2.300 2.300 0 0 1 9 7.300V10c0 3-1.600 4.900-4.600 5.600l-.7-1.700c1.500-.5 2.300-1.300 2.500-2.400H3.500A1.700 1.700 0 0 1 1.800 9.800V6.700A1.700 1.700 0 0 1 3.500 5ZM12.700 5h3.200a2.300 2.300 0 0 1 2.300 2.300V10c0 3-1.600 4.900-4.600 5.600l-.7-1.700c1.500-.5 2.300-1.300 2.500-2.400h-2.700A1.700 1.700 0 0 1 11 9.800V6.700A1.700 1.700 0 0 1 12.700 5Z" />),
  back: solid(stroke("M12 5.5 7.500 10l4.500 4.500")),
  trouble: solid(<path d="M8.300 2.800 1.900 14.200A2 2 0 0 0 3.600 17.200h12.800a2 2 0 0 0 1.700-3L11.700 2.800a2 2 0 0 0-3.400 0Z" />, <path d="M10 7.500v4M10 14h.01" />),
  next: solid(stroke("M8 5.500 12.500 10 8 14.500")),
  again: solid(stroke("M16.2 11.5a6.5 6.5 0 1 1-1.5-6l2 2M16.7 3v4.5h-4.5")),
  chart: solid(<><rect x="1.5" y="11.5" width="4.6" height="7" rx="1.8" /><rect x="7.7" y="7" width="4.6" height="11.5" rx="1.8" /><rect x="13.9" y="1.5" width="4.6" height="17" rx="1.8" /></>),
  up: solid(stroke("M5 15 15 5M7 5h8v8")),
  down: solid(stroke("m5 5 10 10M7 15h8V7")),
  filter: solid(stroke("M3 4.6h14M6 10h8M9 15.4h2")),
  sort: solid(stroke("M6 16V4.4M2.8 7.4 6 4.2l3.2 3.2M14 4v11.6M10.8 12.6l3.2 3.2 3.2-3.2")),
  large: solid(stroke("M12 3.2h4.8V8M16.6 3.4l-5 5M8 16.8H3.2V12M3.4 16.6l5-5")),
  small: solid(stroke("M11.8 3.4v4.8h4.8M12 8l4.8-4.8M8.2 16.6v-4.8H3.4M8 12l-4.8 4.8")),
  download: solid(stroke("M10 3v8.6M5.4 7.6 10 12.2l4.6-4.6M3.5 17h13")),
  panel: solid(<rect x="1.5" y="2.5" width="17" height="15" rx="3.5" />, <path d="M7.500 2.500v15" />),
  pin: solid(<><path d="M6.500 1.800h7a1.200 1.200 0 0 1 .4 2.300l-.6.300v3.200l2.700 3.300a1.300 1.300 0 0 1-1 2.100H5a1.300 1.300 0 0 1-1-2.100l2.700-3.300V4.400l-.6-.3a1.200 1.200 0 0 1 .4-2.300Z" /><path d="M10 12.500v5.200" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" /></>),
  more: solid(<><circle cx="3.500" cy="10" r="2.100" /><circle cx="10" cy="10" r="2.100" /><circle cx="16.500" cy="10" r="2.100" /></>),
  share: solid(<path d="M10 12.300V3.300M6 6.800l4-4 4 4M3.500 11.500V14A2.800 2.800 0 0 0 6.300 16.800h7.400a2.800 2.800 0 0 0 2.800-2.800v-2.500" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" />),
  archive: solid(<><rect x="1.500" y="2.200" width="17" height="5" rx="1.900" /><path d="M3 8.700h14v5.600a3.500 3.500 0 0 1-3.500 3.500h-7A3.500 3.500 0 0 1 3 14.300Z" /></>, <path d="M8 12h4" />),
  bell: solid(<><path d="M10 1.600a5.900 5.900 0 0 0-5.900 5.900c0 3.100-1.700 4.500-1.700 6.200 0 .7.500 1.100 1.200 1.100h12.800c.7 0 1.200-.4 1.200-1.100 0-1.700-1.700-3.100-1.700-6.200A5.900 5.900 0 0 0 10 1.600Z" /><path d="M7.700 16.300h4.600a2.300 2.300 0 0 1-4.600 0Z" /></>),
  people: solid(<><circle cx="7.5" cy="6.2" r="4" /><path d="M.8 17.200C1 13.600 3.700 11.500 7.500 11.500s6.500 2.100 6.700 5.700c0 .6-.4 1-1 1H1.800c-.6 0-1-.4-1-1ZM13 2.600a4 4 0 0 1 0 7.200c.6-1.100 1-2.300 1-3.600s-.4-2.500-1-3.600ZM15.200 11.700c2.500.7 3.900 2.700 4 5.500 0 .6-.4 1-1 1h-2c.2-2.700 0-4.700-1-6.500Z" /></>),
  play: solid(<path d="M5 4v12a1.900 1.900 0 0 0 2.900 1.600l9.700-6a1.900 1.900 0 0 0 0-3.200l-9.700-6A1.900 1.900 0 0 0 5 4Z" />),
  pause: solid(<><rect x="4" y="2.500" width="4.500" height="15" rx="1.800" /><rect x="11.500" y="2.500" width="4.500" height="15" rx="1.800" /></>),
  tune: solid(<><path d="M2.500 6h15M2.500 14h15" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" /><circle cx="12.500" cy="6" r="3.600" /><circle cx="7.500" cy="14" r="3.600" /></>),
  tiles: solid(<><rect x="1.500" y="2" width="17" height="7.500" rx="2.400" /><rect x="1.500" y="11.500" width="7.500" height="6.500" rx="2.200" /><rect x="11" y="11.500" width="7.500" height="6.500" rx="2.200" /></>),
  list: solid(<path d="M8.300 4.500h8.200M8.300 10h8.200M8.300 15.500h8.200M3.500 4.500h.01M3.500 10h.01M3.500 15.500h.01" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />),
  link: solid(<path d="M8.300 11.700a3.500 3.500 0 0 0 5 0l3-3a3.500 3.500 0 0 0-5-5l-1 1M11.700 8.300a3.500 3.500 0 0 0-5 0l-3 3a3.500 3.500 0 0 0 5 5l1-1" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" />),
  bin: solid(<><path d="M8 1.500h4a2 2 0 0 1 2 2V4h2.700a1.300 1.300 0 0 1 0 2.600H3.300a1.300 1.300 0 0 1 0-2.600H6v-.5a2 2 0 0 1 2-2Z" /><path d="M4.200 8h11.600l-.7 7.700a3 3 0 0 1-3 2.800H7.900a3 3 0 0 1-3-2.800Z" /></>, <path d="M8.400 11v4M11.600 11v4" />),
  slides: solid(<><rect x="1.500" y="2" width="17" height="11.500" rx="3" /><path d="M6 17.700 10 14.500l4 3.200" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" strokeLinejoin="round" /></>, <path d="M5.500 6h6M5.500 9.500h3.500" />),
  compare: solid(<><path d="M5 2.500h3.500v15H5A3.500 3.500 0 0 1 1.500 14V6A3.500 3.500 0 0 1 5 2.500Z" /><path d="M12.300 3.700H15A2.300 2.300 0 0 1 17.300 6v8a2.300 2.300 0 0 1-2.300 2.300h-2.700" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" /></>),
  attach: solid(<path d="m16 9.300-6.200 6.200a3.700 3.700 0 0 1-5.300-5.300L10.800 3.900a2.600 2.600 0 0 1 3.700 3.700l-6 6a1.300 1.300 0 0 1-1.900-1.900l5.200-5.200" fill="none" stroke="currentColor" strokeWidth="2.300" strokeLinecap="round" strokeLinejoin="round" />),
  upload: solid(stroke("M10 12.200V3.600M5.400 7.600 10 3l4.600 4.600M3.500 17h13")),
  bold: solid(<path d="M6.200 2h5.300a4.300 4.300 0 0 1 3 7.400A4.500 4.500 0 0 1 12.300 18H6.200A2.200 2.200 0 0 1 4 15.800V4.200A2.200 2.200 0 0 1 6.200 2Z" />, <path d="M8 6.400h2.800M8 13h3.600" />),
  italic: solid(stroke("M9 3.500h5.500M5.500 16.500H11M11.750 3.500l-3.500 13")),
  heading: solid(stroke("M4.750 3.750v12.500M15.250 3.750v12.500M5 10h10")),
  history: solid(<><path d="M4.600 6.300A6.800 6.800 0 1 1 3.500 12.200M10.300 7.200V10.500l2.100 1.300" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /><path d="M1.700 2.500a.8.800 0 0 1 1.400-.5l4.700 4.600a.8.800 0 0 1-.6 1.400H2.500a.8.800 0 0 1-.8-.8Z" /></>),
  note: solid(<path d="M5.500 2h9A3.500 3.500 0 0 1 18 5.500V11h-3.500A3.500 3.500 0 0 0 11 14.500V18H5.500A3.500 3.500 0 0 1 2 14.500v-9A3.500 3.500 0 0 1 5.500 2ZM12.800 17.300v-2.500a2 2 0 0 1 2-2h2.500Z" />, <path d="M6 6.700h8M6 10.500h3.500" />),
  shorter: solid(stroke("M3.500 4.500h13M3.500 10h7.500M3.500 15.500h2")),
  moon: solid(<path d="M17.900 12.100A8.300 8.300 0 1 1 7.900 2.100a.8.8 0 0 1 .9 1.100 6.300 6.300 0 0 0 8 8 .8.8 0 0 1 1.100.9Z" />),
  print: solid(<><path d="M5.500 5.200V3A1.500 1.500 0 0 1 7 1.500h6A1.500 1.500 0 0 1 14.500 3v2.200Z" /><path d="M4.500 6.700h11a3 3 0 0 1 3 3v2.800A2.500 2.500 0 0 1 16 15h-.5v-3.500h-11V15H4a2.500 2.500 0 0 1-2.500-2.500V9.700a3 3 0 0 1 3-3Z" /><rect x="6" y="13" width="8" height="5.500" rx="1.200" /></>),
  less: solid(stroke("M4 10h12")),
  unseen: solid(<><path d="M1.5 6.3C3.4 9 6.2 10.5 10 10.5S16.6 9 18.5 6.3c.6 2-2.9 7.2-8.5 7.2S.9 8.3 1.5 6.3Z" />{stroke("M10 13v3.2M5.2 11.8l-1.4 2.7M14.8 11.8l1.4 2.7")}</>),
  calendar: solid(<path d="M5.7 1.5a1.2 1.2 0 0 1 1.2 1.2V3h6.2v-.3a1.2 1.2 0 0 1 2.4 0v.4A3.5 3.5 0 0 1 18 6.5V15a3.5 3.5 0 0 1-3.5 3.5h-9A3.5 3.5 0 0 1 2 15V6.5a3.5 3.5 0 0 1 2.5-3.4v-.4a1.2 1.2 0 0 1 1.2-1.2Z" />, <path d="M2 8.2h16M6.5 12.3h3" />),
  plant: solid(<><path d="M10.900 10.300c-.2-4.700 2.600-7.700 7-7.900.4 0 .7.300.7.700.1 4.600-2.900 7.400-7.700 7.200ZM8.700 13.300C4.500 13.500 1.700 11 1.500 7.100c0-.400.300-.700.700-.700 4.100 0 6.700 2.700 6.500 6.900Z" /><path d="M10 11.500V17" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" /></>),
  water: solid(<path d="M9.300 1.900a.9.900 0 0 1 1.400 0c2.800 3.300 5.400 6.200 5.400 9.900a6.100 6.100 0 0 1-12.200 0c0-3.700 2.600-6.600 5.400-9.900Z" />),
  place: solid(<path d="M10 1.300a6.900 6.900 0 0 0-6.900 6.900c0 3.500 2.600 6.900 6 10.200a1.300 1.300 0 0 0 1.800 0c3.400-3.300 6-6.700 6-10.200A6.900 6.900 0 0 0 10 1.300Z" />, <circle cx="10" cy="8.200" r="1.700" fill="#000" />),
  clock: solid(<circle cx="10" cy="10" r="8.500" />, <path d="M10 5.300V10l3.200 2" />),
  phone: solid(<rect x="4.700" y="1.500" width="10.600" height="17" rx="3" />, <path d="M8.900 15.200h2.200" />),
  mail: solid(<rect x="1.500" y="3.200" width="17" height="13.600" rx="3.200" />, <path d="m4.200 6.700 5.800 4.500 5.800-4.500" />),
  mention: solid(<circle cx="10" cy="10" r="8.500" />, <><circle cx="9.700" cy="10" r="2.500" /><path d="M12.300 7.400v3.300a1.750 1.750 0 0 0 3.300 0V10A5.700 5.700 0 1 0 13 14.800" /></>),
  agent: solid(<><rect x="2" y="5.300" width="16" height="13" rx="3.800" /><rect x="8.700" y="1.500" width="2.600" height="5" rx="1.300" /></>, <path d="M7 11v1.800M13 11v1.800" />),
  question: solid(<circle cx="10" cy="10" r="8.500" />, <path d="M7.600 7.900a2.400 2.400 0 1 1 3.800 2c-.9.600-1.400 1.100-1.400 1.900M10 14.600h.01" />),
  see: solid(<path d="M.9 10C3 5.800 6 3.600 10 3.600s7 2.200 9.100 6.400c-2.100 4.200-5.100 6.400-9.100 6.400S3 14.200.9 10Z" />, <circle cx="10" cy="10" r="2.700" />),
  move: solid(stroke("M2.500 10h9M7.700 5.800l4.200 4.200-4.200 4.200M17.300 3.800v12.400")),
  air: solid(<path d="M2.300 7.800h8.500a2.700 2.700 0 1 0-2.600-3.400M2.300 12h12.200a2.700 2.700 0 1 1-2.600 3.400M2.300 16.200h4.200" fill="none" stroke="currentColor" strokeWidth="2.500" strokeLinecap="round" strokeLinejoin="round" />),
  call: solid(<path d="M6.600 3H4.700A1.800 1.800 0 0 0 2.900 5c.500 6.400 5.700 11.600 12.100 12.100a1.800 1.800 0 0 0 2-1.800v-1.900a1.300 1.300 0 0 0-1-1.300l-2.500-.600a1.300 1.300 0 0 0-1.300.400l-.900 1.100a10.500 10.500 0 0 1-4.300-4.300l1.100-.900a1.300 1.300 0 0 0 .400-1.300L7.900 4A1.300 1.300 0 0 0 6.600 3Z" stroke="currentColor" strokeWidth="1.900" strokeLinejoin="round" />),
  flower: solid(<><path d="M10 13.300c-3.700 0-6.200-2.300-6.200-5.700V3.400c0-.700.800-1.100 1.300-.600l2.200 1.900 1.900-2.600a1 1 0 0 1 1.600 0l1.900 2.600 2.200-1.900c.500-.500 1.300-.100 1.300.600v4.200c0 3.400-2.500 5.700-6.200 5.700Z" /><path d="M10 13.500V17.300" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" /></>),
  equals: solid(stroke("M4 6.800h12M4 13.200h12")),
}
export const solids: IconSet = { icons, parts: { globe: cutGlobe("M10 1.5A8.5 8.5 0 0 1 10 18.5A8.5 8.5 0 0 1 10 1.5Z", 1.5) } }
