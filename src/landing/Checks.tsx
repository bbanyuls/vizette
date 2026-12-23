import { ArrowCounterClockwise, CheckCircle, Warning } from '@phosphor-icons/react'
import { useState } from 'react'
import { runChecks } from '../chart/checks'
import { parseText } from '../chart/data'
import { newSpec } from '../chart/themes'
import type { Spec } from '../chart/types'
import { SAMPLE_SOURCE } from '../samples'
import { Sheet } from './Sheet'

const base = newSpec(), make = (over: Partial<Spec>) => newSpec({ source: SAMPLE_SOURCE, alt: 'Sample', ...over })
const CHARTS: { spec: Spec; after: string }[] = [
  { after: 'The rise was six points, from 43% to 49%.', spec: make({ type: 'column', title: 'Trust in the council keeps growing', description: 'People who trust the council', values: { ...base.values, min: '40' }, format: { ...base.format, suffix: '%' }, table: parseText('Year,Trust\n2022,43\n2023,44\n2024,46\n2025,49') }) },
  { after: 'The festival took 510 in 2025, not 1,020.', spec: make({ type: 'column-stacked', title: 'The festival earns more every year', description: 'Income, thousands of euros', table: parseText('Year,Tickets,Food,Total\n2022,310,120,430\n2023,335,131,466\n2024,352,140,492\n2025,361,149,510') }) },
  { after: 'Rent comes first, and the order can be read.', spec: make({ type: 'donut', title: 'Where the money of a household goes', description: 'Share of spending', format: { ...base.format, suffix: '%' }, table: parseText('Item,Share\nRent,24\nFood,17\nTransport,13\nLeisure,11\nEnergy,10\nClothes,8\nHealth,7\nSchool,6\nPhone,4') }) },
]

/** Charts that mislead on purpose. Each keeps its fix while another one is looked at. */
export function Checks() {
  const [on, setOn] = useState(0), [specs, setSpecs] = useState(CHARTS.map((c) => c.spec)), spec = specs[on], first = CHARTS[on].spec, fixed = spec !== first, found = runChecks(first).find((c) => c.fix)!
  return (
    <>
      <div className="claims" role="group" aria-label="Chart">{CHARTS.map((c, i) => <button key={c.after} aria-pressed={i === on} data-fixed={specs[i] !== c.spec || undefined} onClick={() => setOn(i)}>{specs[i] === c.spec ? <Warning weight="fill" /> : <CheckCircle weight="fill" />}{c.spec.title}</button>)}</div>
      <div className="case">
        <Sheet spec={spec} height={(w) => Math.max(340, Math.min(480, w * 0.62))} />
        <div className="advice" data-fixed={fixed || undefined} role="status">
          {fixed ? <CheckCircle weight="fill" /> : <Warning weight="fill" />}
          <p>{fixed ? CHARTS[on].after : found.text}</p>
          <button className="press small" onClick={() => setSpecs((all) => all.map((s, i) => (i === on ? (fixed ? first : found.fix!.apply(s)) : s)))}>{fixed ? <><ArrowCounterClockwise />Put it back</> : found.fix!.label}</button>
        </div>
      </div>
    </>
  )
}
