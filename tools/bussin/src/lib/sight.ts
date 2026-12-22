/** The nearest thing around it that scrolls this way, but never the page. */
const scroller = (el: Element, way: "X" | "Y") => {
  for (let x = el.parentElement; x && x !== document.body && x !== document.documentElement; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x)[`overflow${way}`]) && (way === "Y" ? x.scrollHeight > x.clientHeight : x.scrollWidth > x.clientWidth)) return x
}

/**
 * Brings something into sight inside its own list or chat. scrollIntoView also moves the page, and takes it away from
 * someone who has gone on to read something else. Only a person's own press may move the page.
 */
export function reveal(el: Element | null | undefined, { smooth, center }: { smooth?: boolean; /** Sideways, to the middle. */ center?: boolean } = {}) {
  if (!el) return
  const behavior = smooth ? "smooth" : "instant", y = scroller(el, "Y"), x = scroller(el, "X")
  if (y) {
    const a = el.getBoundingClientRect(), b = y.getBoundingClientRect(), s = getComputedStyle(y), top = b.top + y.clientTop + (parseFloat(s.scrollPaddingTop) || 0), end = b.top + y.clientTop + y.clientHeight - (parseFloat(s.scrollPaddingBottom) || 0)
    const by = a.top < top || a.height > end - top ? a.top - top : a.bottom > end ? a.bottom - end : 0
    if (by) y.scrollBy({ top: by, behavior })
  }
  if (x) {
    const a = el.getBoundingClientRect(), b = x.getBoundingClientRect()
    const by = center ? (a.left + a.right - b.left - b.right) / 2 : a.left < b.left ? a.left - b.left : a.right > b.right ? a.right - b.right : 0
    if (by) x.scrollBy({ left: by, behavior })
  }
}
