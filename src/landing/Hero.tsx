import { useState } from 'react'
import { setAt } from '../chart/settings'
import { colorOf, drawn } from '../chart/render'
import { THEMES, wear } from '../chart/themes'
import { isLine, type ChartType, type Spec } from '../chart/types'
import { samples } from '../samples'
import { openWith } from '../start'
import { Sheet } from './Sheet'

const KINDS: [ChartType, string][] = [['line', 'Lines'], ['area', 'Areas'], ['column', 'Columns'], ['heatmap', 'Heatmap'], ['slope', 'Slope'], ['table', 'Table']]
/** A few that differ most. All of them are further down the page. */
const LOOKS = THEMES.filter((t) => ['paper', 'journal', 'graphite', 'harbour', 'signal'].includes(t.id))
const TEXTS = ['title', 'description', 'source'] as const
const TABS = [['title', 'Text'], ['series', 'Colors'], ['values', 'Axis'], ['type', 'Type'], ['look', 'Look']] as const
type Tab = (typeof TABS)[number][0]

/** The tools below the sheet are on the first screen too. */
const room = Math.min(520, Math.max(360, innerHeight - 430))

/** The editor in small: click a part of the chart, or choose it below. */
export function Hero() {
  const [first] = useState(() => samples()[0]), [spec, setSpec] = useState<Spec>(first), [picked, setPicked] = useState('series:Centre'), [tab, setTab] = useState<Tab>('series')
  const put = (path: string[], value: unknown) => setSpec((s) => setAt(s, path, value))
  const names = drawn(spec).series.map((x) => x.name), name = picked.startsWith('series:') && names.includes(picked.slice(7)) ? picked.slice(7) : names[0]
  const text = TEXTS.find((t) => t === picked) ?? 'title'
  const pick = (part: string) => {
    const kind = part.split(':')[0]
    if (kind === 'series') setTab('series'); else if (TEXTS.some((t) => t === kind)) setTab('title'); else if (kind === 'values' || kind === 'labels') setTab('values'); else return
    setPicked(part)
  }
  const turn = (to: Tab) => { setTab(to); setPicked(to === 'title' ? 'title' : to === 'series' ? 'series:' + name : to === 'values' ? 'values' : '') }
  const shown = colorOf({ ...spec, highlight: [] }, drawn(spec), name), strong = spec.highlight.includes(name)
  /** A line in the background comes forward, or its new color would not be seen. Its name in the title follows. */
  const paint = (c: string) => setSpec((s) => ({ ...s, highlight: s.highlight.length && !s.highlight.includes(name) ? [...s.highlight, name] : s.highlight, series: { ...s.series, [name]: { ...s.series[name], color: c } }, words: s.words.map((x) => (x.text === name ? { ...x, color: c } : x)) }))

  return (
    <>
      <div className="stage">
        <Sheet spec={spec} height={(w) => (w < 640 ? 400 : Math.min(room, w * 0.55))} picked={picked} onPick={pick} />
        {['tl', 'tr', 'bl', 'br'].map((c) => <i key={c} className={`crop ${c}`} />)}
      </div>
      <div className="dock">
        <div className="tabs" role="group" aria-label="Part of the chart">{TABS.map(([id, label]) => <button key={id} aria-pressed={tab === id} onClick={() => turn(id)}>{label}</button>)}</div>
        <div className="tune">
          {tab === 'title' && <>
            <input aria-label={text === 'title' ? 'Title' : text === 'description' ? 'Description' : 'Source'} value={spec[text]} onChange={(e) => put([text], e.target.value)} />
            {text === 'title' && <><button aria-label="Smaller title" onClick={() => put(['style', 'titleSize'], Math.max(16, spec.style.titleSize - 3))}><small>A</small></button><button aria-label="Larger title" onClick={() => put(['style', 'titleSize'], Math.min(44, spec.style.titleSize + 3))}>A</button></>}
          </>}
          {tab === 'series' && <>
            <div className="tabs" role="group" aria-label="Line">{names.map((n) => <button key={n} aria-pressed={n === name} onClick={() => setPicked('series:' + n)}>{n}</button>)}</div>
            <div className="colors" role="group" aria-label={`Color of ${name}`}>{spec.style.palette.slice(0, 6).map((c, i) => <button key={c} className="swatch" aria-label={`Color ${i + 1}`} aria-pressed={shown === c} style={{ background: c }} onClick={() => paint(c)} />)}</div>
            <button aria-pressed={strong} onClick={() => put(['highlight'], strong ? spec.highlight.filter((h) => h !== name) : [...spec.highlight, name])}>Emphasize</button>
          </>}
          {tab === 'values' && <>
            <button aria-pressed={spec.values.grid} onClick={() => put(['values', 'grid'], !spec.values.grid)}>Gridlines</button>
            {isLine(spec.type) && <button aria-pressed={spec.marks.curve === 'smooth'} onClick={() => put(['marks', 'curve'], spec.marks.curve === 'smooth' ? 'straight' : 'smooth')}>Smooth lines</button>}
            <button aria-pressed={spec.values.title !== ''} onClick={() => put(['values', 'title'], spec.values.title ? '' : 'Share of trips')}>Axis title</button>
          </>}
          {tab === 'type' && KINDS.map(([id, label]) => <button key={id} aria-pressed={spec.type === id} onClick={() => put(['type'], id)}>{label}</button>)}
          {tab === 'look' && LOOKS.map((t) => <button key={t.id} aria-pressed={spec.style.font === t.style.font && spec.style.background === t.style.background} onClick={() => setSpec((s) => ({ ...s, style: wear(s, t.style), series: {}, words: s.words.map((x) => ({ ...x, color: t.style.palette[0] })) }))}><i style={{ background: t.style.background, borderColor: t.style.palette[0] }} />{t.name}</button>)}
        </div>
        <div className="after">
          {spec !== first && <button onClick={() => { setSpec(first); turn('series') }}>Start over</button>}
          <button className="editor" onClick={() => openWith(spec)}>Go on in the editor</button>
        </div>
      </div>
    </>
  )
}
