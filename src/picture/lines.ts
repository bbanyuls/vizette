import { colorOf, drawn, render } from '../chart/render'
import { placed } from '../chart/sizes'
import { sheetScale } from '../chart/themes'
import type { Spec } from '../chart/types'
import { heightOf, POINTS, type Lines } from './paint'
import { lch } from './shades'

/** Types with a value for each place from left to right. The edge of the light goes along those. */
const ACROSS = /^(line|area|column|bump|slope)/, STEPS = /^(column|bar|donut|waffle)/
/** The values of a line as heights from 0 to 1, or as steps when the chart has columns. */
function heights(values: (number | null)[], stepped: boolean, [least, most]: [number, number]) {
  const known = values.filter((v): v is number => v !== null)
  if (!known.length) return Array<number>(POINTS).fill(0.5)
  const low = Math.min(...known), high = Math.max(...known), own = high - low || 1, all = most - least || 1
  // A flat line among steep ones keeps some of its shape.
  const tall = Math.min(1, 0.4 + (0.6 * own) / all), base = (1 - tall) * ((low - least) / Math.max(1e-9, all - own) || 0), y = known.map((v) => base + ((v - low) / own) * tall)
  return Array.from({ length: POINTS }, (_, i) => {
    const t = i / (POINTS - 1), x = Math.min(y.length - 1, Math.max(0, stepped ? t * y.length - 0.5 : t * (y.length - 1))), k = Math.floor(x), f = stepped ? Math.min(1, Math.max(0, (x - k - 0.15) / 0.7)) : x - k
    return y[k] + ((y[k + 1] ?? y[k]) - y[k]) * (f * f * (3 - 2 * f))
  })
}
/** The color that stands out in a chart. */
export function colorIn(spec: Spec) { const all = drawn(spec), lead = spec.highlight[0] ?? all.series[0]?.name; const color = lead && colorOf({ ...spec, highlight: [] }, all, lead); return color && color !== spec.style.muted ? color : spec.style.palette[0] }
/** The lines of a chart to paint, with the one that is asked for in front. */
export function linesOf(spec: Spec, front?: string): Lines {
  const all = drawn(spec).series.filter((s) => s.values.some((v) => v !== null)), lead = all.find((s) => s.name === front) ?? all.find((s) => spec.highlight.includes(s.name)) ?? all[0], rest = all.filter((s) => s !== lead)
  const every = all.flatMap((s) => s.values.filter((v): v is number => v !== null)), ends: [number, number] = [Math.min(...every), Math.max(...every)], of = (s: typeof lead | undefined, stepped = false) => heights(s?.values ?? [], stepped, ends)
  return [of(lead, STEPS.test(spec.type)), rest.length ? of(rest[0]) : of(lead).reverse(), rest.length > 1 ? of(rest[rest.length - 1]) : of(lead)]
}

type Box = Pick<DOMRect, 'y' | 'width' | 'height'>
type Spot = { x: number; y: number }
/** Where the values of a line are on the picture that its sheet lies on, `left` from its side. */
function spots(spec: Spec, sheet: Element, o: Box, left: number, front?: string): Spot[] {
  const all = drawn(spec).series, s = sheet.getBoundingClientRect()
  if (!ACROSS.test(spec.type) || !all.length) return []
  // The columns of a single line are parts of their own.
  const parts = all.length === 1 && STEPS.test(spec.type) ? '^="series:' : `="${CSS.escape('series:' + (front ?? spec.highlight[0] ?? all[0].name))}`
  return [...sheet.querySelectorAll(`[data-part${parts}"] [data-tip]`)].flatMap((el) => {
    const r = el.getBoundingClientRect(), dot = el.tagName === 'circle', y = 1 - (r.y - o.y + (dot ? r.height / 2 : 0)) / o.height
    return (dot ? [0.5] : [0.15, 0.85]).map((k) => ({ x: (r.x - s.x + left + r.width * k) / o.width, y }))
  }).sort((a, b) => a.x - b.x)
}
/** A line through these places, going on over the rest of the picture. */
function through(points: Spot[]): number[] | null {
  if (points.length < 2) return null
  const from = points[0], to = points[points.length - 1], inside = (x: number) => { const i = Math.max(1, points.findIndex((p) => p.x >= x)), a = points[i - 1], b = points[i]; return a.y + ((b.y - a.y) * (x - a.x)) / Math.max(1e-6, b.x - a.x) }
  return Array.from({ length: POINTS }, (_, i) => {
    const x = i / (POINTS - 1), y = x < from.x ? from.y + (from.y - inside(Math.min(to.x, 2 * from.x - x))) * 0.7 : x > to.x ? to.y + (to.y - inside(Math.max(from.x, 2 * to.x - x))) * 0.7 : inside(x)
    return heightOf(Math.min(0.9, Math.max(0.1, y)))
  })
}
/** The way of the line in front, when the chart has one from left to right. Its sheet is in the middle, or on its way there, unless `left` says where it stays. */
export const edgeOf = (spec: Spec, sheet: Element, on: Box, front?: string, left = (on.width - sheet.getBoundingClientRect().width) / 2) => through(spots(spec, sheet, on, left, front))

/** The colors of a chart that a picture can be painted in. Grays make no light. */
export function colorsIn(spec: Spec) {
  const all = drawn(spec), every = [colorIn(spec), ...all.series.map((s) => colorOf({ ...spec, highlight: [] }, all, s.name)), ...spec.style.palette].map((c) => c.toLowerCase())
  return [...new Set(every)].filter((c) => /^#[0-9a-f]{6}$/.test(c) && lch(c)[1] > 0.05).slice(0, 6)
}

/** A chart on a picture of its own lines: the sheet with room around it, where it lies, and what to paint. */
export function onPicture(spec: Spec, { width, height, clear = [0, 0], by = 1 }: { width: number; height: number; clear?: [number, number]; by?: number }) {
  const edge = Math.round(Math.min(width, height) * 0.09), above = Math.max(edge, clear[0]), below = Math.max(edge, clear[1])
  // The sheet is smaller than the picture, but its text is read at the same size.
  const on = { width: width - 2 * edge, height: height - above - below }, own = placed(spec, on.width, on.height, by * Math.min(1.25, sheetScale({ width, height: height - clear[0] - clear[1] }) / sheetScale(on))), host = document.createElement('div')
  host.style.cssText = `position:fixed;left:-9999px;top:0;width:${own.width}px;visibility:hidden`
  host.innerHTML = render(own, { edit: true })
  document.body.append(host)
  const sheet = host.firstElementChild!, lines = linesOf(own), way = edgeOf(own, sheet, { y: sheet.getBoundingClientRect().y - above, width, height })
  host.remove()
  return { spec: own, x: edge, y: above, width, height, lines: (way ? [way, lines[1], lines[2]] : lines) as Lines }
}
export type OnPicture = ReturnType<typeof onPicture>
