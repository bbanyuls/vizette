import { useMemo } from 'react'
import { render } from '../chart/render'
import { PLACES } from '../chart/sizes'
import { sized } from '../chart/themes'
import { samples } from '../samples'

const SHOWN = ['Presentation', 'LinkedIn post', 'Instagram story']

export function Sizes() {
  const all = useMemo(() => { const spec = samples().find((s) => s.type === 'column-stacked')!; return SHOWN.map((name) => { const p = PLACES.find((x) => x.name === name)!, [above, below] = p.clear ?? [0, 0]; return { ...p, above, below, background: spec.style.background, html: { __html: render(sized(spec, p.width, p.height - above - below)) } } }) }, [])
  return <div className="places">{all.map((p) => (
    <figure key={p.name} style={{ '--ratio': p.width / p.height } as React.CSSProperties}>
      <div role="img" aria-label={`The chart as ${p.name}`} style={{ background: p.background, aspectRatio: `${p.width} / ${p.height}`, padding: `${(p.above / p.width) * 100}% 0 ${(p.below / p.width) * 100}%` }} dangerouslySetInnerHTML={p.html} />
      <figcaption><b>{p.name}</b> {p.width * p.scale} × {p.height * p.scale}</figcaption>
    </figure>
  ))}</div>
}
