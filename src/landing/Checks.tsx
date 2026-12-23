import { ArrowCounterClockwise, CheckCircle, Warning } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { runChecks } from '../chart/checks'
import { parseText } from '../chart/data'
import { newSpec } from '../chart/themes'
import type { Spec } from '../chart/types'
import { SAMPLE_SOURCE } from '../samples'
import { useShown } from './dark'
import { Sheet } from './Sheet'

/** The place of this section's color in the palette. */
const COLOR = 2
const base = newSpec(), make = (over: Partial<Spec>) => newSpec({ source: SAMPLE_SOURCE, alt: 'Sample', ...over, style: { ...base.style, palette: [...base.style.palette.slice(COLOR), ...base.style.palette.slice(0, COLOR)] } })
const TRUST = [43, 44, 46, 49], CUT = 40
const trust = make({ type: 'column', title: 'Trust in the council keeps growing', description: 'People who trust the council', format: { ...base.format, suffix: '%' }, table: parseText('Year,Trust\n' + TRUST.map((n, i) => `${[2022, 2023, 2024, 2025][i]},${n}`).join('\n')) })
const CASES: { spec: Spec; after: string }[] = [
  { after: 'Ticket and food sales totaled €510,000 in 2025.', spec: make({ type: 'column-stacked', title: 'The festival earns more every year', description: 'Income, thousands of euros', table: parseText('Year,Tickets,Food,Total\n2022,310,120,430\n2023,335,131,466\n2024,352,140,492\n2025,361,149,510') }) },
  { after: 'In the South, 22% of the workforce was unemployed.', spec: make({ type: 'donut', title: 'Unemployment is highest in the South', description: 'Unemployment rate', format: { ...base.format, suffix: '%' }, table: parseText('Region,Unemployment rate\nSouth,22\nIslands,9\nCentre,7\nNorth,6') }) },
]

/** All of them are as high as each other where they stand side by side. */
const high = (w: number) => (innerWidth >= 1080 ? Math.max(400, Math.min(560, innerHeight * 0.5)) : Math.max(300, Math.min(440, w * 0.66)))

/** Charts that mislead on purpose. The first one sinks to its true shape, the others are put right at once. */
export function Checks() {
  return <Axis>{CASES.map((c) => <Case key={c.after} {...c} />)}</Axis>
}

/** Columns whose axis starts anywhere between zero and just under the smallest of them. */
function Axis({ children }: { children: ReactNode }) {
  const [from, setFrom] = useState(CUT), moving = useRef(0), spec = { ...trust, values: { ...trust.values, min: from ? String(from) : '' } }, found = runChecks(spec).find((c) => c.id === 'zero')
  const [first, last] = [TRUST[0], TRUST.at(-1)!], drawn = ((last - from) / (first - from)).toFixed(1), real = (last / first).toFixed(1)
  useEffect(() => () => cancelAnimationFrame(moving.current), [])
  const go = (to: number) => {
    cancelAnimationFrame(moving.current)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setFrom(to)
    const start = performance.now(), step = (t: number) => { const k = Math.min(1, Math.max(0, t - start) / 900), e = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; setFrom(k < 1 ? Math.round((from + (to - from) * e) * 10) / 10 : to); if (k < 1) moving.current = requestAnimationFrame(step) }
    moving.current = requestAnimationFrame(step)
  }
  return (
    <>
    <p className="looks-like wrap"><span>The 2025 bar is drawn <b>{drawn} times</b> as tall as the 2022 bar.</span> <span>The actual percentage is <b>{real} times</b> as high.</span></p>
    <div className="cases wrap">
    <article className="axis">
      <Sheet spec={useShown(spec)} height={high} />
      <div className="advice" data-fixed={!found || undefined}>
        {found ? <Warning weight="fill" /> : <CheckCircle weight="fill" />}
        <p role="status">{found ? found.text : 'The rise was six points, from 43% to 49%.'}</p>
        <label>Axis starts at <input type="range" min={0} max={CUT} step={1} value={from} aria-valuetext={`${Math.round(from)}%`} onChange={(e) => { cancelAnimationFrame(moving.current); setFrom(Number(e.target.value)) }} /><output>{Math.round(from)}%</output></label>
        <button className="press small" onClick={() => go(found ? 0 : CUT)}>{found ? found.fix!.label : <><ArrowCounterClockwise />Undo</>}</button>
      </div>
    </article>
    {children}
    </div>
    </>
  )
}

function Case({ spec: first, after }: { spec: Spec; after: string }) {
  const [spec, setSpec] = useState(first), fixed = spec !== first, found = runChecks(first).find((c) => c.fix)!
  return (
    <article>
      <Sheet spec={useShown(spec)} height={high} />
      <div className="advice" data-fixed={fixed || undefined}>
        {fixed ? <CheckCircle weight="fill" /> : <Warning weight="fill" />}
        <p role="status">{fixed ? after : found.text}</p>
        <button className="press small" onClick={() => setSpec(fixed ? first : found.fix!.apply(spec))}>{fixed ? <><ArrowCounterClockwise />Undo</> : found.fix!.label}</button>
      </div>
    </article>
  )
}
