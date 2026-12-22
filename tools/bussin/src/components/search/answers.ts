// Sums, units and dates, worked out here. Nothing is looked up, so there are no prices and no exchange rates.
export type Answer = { /** What was asked, tidied up. */ asked: string; /** The answer, large. */ says: string; note?: string; /** What Copy takes. */ copy: string; is: "sum" | "unit" | "date" }

const round = (n: number) => { const a = Math.abs(n); return a >= 1e15 || (a && a < 1e-6) ? n.toPrecision(6) : new Intl.NumberFormat("en", { maximumFractionDigits: a >= 1000 ? 2 : a >= 1 ? 4 : 6 }).format(n) }
const num = (s: string) => parseFloat(s.replace(/,(?=\d{3}(\D|$))/g, "").replace(",", "."))

/** A sum, read by hand. What is typed is never run as code. */
function sum(q: string): Answer | null {
  const s = q.toLowerCase().replace(/=\s*$/, "").replace(/[×·]/g, "*").replace(/(\d)\s*x\s*(?=[\d(])/g, "$1*").replace(/÷/g, "/").replace(/[−–]/g, "-").replace(/(\d)\s*%\s*of\b/g, "$1%*").replace(/\bplus\b/g, "+").replace(/\bminus\b/g, "-").replace(/\btimes\b/g, "*").trim()
  if (!/\d/.test(s) || /[^\d\s.,+\-*/^()%]/.test(s) || !/\d\s*%?\s*\)*\s*[+\-*/^]\s*\(*\s*-?[\d.(]/.test(s) || /^\d{1,4}([-/.])\d{1,2}\1\d{1,4}$/.test(s)) return null
  const t = s.match(/\d[\d,]*(?:\.\d+)?|\.\d+|[+\-*/^()%]/g) ?? []
  let i = 0
  const bad = () => { throw new Error() }
  const one = (): number => {
    const x = t[i++]
    let v: number
    if (x === "-") return -power()
    if (x === "(") { v = plus(); if (t[i++] !== ")") bad() } else if (x && /^[\d.]/.test(x)) v = num(x); else return bad() as never
    while (t[i] === "%") { v /= 100; i++ }
    return v
  }
  const power = (): number => { const a = one(); if (t[i] !== "^") return a; i++; return a ** power() }
  const times = (): number => { let a = power(); while (t[i] === "*" || t[i] === "/") a = t[i++] === "*" ? a * power() : a / power(); return a }
  const plus = (): number => {
    let a = times()
    while (t[i] === "+" || t[i] === "-") { const add = t[i++] === "+", from = i, b = times(); /* 80 + 15% is 15% of the 80. */ const part = i - from === 2 && t[i - 1] === "%" ? a * b : b; a = add ? a + part : a - part }
    return a
  }
  try {
    const v = plus()
    if (i < t.length || !Number.isFinite(v)) return null
    const tidy = +v.toPrecision(13)
    return { is: "sum", asked: q.replace(/=\s*$/, "").trim(), says: round(tidy), copy: `${tidy}` }
  } catch { return null }
}

type Unit = { of: string; /** One of these in the first of its kind. */ is: number; name: string; as: string[]; then: string }
const UNITS: Unit[] = [
  { of: "length", is: 1, name: "m", as: ["m", "metre", "metres", "meter", "meters"], then: "ft" }, { of: "length", is: 0.01, name: "cm", as: ["cm", "centimetres", "centimeters"], then: "in" }, { of: "length", is: 0.001, name: "mm", as: ["mm"], then: "in" }, { of: "length", is: 1000, name: "km", as: ["km", "kilometres", "kilometers"], then: "mi" },
  { of: "length", is: 0.3048, name: "ft", as: ["ft", "foot", "feet"], then: "m" }, { of: "length", is: 0.0254, name: "in", as: ["in", "inch", "inches", "″"], then: "cm" }, { of: "length", is: 1609.344, name: "mi", as: ["mi", "mile", "miles"], then: "km" },
  { of: "weight", is: 1, name: "g", as: ["g", "gram", "grams"], then: "oz" }, { of: "weight", is: 1000, name: "kg", as: ["kg", "kilo", "kilos"], then: "lb" }, { of: "weight", is: 28.349523125, name: "oz", as: ["oz", "ounce", "ounces"], then: "g" }, { of: "weight", is: 453.59237, name: "lb", as: ["lb", "lbs", "pound", "pounds"], then: "kg" },
  { of: "volume", is: 1, name: "l", as: ["l", "litre", "litres", "liter", "liters"], then: "gal" }, { of: "volume", is: 0.001, name: "ml", as: ["ml"], then: "l" }, { of: "volume", is: 3.785411784, name: "gal", as: ["gal", "gallon", "gallons"], then: "l" },
  { of: "area", is: 1, name: "m²", as: ["m2", "m²", "sqm"], then: "ft²" }, { of: "area", is: 10000, name: "ha", as: ["ha", "hectare", "hectares"], then: "acres" }, { of: "area", is: 4046.8564224, name: "acres", as: ["acre", "acres"], then: "ha" }, { of: "area", is: 0.09290304, name: "ft²", as: ["ft2", "ft²", "sqft"], then: "m²" },
  { of: "time", is: 1, name: "min", as: ["min", "mins", "minute", "minutes"], then: "h" }, { of: "time", is: 60, name: "h", as: ["h", "hour", "hours"], then: "min" }, { of: "time", is: 1440, name: "days", as: ["day", "days"], then: "h" },
]
const deg = (s: string) => ({ "°c": "C", c: "C", celsius: "C", "°f": "F", f: "F", fahrenheit: "F" })[s]
function unit(q: string): Answer | null {
  const m = /^(-?\d[\d.,]*)\s*([a-z°²″]+2?)(?:\s*(?:in|to|as|=)\s*([a-z°²″]+2?)\s*\??)?$/i.exec(q.trim())
  if (!m) return null
  const v = num(m[1]), a = m[2].toLowerCase(), b = m[3]?.toLowerCase(), hot = deg(a), cold = b ? deg(b) : hot === "C" ? "F" : "C"
  if (hot && cold && hot !== cold && (b || a.length > 1)) { const r = hot === "C" ? v * 1.8 + 32 : (v - 32) / 1.8, says = `${round(Math.round(r * 10) / 10)} °${cold}`; return { is: "unit", asked: `${round(v)} °${hot}`, says, copy: says } }
  const from = UNITS.find((u) => u.as.includes(a)), to = UNITS.find((u) => (b ? u.as.includes(b) : u.name === from?.then))
  if (!from || !to || from === to || from.of !== to.of || (!b && from.of === "time")) return null
  const says = `${round(+((v * from.is) / to.is).toPrecision(v * from.is / to.is >= 1000 ? 8 : 5))} ${to.name}`
  return { is: "unit", asked: `${round(v)} ${from.name}`, says, copy: says }
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"], DAY = 864e5
const say = (d: Date) => new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d)
const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
/** Days between two dates, whatever the clocks did in between. */
const apart = (a: Date, b: Date) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY)
const far = (n: number) => (n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : n > 0 ? `In ${n} days` : `${-n} days ago`)
/** A day someone wrote: "24 dec", "dec 24 2027", "2026-12-24", "friday", "christmas". */
function dayOf(s: string, now: Date): Date | null {
  const w = s.trim().replace(/^(on|the|next)\s+/, "").replace(/(\d)(st|nd|rd|th)\b/, "$1"), today = start(now)
  if (w === "today") return today
  if (w === "tomorrow") return new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  if (w === "christmas") return dayOf("25 december", now)
  if (/^new year('s)?( day)?$/.test(w)) return dayOf("1 january", now)
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(w), wd = w.length > 2 ? DAYS.findIndex((d) => d.startsWith(w)) : -1
  if (iso) { const d = new Date(+iso[1], +iso[2] - 1, +iso[3]); return d.getMonth() === +iso[2] - 1 ? d : null }
  if (wd >= 0) return new Date(today.getFullYear(), today.getMonth(), today.getDate() + (((wd - today.getDay() + 7) % 7) || 7))
  const m = /^(?:(\d{1,2})\s+([a-z]{3,})|([a-z]{3,})\s+(\d{1,2}))(?:,?\s+(\d{4}))?$/.exec(w), month = m ? MONTHS.findIndex((x) => x.startsWith(m[2] ?? m[3])) : -1
  if (!m || month < 0) return null
  const day = +(m[1] ?? m[4])
  let d = new Date(m[5] ? +m[5] : today.getFullYear(), month, day)
  if (d.getMonth() !== month) return null
  if (!m[5] && d < today) d = new Date(today.getFullYear() + 1, month, day)
  return d.getMonth() === month ? d : null
}
function date(q: string, now: Date): Answer | null {
  const s = q.toLowerCase().replace(/[?.!]+$/, "").trim(), rel = /^(?:in\s+)?(\d{1,4})\s+(day|week|month|year)s?(?:\s+(ago|from now))?$/.exec(s), until = /^(?:how\s+(?:many\s+)?(?:long|days)\s+(?:until|till|to)|(?:days\s+)?(?:until|till))\s+(.+)$/.exec(s)
  if (rel && (s.startsWith("in ") || rel[3])) {
    const n = +rel[1] * (rel[3] === "ago" ? -1 : 1), d = start(now), k = rel[2]
    if (k === "day") d.setDate(d.getDate() + n); else if (k === "week") d.setDate(d.getDate() + 7 * n)
    else { const day = d.getDate(); d.setDate(1); if (k === "month") d.setMonth(d.getMonth() + n); else d.setFullYear(d.getFullYear() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())) }
    return { is: "date", asked: q.trim(), says: say(d), note: k === "day" ? undefined : far(apart(now, d)), copy: say(d) }
  }
  if (until) { const d = dayOf(until[1], now); if (!d) return null; const n = apart(now, d); return { is: "date", asked: q.trim(), says: n === 1 ? "1 day" : `${n} days`, note: say(d), copy: `${n}` } }
  // A word alone could be anything's name. A day with a number, or one said to be next, is a date.
  if (!/\d/.test(s) && !/^(next\s|tomorrow$|christmas$)/.test(s)) return null
  const d = dayOf(s, now)
  return d && { is: "date", asked: q.trim(), says: say(d), note: far(apart(now, d)), copy: say(d) }
}

/** What was typed is a question with one right answer: a sum, a unit or a date. */
export const answer = (q: string, now: Date): Answer | null => (q.length > 80 ? null : sum(q) ?? unit(q) ?? date(q, now))
