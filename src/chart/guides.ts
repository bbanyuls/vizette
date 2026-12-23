import type { Spec } from './types'

/**
 * Holds a note to the lines people line things up by: the margins and the middle of the sheet, and the
 * other notes. `box` is where its words stand, measured from its anchor. All in units of the sheet.
 */
export function guided(to: { x: number; y: number }, box: { left: number; width: number }, others: { x: number; y: number }[], s: Pick<Spec, 'width' | 'height' | 'style'>, reach: number): { x: number; y: number; at: { x?: number; y?: number } } {
  const { padding } = s.style, start = to.x + box.left, at: { x?: number; y?: number } = {}
  let { x, y } = to, best = reach
  const hold = (own: number, line: number) => { const off = line - own; if (Math.abs(off) < best) { best = Math.abs(off); x = to.x + off; at.x = line } }
  hold(start, padding)
  hold(start + box.width, s.width - padding)
  hold(start + box.width / 2, s.width / 2)
  for (const n of others) hold(to.x, n.x)
  best = reach
  for (const n of others) if (Math.abs(n.y - to.y) < best) { best = Math.abs(n.y - to.y); y = n.y; at.y = n.y }
  return { x, y, at }
}
