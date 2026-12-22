/** Whoever asked for less motion gets none, and so does what is held still. */
export const less = (el: Element) => !!el.closest("[data-still]") || matchMedia("(prefers-reduced-motion: reduce)").matches

const MS = 440, mix = (a: number, b: number, k: number) => a + (b - a) * k
const ease = (t: number) => 1 - (1 - t) ** 3
const spots = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-lands="${CSS.escape(id)}"]`)]

/**
 * The card you chose is pulled out of the drawer: its picture goes to its place on the page that opens. That place has
 * `data-lands` with the id of the thing. Ask before the page changes, and call what comes back after. Without such a
 * place on the new page nothing flies.
 */
export function pull(from: Element | null | undefined, id: string) {
  const a = from?.getBoundingClientRect()
  if (!a?.width || less(from!)) return () => {}
  const before = new Set(spots(id))
  return () => {
    const since = performance.now()
    let to: HTMLElement | undefined, box: HTMLElement | undefined, start = 0
    const end = () => { box?.remove(); if (to) to.style.opacity = ""; (from as HTMLElement).style.opacity = "" }
    const step = () => {
      const now = performance.now()
      if (!to) {
        to = spots(id).find((e) => !before.has(e))
        if (!to) { if (now - since < 700) requestAnimationFrame(step); return }
        const b = to.getBoundingClientRect(), copy = to.cloneNode(true) as HTMLElement
        if (!b.width || b.bottom < 0 || b.top > innerHeight) return
        box = document.createElement("div"); box.popover = "manual"; box.inert = true; box.ariaHidden = "true"; box.dataset.pulled = ""
        box.style.cssText = `position:fixed;inset:auto;left:0;top:0;margin:0;border:0;padding:0;background:none;color:inherit;overflow:visible;pointer-events:none;transform-origin:0 0;width:${b.width}px;height:${b.height}px`
        copy.removeAttribute("data-lands"); copy.style.cssText += ";width:100%;height:100%;margin:0"
        // Beside its place, so it has the same colours, and above everything, so nothing cuts it off.
        box.append(copy); to.parentElement!.append(box); box.showPopover(); to.style.opacity = "0"; (from as HTMLElement).style.opacity = "0"; start = now
      }
      if (!to.isConnected) return end()
      // First it comes up out of the drawer, then across. Where it is going may still move, so that is asked each time.
      const b = to.getBoundingClientRect(), t = Math.min(1, (now - start) / MS), k = ease(t), up = Math.sin(Math.PI * t), s = mix(a.width / b.width, 1, k)
      box!.style.transform = `translate(${mix(a.left, b.left, t * t * (3 - 2 * t)).toFixed(2)}px,${(mix(a.top, b.top, k) - up * 10).toFixed(2)}px) rotate(${(-5 * up * (1 - t)).toFixed(2)}deg) scale(${s.toFixed(4)})`
      box!.style.filter = up > 0.01 ? `drop-shadow(0 ${(up * 8).toFixed(1)}px ${(up * 9).toFixed(1)}px rgb(20 14 8/${(up * 0.28).toFixed(3)}))` : ""
      if (t < 1) requestAnimationFrame(step); else end()
    }
    requestAnimationFrame(step)
  }
}
