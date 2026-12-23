import { useEffect, useMemo, useState } from 'react'
import { THEMES, wear } from '../chart/themes'
import { examples } from '../examples'
import { Sheet } from './Sheet'

/** How wide each one is beside the others in its row, and how high for its width. */
const SHOWN: [title: string, wide: number, high: number][] = [
  ['A whole week of July left the usual range', 6, 0.66], ['Six states changed sides, and four chose the Plains', 6, 0.66],
  ['Strength training helped the slowest most', 4, 0.86], ['Nearly half of all homes now have one resident', 4, 0.86], ['Two in three islanders are 40 or older', 4, 0.86],
]

/** The whole band puts on the look that is chosen. */
export function Looks({ band }: { band: HTMLElement }) {
  const [on, setOn] = useState('signal'), theme = THEMES.find((t) => t.id === on)!.style
  const charts = useMemo(() => { const all = examples(); return SHOWN.flatMap(([title, wide, high]) => { const x = all.find((e) => e.spec.title === title); return x ? [{ spec: { ...x.spec, title: title.split(', and')[0], notes: [], width: 720, height: 460 }, wide, high }] : [] }) }, [])
  useEffect(() => { for (const [k, v] of Object.entries({ '--ground': theme.background, '--ink': theme.text, '--soft': theme.muted, '--rule': theme.grid, '--face': `'${theme.font}'` })) band.style.setProperty(k, v) }, [theme, band])
  return (
    <div className="wrap">
      <div className="names" role="group" aria-label="Look">{THEMES.map((t) => <button key={t.id} aria-pressed={t.id === on} style={{ fontFamily: `'${t.style.font}'` }} onClick={() => setOn(t.id)}>{t.name}</button>)}</div>
      <div className="wall">{charts.map(({ spec, wide, high }) => <div key={spec.id} style={{ '--wide': wide } as React.CSSProperties}><Sheet spec={{ ...spec, style: { ...wear(spec, theme), padding: 0 } }} height={(w) => Math.max(340, w * high)} /></div>)}</div>
    </div>
  )
}
