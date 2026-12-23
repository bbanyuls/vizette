import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { colorOf, drawn } from '../chart/render'
import type { Spec } from '../chart/types'
import { heightOf, paint, plain, POINTS, type Lines, type Scene } from './paint'
import type { Lab } from './shades'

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

/** The way of a line on its sheet, going on over the picture that the sheet lies on. */
function traced(sheet: Element, name: string | null, on: Element): number[] | null {
  const s = sheet.getBoundingClientRect(), o = on.getBoundingClientRect(), side = (o.width - s.width) / 2, up = s.y - o.y
  const points = [...sheet.querySelectorAll(`[data-part${name === null ? '^="series:' : `="${CSS.escape('series:' + name)}`}"] [data-tip]`)].flatMap((el) => {
    const r = el.getBoundingClientRect(), dot = el.tagName === 'circle', y = 1 - (r.y - s.y + up + (dot ? r.height / 2 : 0)) / o.height
    return (dot ? [0.5] : [0.15, 0.85]).map((k) => ({ x: (r.x - s.x + side + r.width * k) / o.width, y }))
  }).sort((a, b) => a.x - b.x)
  if (points.length < 2) return null
  const from = points[0], to = points[points.length - 1], inside = (x: number) => { const i = Math.max(1, points.findIndex((p) => p.x >= x)), a = points[i - 1], b = points[i]; return a.y + ((b.y - a.y) * (x - a.x)) / Math.max(1e-6, b.x - a.x) }
  return Array.from({ length: POINTS }, (_, i) => {
    const x = i / (POINTS - 1), y = x < from.x ? from.y + (from.y - inside(Math.min(to.x, 2 * from.x - x))) * 0.7 : x > to.x ? to.y + (to.y - inside(Math.max(from.x, 2 * to.x - x))) * 0.7 : inside(x)
    return heightOf(Math.min(0.9, Math.max(0.1, y)))
  })
}

/** The lines of a chart to paint behind its sheet, which tells where they are each time it is drawn. */
export function useLines(spec: Spec, front?: string) {
  const [sheet, setSheet] = useState<{ el: HTMLElement } | null>(null), onDrawn = useCallback((el: HTMLElement) => setSheet({ el }), [])
  const lines = useMemo(() => {
    const own = linesOf(spec, front), all = drawn(spec).series, tile = ACROSS.test(spec.type) && sheet?.el.closest('.tile')
    // The columns of a single line are parts of their own.
    const way = tile && all.length > 0 && traced(sheet!.el, all.length === 1 && STEPS.test(spec.type) ? null : (front ?? spec.highlight[0] ?? all[0].name), tile)
    return way ? ([way, own[1], own[2]] as Lines) : own
  }, [spec.table, spec.type, front, sheet])
  return { lines, onDrawn, ready: !!sheet }
}

/** Where the page was pressed last. A new color spreads from there. */
let press = { x: 0, y: 0, at: -1e9 }
addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY, at: performance.now() } }, true)
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const FULL = 9, LASTS = 1100

/** A picture painted from the lines of a chart. It moves to other lines, and other colors spread over it. */
export function Art({ lines, colors, seed = 4.4, rise = false }: { lines: Lines; colors: Lab[]; seed?: number; rise?: boolean }) {
  const el = useRef<HTMLCanvasElement>(null), scene = useRef<Scene | null>(null), moving = useRef(0)
  const show = () => { if (scene.current) paint(el.current!, scene.current) }
  useLayoutEffect(() => {
    const c = el.current!, seen = new ResizeObserver(() => { const k = Math.min(2, devicePixelRatio); c.width = Math.round(c.clientWidth * k); c.height = Math.round(c.clientHeight * k); show() })
    seen.observe(c)
    return () => { seen.disconnect(); cancelAnimationFrame(moving.current) }
  }, [])
  const key = JSON.stringify([lines, colors])
  useLayoutEffect(() => {
    const was = scene.current, box = el.current!.getBoundingClientRect(), told = performance.now() - press.at < 600, wide = box.width / Math.max(1, box.height)
    const at: [number, number] = told ? [(press.x - box.x) / box.width, 1 - (press.y - box.y) / box.height] : [0.5, 0.5]
    cancelAnimationFrame(moving.current)
    const done: Scene = { lines, from: colors, to: colors, at, open: FULL, seed }
    if (still() || (!was && !rise) || box.bottom < 0 || box.top > innerHeight) { scene.current = done; show(); return }
    // At the start the picture rises from a flat line.
    const first = was?.lines ?? (lines.map((l) => l.map(() => 0.3)) as Lines), from = was?.to ?? colors, same = JSON.stringify(from) === JSON.stringify(colors), far = Math.hypot(Math.max(at[0], 1 - at[0]) * wide, Math.max(at[1], 1 - at[1])) + 0.7, began = performance.now()
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, now - began) / LASTS), e = 1 - (1 - k) ** 4
      scene.current = k < 1 ? { ...done, from, open: same ? FULL : far * (1 - (1 - k) ** 2), lines: lines.map((l, i) => l.map((v, j) => first[i][j] + (v - first[i][j]) * e)) as Lines } : done
      show(); if (k < 1) moving.current = requestAnimationFrame(step)
    }
    step(began)
  }, [key])
  return <canvas ref={el} className="art" aria-hidden="true" style={{ background: plain(colors) }} />
}
