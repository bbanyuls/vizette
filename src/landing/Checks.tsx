import { useState } from 'react'
import { runChecks } from '../chart/checks'
import { parseText } from '../chart/data'
import { newSpec } from '../chart/themes'
import type { Spec } from '../chart/types'
import { SAMPLE_SOURCE } from '../samples'
import { Sheet } from './Sheet'

const base = newSpec()
const CHARTS: { spec: Spec; after: string }[] = [
  { after: 'The rise was six points, from 43% to 49%.', spec: newSpec({ type: 'column', title: 'Trust in the council has soared', description: 'People who trust the council', source: SAMPLE_SOURCE, alt: 'Trust', values: { ...base.values, min: '40' }, format: { ...base.format, suffix: '%' }, table: parseText('Year,Trust\n2022,43\n2023,44\n2024,46\n2025,49') }) },
  { after: 'The festival took 510 in 2025, not 1,020.', spec: newSpec({ type: 'column-stacked', title: 'The festival earns more every year', description: 'Income, thousands of euros', source: SAMPLE_SOURCE, alt: 'Income', table: parseText('Year,Tickets,Food,Total\n2022,310,120,430\n2023,335,131,466\n2024,352,140,492\n2025,361,149,510') }) },
]

function Case({ first, after }: { first: Spec; after: string }) {
  const [spec, setSpec] = useState(first), found = runChecks(spec).find((c) => c.fix), fixed = spec !== first
  return (
    <div>
      <Sheet spec={spec} height={(w) => Math.max(320, w * 0.68)} />
      <div className="advice" data-fixed={fixed || undefined} role="status">
        <p>{fixed ? after : found?.text}</p>
        <button className="press" onClick={() => setSpec(fixed || !found?.fix ? first : found.fix.apply(spec))}>{fixed ? 'Put it back' : found?.fix?.label}</button>
      </div>
    </div>
  )
}
export const Checks = () => <div className="pair">{CHARTS.map((c) => <Case key={c.after} first={c.spec} after={c.after} />)}</div>
