import { arrowWay, type Box } from '../chart/render'
import type { Note, Spec } from '../chart/types'

/** What stands on the sheet, in its own units: words, filled marks, and points along the lines. */
function taken(svg: SVGSVGElement, skip: string): { words: Box[]; marks: Box[]; dots: [number, number][] } {
  const on = svg.getBoundingClientRect(), k = svg.viewBox.baseVal.width / on.width
  const words: Box[] = [], marks: Box[] = [], dots: [number, number][] = []
  const box = (el: Element): Box => { const r = el.getBoundingClientRect(); return [(r.left - on.left) * k, (r.top - on.top) * k, (r.right - on.left) * k, (r.bottom - on.top) * k] }
  for (const el of svg.querySelectorAll<SVGGraphicsElement>('text, path, circle, rect, line')) {
    const id = el.closest('[data-part]')?.getAttribute('data-part') ?? ''
    // The sheet itself and the areas that catch the pointer are not in the way, and neither is the grid.
    if (id === skip || el.closest('clipPath, defs') || el.getAttribute('fill') === 'transparent' || (!id && el.tagName !== 'text')) continue
    if (el.tagName === 'text') { if (el.textContent) words.push(box(el)); continue }
    if (!/^(series:|marks|note:|band:|ref:)/.test(id)) continue
    if (el instanceof SVGPathElement && el.getAttribute('fill') === 'none') {
      const long = el.getTotalLength(), n = Math.min(160, Math.ceil(long / 8))
      for (let i = 0; i <= n; i++) { const p = el.getPointAtLength((long * i) / n); dots.push([p.x, p.y]) }
    } else marks.push(box(el))
  }
  return { words, marks: marks.length > 600 ? [] : marks, dots }
}

/**
 * A free spot for a note near what it is about: clear of words, marks and lines, with an arrow that
 * crosses no words. Null when the chart is not on the screen.
 */
export function clearSpot(spec: Spec, note: Note, to: { x: number; y: number } | null, keep = false): { x: number; y: number } | null {
  const svg = document.querySelector<SVGSVGElement>('.paper-svg svg')
  if (!svg?.viewBox.baseVal.width || !svg.getBoundingClientRect().width) return null
  const { width: W, height: H } = spec, fs = spec.style.textSize
  // A note that is not written yet will be longer than what it says now.
  const said = note.text || 'What there is to say about it'.padEnd(48)
  const wide = Math.min(W * note.wide, said.length * fs * 0.56), tall = Math.max(1, Math.ceil((said.length * fs * 0.56) / (W * note.wide))) * fs * 1.3
  const { words, marks, dots } = taken(svg, 'note:' + note.id), aim: [number, number] = to ? [to.x * W, to.y * H] : [W / 2, H / 2]
  const share = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
  const cost = (x: number, y: number) => {
    // A note stands on the baseline of its first line.
    const own: Box = [x - 6, y - fs - 4, x + wide + 6, y - fs + tall + 6]
    let sum = words.reduce((a, b) => a + share(own, b), 0) * 3 + marks.reduce((a, b) => a + share(own, b), 0) + dots.filter(([a, b]) => a > own[0] && a < own[2] && b > own[1] && b < own[3]).length * fs * fs * 6
    if (!to) return sum + Math.hypot(x + wide / 2 - aim[0], y - aim[1]) * 0.5
    const way = arrowWay(own, aim, note.to?.bend ?? true)
    if (!way) return sum + fs * fs * 40
    const far = Math.hypot(aim[0] - way.x0, aim[1] - way.y0)
    if (far < fs * 2.2) sum += (fs * 2.2 - far) * fs * 4
    // Up to the head of the arrow, which may touch the label of the value it points at.
    for (let i = 1; i < 24; i++) {
      const t = i / 24, u = 1 - t, a = u * u * way.x0 + 2 * u * t * way.cx + t * t * aim[0], b = u * u * way.y0 + 2 * u * t * way.cy + t * t * aim[1]
      const on = (q: Box) => a > q[0] - 2 && a < q[2] + 2 && b > q[1] && b < q[3]
      if (Math.hypot(aim[0] - a, aim[1] - b) > 4 && words.some(on)) sum += fs * fs * 6
      if (marks.some(on)) sum += fs * fs
      // The line the arrow points at is met at its head. Any other line on the way is crossed.
      if (Math.hypot(aim[0] - a, aim[1] - b) > fs && dots.some(([p, q]) => Math.hypot(p - a, q - b) < 5)) sum += fs * fs * 2
    }
    return sum + far * fs * 0.8
  }
  const now = cost(note.x * W, note.y * H), top = Math.max(fs * 2, H * 0.14)
  let best = { x: note.x * W, y: note.y * H, cost: now }
  for (let i = 0; i <= 28; i++) for (let j = 0; j <= 24; j++) {
    const x = 8 + ((W - wide - 16) * i) / 28, y = top + ((H - top - tall - 8) * j) / 24, c = cost(x, y)
    if (c < best.cost) best = { x, y, cost: c }
  }
  // A place chosen by hand stays unless the new one is much clearer.
  return keep && now - best.cost < fs * fs * 6 ? null : { x: best.x / W, y: best.y / H }
}
