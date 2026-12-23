import { useEffect, useMemo, useState } from 'react'
import { contrast } from '../chart/color'
import { THEMES, wear } from '../chart/themes'
import { examples } from '../examples'
import { css, pale } from '../picture/shades'
import { Sheet } from './Sheet'

/** How many columns each one takes, and how high for its width. */
const SHOWN: [title: string, wide: number, high: number][] = [
  ['A whole week of July left the usual range', 1, 0.72], ['Strength training helped the slowest most', 1, 0.72], ['Six states changed sides, and four chose the Plains', 2, 0.44],
  ['Nearly half of all homes now have one resident', 1, 0.72], ['Two in three islanders are 40 or older', 1, 0.72],
]

/** The whole band puts on the look that is chosen. */
export function Looks({ band }: { band: HTMLElement }) {
  const [on, setOn] = useState(matchMedia('(prefers-color-scheme: dark)').matches ? 'graphite' : 'condensed'), theme = THEMES.find((t) => t.id === on)!.style, ground = contrast(theme.background, '#ffffff') < 2 ? css(pale(theme.palette[0])) : theme.grid
  const charts = useMemo(() => { const all = examples(); return SHOWN.flatMap(([title, wide, high]) => { const x = all.find((e) => e.spec.title === title); return x ? [{ spec: { ...x.spec, title: title.split(', and')[0], notes: [], width: 720, height: 460 }, wide, high }] : [] }) }, [])
  useEffect(() => { for (const [k, v] of Object.entries({ '--ground': ground, '--ink': theme.text, '--soft': `color-mix(in srgb, ${theme.text} 76%, ${ground})`, '--face': `'${theme.font}'` })) band.style.setProperty(k, v) }, [theme, band])
  return (
    <div className="worn">
      <div className="names" role="group" aria-label="Look">{THEMES.map((t) => <button key={t.id} aria-pressed={t.id === on} style={{ fontFamily: `'${t.style.font}'` }} onClick={() => setOn(t.id)}>{t.name}</button>)}</div>
      <div className="wall">{charts.map(({ spec, wide, high }) => <div key={spec.id} style={{ '--wide': wide } as React.CSSProperties}><Sheet spec={{ ...spec, style: wear(spec, theme) }} height={(w) => Math.max(340, w * high)} /></div>)}</div>
    </div>
  )
}
