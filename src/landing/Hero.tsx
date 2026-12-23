import { ArrowCounterClockwise, CaretLeft, CaretRight, ChartBar, ChartLine, GridNine, Highlighter, LineSegment, Shuffle, StackSimple, Table, type Icon } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { setAt } from '../chart/settings'
import { mix } from '../chart/color'
import { colorOf, drawn, render } from '../chart/render'
import { THEMES, wear } from '../chart/themes'
import type { ChartType, Spec } from '../chart/types'
import { examples } from '../examples'
import { samples } from '../samples'
import { openWith } from '../start'
import { Art, useLines } from '../picture/Art'
import { changed, front } from './changed'
import { said, shades } from '../picture/shades'
import { Sheet } from './Sheet'

const KINDS: [ChartType, string, Icon][] = [['line', 'Lines', ChartLine], ['column', 'Columns', ChartBar], ['column-stacked', 'Stacked', StackSimple], ['bump', 'Ranking', Shuffle], ['slope', 'Slope', LineSegment], ['heatmap', 'Heatmap', GridNine], ['table', 'Table', Table]]
/** A few that differ most. All of them are further down the page. */
const LOOKS = THEMES.filter((t) => ['paper', 'journal', 'graphite', 'harbour', 'signal'].includes(t.id))
const TEXTS = ['title', 'description', 'source'] as const
const NAMES = { title: 'Title', description: 'Description', source: 'Source' }
const FIRST = 1, START = 'series:Harbour'

/** The desk at the start: every one has a few series over some years, so each type fits each chart. */
const charts = (): Spec[] => ['Solar overtook wind in three years', 'Cycling took off in the Harbour district', 'Lisbon climbed from last to second', 'Nearly half of all homes now have one resident']
  .map((title, i) => {
    const s = { ...[...samples(), ...examples().map((e) => e.spec)].find((x) => x.title === title)!, notes: [] }
    // It opens on the color of a sunrise.
    if (i === FIRST) { const style = matchMedia('(prefers-color-scheme: dark)').matches ? wear(s, THEMES.find((t) => t.id === 'graphite')!.style) : s.style, color = style.palette[1]; return { ...s, style, series: { ...s.series, Harbour: { ...s.series.Harbour, color } }, words: s.words.map((w) => ({ ...w, color })) } }
    return i === 2 ? { ...s, description: 'New cultural venues each year' } : i === 3 ? { ...s, type: 'slope' as const } : s
  })

/** Whether two versions of a chart look different. */
const differ = (a: Spec, b: Spec) => { const draw = (s: Spec) => render(s, { width: 600, height: 400 }); return draw(a) !== draw(b) }
/** Shares of different wholes, which mean nothing on top of each other. */
const apart = (s: Spec) => s.format.suffix.trim() === '%' && s.table.slice(1).some((r) => { const sum = r.slice(1).reduce((n, c) => n + Number(c), 0); return sum < 98 || sum > 102 })
/** What would change the picture of this type of chart. Other tools are not offered. */
const known = new Map<string, boolean>()
const acts = (spec: Spec, what: string, a: Spec, b = spec) => { const key = `${spec.id} ${spec.type} ${what}`; if (!known.has(key)) known.set(key, differ(a, b)); return known.get(key)! }

/** The tools below the sheet are on the first screen too. */
const availableHeight = () => Math.min(innerWidth < 1080 ? 500 : 760, Math.max(320, innerHeight - 456))

// The changes are still there when a visitor comes back from the editor.
const KEY = 'datahandle.tried'
const keep = (specs: Spec[], first: Spec[], on: number) => { try { if (specs.some((s, i) => s !== first[i])) sessionStorage.setItem(KEY, JSON.stringify({ on, all: specs.map((s, i) => (s === first[i] ? null : s)) })); else sessionStorage.removeItem(KEY) } catch { /* they last as long as the page */ } }
const kept = (first: Spec[]) => { try { const { on, all } = JSON.parse(sessionStorage.getItem(KEY)!) as { on: number; all: (Spec | null)[] }; return { on, specs: first.map((s, i) => (all[i] ? { ...s, ...all[i] } : s)) } } catch { return { on: FIRST, specs: first } } }

/** The editor in small: a desk of charts, where every part can be clicked. */
export function Hero() {
  const [room, setRoom] = useState(availableHeight)
  useLayoutEffect(() => {
    const resize = () => setRoom(availableHeight())
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const [first] = useState(charts), [was] = useState(() => kept(first)), [specs, setSpecs] = useState(was.specs), [on, setOn] = useState(was.on), [picked, setPicked] = useState(on === FIRST ? START : ''), row = useRef<HTMLUListElement>(null)
  const spec = specs[on], text = TEXTS.find((t) => t === picked), edit = (change: (s: Spec) => Spec) => setSpecs((all) => all.map((s, i) => (i === on ? change(s) : s))), put = (path: string[], value: unknown) => edit((s) => setAt(s, path, value))
  const reset = () => {
    if (spec === first[on]) return
    edit(() => first[on])
    changed.set(first[on])
    setPicked(on === FIRST ? START : '')
  }
  const go = (to: number, behavior: ScrollBehavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth') => { const r = row.current!, el = r.children[to] as HTMLElement; r.scrollTo({ left: el.offsetLeft - (r.clientWidth - el.offsetWidth) / 2, behavior }) }
  /** Where the last click sent the row. Quick clicks count from there, not from the chart it is passing. */
  const sent = useRef({ to: on, at: -1e9 }), step = (by: number) => { const now = performance.now(), to = (now - sent.current.at < 700 ? sent.current.to : on) + by; if (specs[to]) { sent.current = { to, at: now }; go(to) } }
  // Another width moves every chart, so the one in the middle is put back there.
  const middle = useRef(on), wide = useRef(0); middle.current = on
  useLayoutEffect(() => { const seen = new ResizeObserver(() => { wide.current = row.current!.clientWidth; go(middle.current, 'instant') }); seen.observe(row.current!); return () => seen.disconnect() }, [])
  useEffect(() => { if (spec !== first[on]) changed.set(spec); keep(specs, first, on) }, [spec])
  // Safari tells of the scroll that a new width causes before the chart is put back.
  const settle = () => { if (row.current!.clientWidth !== wide.current) return; const r = row.current!, mid = r.scrollLeft + r.clientWidth / 2, near = [...r.children].findIndex((c) => { const el = c as HTMLElement; return mid < el.offsetLeft + el.offsetWidth + 20 }); if (near >= 0 && near !== on) { setOn(near); setPicked('') } }

  // The picture behind the sheet is painted from the line that was picked last, in the color of the one that stands out.
  const last = useRef(''), all = drawn(spec), colored = (n: string) => all.series.some((x) => x.name === n) && (!spec.highlight.length || spec.highlight.includes(n)), now = picked.replace('series:', '')
  if (colored(now)) last.current = now
  const plain = spec.type === 'heatmap' || spec.type === 'table', lead = plain ? undefined : [last.current, spec.highlight[0], all.series[0]?.name].find((n) => n && colored(n)), color = lead ? colorOf({ ...spec, highlight: [] }, all, lead) : spec.style.palette[0]
  const shape = all.series.some((x) => x.name === now) ? now : lead, { lines, onDrawn, ready } = useLines(spec, shape), colors = useMemo(() => shades(color), [color])
  useEffect(() => front.set({ spec, name: shape, color }), [spec, shape, color])

  return (
    <>
      {ready && <Art lines={lines} colors={colors} rise />}
      <ul className="row" ref={row} onScroll={settle}>
        {specs.map((s, i) => (
          <li key={s.id} data-on={i === on || undefined}>
            <Sheet spec={s} height={(w) => ((w || innerWidth * 0.84) < 640 ? 330 : room)} {...(i === on && { onDrawn, picked, onPick: setPicked, can: (part: string) => part !== 'chart', bar: tools(s, picked, edit, put), written: text && { label: NAMES[text], value: spec[text], set: (v: string) => put([text], v) } })} />
            {i !== on && <button className="reach" tabIndex={-1} aria-label={s.title} onClick={() => go(i)} />}
          </li>
        ))}
      </ul>
      <div className="turn" role="group" aria-label={`Chart ${on + 1} of ${specs.length}`}>
        <button aria-label="Chart before" aria-disabled={!on} onClick={() => step(-1)}><CaretLeft /></button>
        <button aria-label="Chart after" aria-disabled={on === specs.length - 1} onClick={() => step(1)}><CaretRight /></button>
      </div>
      <div className="dock">
        <b className="kind" aria-hidden="true">{KINDS.find(([id]) => id === spec.type)?.[1]}</b>
        <div role="group" aria-label="Type">{KINDS.filter(([id]) => id !== 'column-stacked' || !apart(spec)).map(([id, label, Sign]) => <button key={id} className="icon" title={label} aria-label={label} aria-pressed={spec.type === id} onClick={() => { put(['type'], id); setPicked('') }}><Sign /></button>)}</div>
        <div role="group" aria-label="Look">{LOOKS.map((t) => <button key={t.id} className="look" title={t.name} aria-label={t.name} aria-pressed={spec.style.font === t.style.font && spec.style.background === t.style.background} style={{ background: t.style.background, color: mix(t.style.palette[0], t.style.text, 0.15), fontFamily: `'${t.style.font}'` }}
          onClick={() => edit((s) => ({ ...s, style: wear(s, t.style), series: {}, words: s.words.map((x) => ({ ...x, color: t.style.palette[0] })) }))}>Aa</button>)}</div>
        <button className="icon" aria-label="Start over" title="Start over" aria-disabled={spec === first[on]} onClick={reset}><ArrowCounterClockwise /></button>
        <button className="press small editor" onClick={() => openWith(spec)}>Continue in the editor</button>
      </div>
    </>
  )
}

/** What stands beside the part that is clicked, or nothing when there is little to change about it. */
function tools(spec: Spec, part: string, edit: (change: (s: Spec) => Spec) => void, put: (path: string[], value: unknown) => void): ReactNode {
  if (part === 'title') return <><button className="icon" aria-label="Smaller title" onClick={() => put(['style', 'titleSize'], Math.max(16, spec.style.titleSize - 3))}><small>A</small></button><button className="icon" aria-label="Larger title" onClick={() => put(['style', 'titleSize'], Math.min(44, spec.style.titleSize + 3))}>A</button></>
  if (part === 'description' || part === 'source' || !part) return null
  /** Every other part has at least the size of its words. */
  const words = <><button className="icon" aria-label="Smaller words" onClick={() => put(['style', 'textSize'], Math.max(9, spec.style.textSize - 1))}><small>A</small></button><button className="icon" aria-label="Larger words" onClick={() => put(['style', 'textSize'], Math.min(22, spec.style.textSize + 1))}>A</button></>
  if (part === 'values' || part === 'labels') {
    const shown = ([
      ['Gridlines', spec[part].grid, [part, 'grid'], !spec[part].grid],
      ['Smooth lines', spec.marks.curve === 'smooth', ['marks', 'curve'], spec.marks.curve === 'smooth' ? 'straight' : 'smooth'],
      ...(part === 'labels' ? [['Axis title', spec.labels.title !== '', ['labels', 'title'], spec.labels.title ? '' : spec.table[0][0]]] : []),
    ] as [string, boolean, string[], unknown][]).filter(([label, , path, to]) => acts(spec, part + label, setAt(spec, path, to)))
    return <>{words}{shown.map(([label, on, path, to]) => <button key={label} aria-pressed={on} onClick={() => put(path, to)}>{label}</button>)}</>
  }
  const name = part.startsWith('series:') ? part.slice(7) : '', all = drawn(spec)
  if (!all.series.some((x) => x.name === name)) return words
  const strong = spec.highlight.includes(name), turned = strong ? spec.highlight.filter((h) => h !== name) : [...spec.highlight, name]
  // A line in the background shows no color of its own until it comes forward.
  const shown = strong || !spec.highlight.length ? colorOf({ ...spec, highlight: [] }, all, name) : ''
  /** A line in the background comes forward, or its new color would not be seen. Its name in the title follows. */
  const painted = (s: Spec, c: string): Spec => ({ ...s, highlight: s.highlight.length && !s.highlight.includes(name) ? [...s.highlight, name] : s.highlight, series: { ...s.series, [name]: { ...s.series[name], color: c } }, words: s.words.map((x) => (x.text === name ? { ...x, color: c } : x)) })
  const colors = acts(spec, 'color', painted({ ...spec, words: [] }, '#123456'), painted({ ...spec, words: [] }, '#654321')), stands = acts(spec, 'emphasis', { ...spec, highlight: turned })
  if (!colors && !stands) return <><b>{name}</b>{words}</>
  return <>
    <b>{name}</b>
    {colors && spec.style.palette.slice(0, 6).map((c) => <button key={c} className="swatch" aria-label={`Color ${said(c)}`} aria-pressed={shown === c} style={{ '--color': c } as React.CSSProperties} onClick={() => edit((s) => painted(s, c))} />)}
    {stands && <button className="stand" aria-label="Emphasize" aria-pressed={strong} onClick={() => put(['highlight'], turned)}><Highlighter weight={strong ? 'fill' : 'regular'} /><span>Emphasize</span></button>}
  </>
}
