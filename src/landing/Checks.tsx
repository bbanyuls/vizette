import { ArrowCounterClockwise, CheckCircle, Warning } from '@phosphor-icons/react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { runChecks } from '../chart/checks'
import { parseText } from '../chart/data'
import { newSpec } from '../chart/themes'
import type { Spec } from '../chart/types'
import { SAMPLE_SOURCE } from '../samples'
import { Art } from '../picture/Art'
import { colorIn, edgeThrough, linesOf } from '../picture/lines'
import type { Lines } from '../picture/paint'
import { shades } from '../picture/shades'
import { Sheet } from './Sheet'

/** The place of this section's color in the palette. */
const COLOR = 2
const base = newSpec(), make = (over: Partial<Spec>) => newSpec({ source: SAMPLE_SOURCE, alt: 'Sample', ...over, style: { ...base.style, palette: [...base.style.palette.slice(COLOR), ...base.style.palette.slice(0, COLOR)] } })
const CHARTS: { spec: Spec; after: string }[] = [
  { after: 'The rise was six points, from 43% to 49%.', spec: make({ type: 'column', title: 'Trust in the council keeps growing', description: 'People who trust the council', values: { ...base.values, min: '40' }, format: { ...base.format, suffix: '%' }, table: parseText('Year,Trust\n2022,43\n2023,44\n2024,46\n2025,49') }) },
  { after: 'The festival took 510 in 2025, not 1,020.', spec: make({ type: 'column-stacked', title: 'The festival earns more every year', description: 'Income, thousands of euros', table: parseText('Year,Tickets,Food,Total\n2022,310,120,430\n2023,335,131,466\n2024,352,140,492\n2025,361,149,510') }) },
  { after: 'That is 22% of the workforce there, not half of everyone out of work.', spec: make({ type: 'donut', title: 'Unemployment is highest in the South', description: 'Unemployment rate', format: { ...base.format, suffix: '%' }, table: parseText('Region,Unemployment rate\nSouth,22\nIslands,9\nCentre,7\nNorth,6') }) },
]

/** Charts that mislead on purpose, on one picture. A single line of light goes through all of them, and follows each fix. */
export function Checks() {
  const [specs, setSpecs] = useState(CHARTS.map((c) => c.spec)), band = useRef<HTMLDivElement>(null), sheets = useRef<HTMLElement[]>([]), [drawn, setDrawn] = useState(0)
  const onDrawn = useMemo(() => CHARTS.map((_, i) => (el: HTMLElement) => { sheets.current[i] = el; setDrawn((n) => n + 1) }), [])
  const lines = useMemo(() => { const own = linesOf(specs[0]), way = band.current && sheets.current.length === CHARTS.length && edgeThrough(specs.map((spec, i) => ({ spec, sheet: sheets.current[i] })), band.current.getBoundingClientRect()); return way ? ([way, own[1], own[2]] as Lines) : null }, [drawn])
  const colors = useMemo(() => shades(colorIn(CHARTS[0].spec)), []), put = useCallback((i: number, spec: Spec) => setSpecs((all) => all.map((s, k) => (k === i ? spec : s))), [])
  return (
    <div className="strip">
      <div className="cases" ref={band}>
        {lines && <Art lines={lines} colors={colors} seed={3.1} />}
        {CHARTS.map(({ spec: first, after }, i) => {
          const spec = specs[i], fixed = spec !== first, found = runChecks(first).find((c) => c.fix)!
          return (
            <article key={after}>
              <Sheet spec={spec} onDrawn={onDrawn[i]} height={(w) => Math.max(330, Math.min(500, w * 0.92))} />
              <div className="advice" data-fixed={fixed || undefined} role="status">
                {fixed ? <CheckCircle weight="fill" /> : <Warning weight="fill" />}
                <p>{fixed ? after : found.text}</p>
                <button className="press small" onClick={() => put(i, fixed ? first : found.fix!.apply(spec))}>{fixed ? <><ArrowCounterClockwise />Put it back</> : found.fix!.label}</button>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
