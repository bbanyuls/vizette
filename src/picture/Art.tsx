import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Spec } from '../chart/types'
import { edgeOf, linesOf } from './lines'
import { paint, plain, type Lines, type Scene } from './paint'
import type { Lab } from './shades'

/** The lines of a chart to paint behind its sheet, which tells where they are each time it is drawn. A sheet that `stays` is not moved to the middle. */
export function useLines(spec: Spec, front?: string, stays = false) {
  const [sheet, setSheet] = useState<{ el: HTMLElement } | null>(null), onDrawn = useCallback((el: HTMLElement) => setSheet({ el }), [])
  const lines = useMemo(() => {
    const own = linesOf(spec, front), tile = sheet?.el.closest('.tile'), on = tile?.getBoundingClientRect(), way = on && edgeOf(spec, sheet!.el, on, front, stays ? sheet!.el.getBoundingClientRect().x - on.x : undefined)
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
