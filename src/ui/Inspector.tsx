import { ArrowLeft, Check, ClipboardText, Copy, Eye, EyeSlash, Highlighter, Layout, MagnifyingGlass, Plus, Trash, X } from '@phosphor-icons/react'
import { Fragment, useEffect, useId, useMemo, useRef } from 'react'
import { runChecks } from '../chart/checks'
import { findings } from '../chart/findings'
import { baseOf, mutedMarker, markerOf, siteOf, siteState } from '../chart/maps'
import { labelOf, positions } from '../chart/places'
import { canPlace, dataOf, isTime, sayCats } from '../chart/data'
import { isMuted, plotData, axisEnds, colorOf, drawn, entities, formatter, reach, settled, sideways, spotKey, spotOf, spotsOf, tinted, tintOf, typedNumber } from '../chart/render'
import { activeSettings, getAt, MARKER, PARTS, partName, settingId, type Part } from '../chart/settings'
import { FONTS, newNote, scaled, sheetScale, sized, themeOf } from '../chart/themes'
import { WINDOWS, hasPoints, isMap, canSplit, hasBands, hasFills, hasLines, hasOverlays, isLine, isStacked, KINDS, MARKERS, TYPES, type ChartType, type Fill, type Note, type Overlay, type Spec } from '../chart/types'
import { edit, isTool, jump, openPart, pick, put, styleAll, useChart, useStore, type Tool } from '../store'
import { colorSeries, removeBand, removeLine, removeNote, toggleEmphasis } from './Canvas'
import { Thumb, useMaps } from './Chart'
import { clearSpot } from './place'
import { ColorButton, Field, Pick, Segment } from './controls'
import { trying } from './trying'
import { Colors, Logo, Themes } from './Looks'
import { useMine } from './mine'
import { Words } from './Words'
import { keepTemplate } from './templates'
import { toast } from './toast'

export const copyStyle = (s: Spec) => { useStore.setState({ copiedStyle: { style: structuredClone(s.style), size: sheetScale(s) } }); toast('Style copied') }
export const pasteStyle = () => {
  const from = useStore.getState().copiedStyle
  if (from) edit((s) => ({ ...s, style: scaled(from.style, sheetScale(s) / from.size) }))
}

export const TOOLS: Record<Tool, string> = { type: 'Type', theme: 'Theme', size: 'Size' }

/** The settings card. It stays in one place beside the sheet, so its buttons are where they were. */
export function Inspector({ onData, onSearch }: { onSearch: () => void; onData: () => void }) {
  const spec = useChart()
  const { part, flash } = useStore()
  const body = useRef<HTMLDivElement>(null)

  const before = useRef(part)
  useEffect(() => {
    body.current?.scrollTo(0, 0)
    // Moving between cards removes the button that was pressed, so focus follows to where it leads.
    if (before.current !== part && (!document.activeElement || document.activeElement === document.body))
      document.querySelector<HTMLElement>(part === null ? '.paper-svg' : (part === 'all' && before.current && `.inspector [data-part-row="${before.current}"]`) || '.inspector > header button')?.focus()
    before.current = part
  }, [part])
  useEffect(() => {
    if (!flash) return
    const el = body.current?.querySelector<HTMLElement>(`[data-setting="${flash}"]`)
    el?.scrollIntoView({ block: 'center' })
    el?.querySelector<HTMLElement>('input, button, textarea')?.focus()
    const t = setTimeout(() => useStore.setState({ flash: null }), 1400)
    return () => clearTimeout(t)
  }, [flash])

  if (part === null) return null
  return (
    <aside className="inspector" aria-label="Chart settings">
      <header>
        {part !== 'all' && <button className="icon" aria-label="Back to all settings" onClick={() => openPart('all')}><ArrowLeft /></button>}
        <h2>{part === 'all' ? 'Settings' : part === 'checks' ? 'Suggestions' : isTool(part) ? TOOLS[part] : partName(spec, part)}</h2>
        {part === 'all' && <button className="icon" aria-label="Find a setting" title="Find a setting" onClick={onSearch}><MagnifyingGlass /></button>}
        <button className="icon" aria-label="Close settings" title="Close" onClick={() => openPart(null)}><X /></button>
      </header>
      <div className="panel" ref={body} key={part}>
        {part === 'all' ? <Overview spec={spec} /> : part === 'checks' ? <Checks spec={spec} onData={onData} /> : part === 'type' ? <Types spec={spec} /> : part === 'theme' ? <section><Themes spec={spec} /></section> : part === 'size' ? <Sizes spec={spec} flash={flash} /> : <Detail spec={spec} part={part} flash={flash} />}
      </div>
    </aside>
  )
}

function summary(s: Spec, part: Part): string {
  const d = dataOf(s)
  const vals = d.series.flatMap((x) => x.values).filter((v): v is number => v !== null)
  switch (part) {
    case 'chart': return FONTS.find((f) => f.value === s.style.font)?.label ?? s.style.font
    case 'logo': return s.style.logo ? 'Shown' : 'None'
    case 'title': return s.title || 'Empty'
    case 'description': return s.description || 'Empty'
    case 'series': {
      const { names, byRow } = entities(s, d)
      if (s.type === 'line' && names.some((n) => s.series[n]?.columns && !s.series[n]?.hidden))
        return names.some((n) => !s.series[n]?.columns && !s.series[n]?.hidden) ? 'Lines + columns' : 'Columns'
      const count = s.highlight.filter((h) => names.includes(h)).length
      if (count) return `${count} emphasized`
      return `${names.length} ${byRow ? 'items' : s.type === 'table' ? 'columns' : 'series'}`
    }
    case 'values': return s.values.min || s.values.max ? `${s.values.min || 'auto'} to ${s.values.max || 'auto'}` : 'Auto'
    case 'labels': return s.labels.show ? 'Shown' : 'Hidden'
    case 'format': return vals.length ? formatter(s, [Math.max(...vals)])(Math.max(...vals)) : ''
    case 'legend': return { auto: 'Auto', direct: 'On lines', top: 'Top', none: 'None' }[s.legend]
    case 'refs': return String((hasLines(s.type) ? s.lines.length : 0) + (hasBands(s.type) ? s.bands.length : 0) + (hasOverlays(s.type) ? s.overlays.length : 0) + (hasFills(s.type) ? s.fills.length : 0))
    case 'notes': return s.notes.length ? String(s.notes.length) : 'Add a note'
    case 'source': return s.source || 'Empty'
    case 'size': return `${s.width} × ${s.height}`
    case 'tip': return { auto: s.tip.with.length ? `${s.tip.with.length} more` : 'Auto', own: 'Own words', none: 'None' }[s.tip.show]
    case 'marks': {
      if (isMap(s.type)) return labelOf(baseOf(s, d))
      if (s.panels && canSplit(s.type)) return 'Small multiples'
      if (isLine(s.type)) return `${s.marks.line}px`
      if (s.type === 'scatter') return s.marks.trend ? 'Trend line' : ''
      return s.marks.sort === 'desc' ? 'Largest first' : s.marks.sort === 'asc' ? 'Smallest first' : ''
    }
  }
}

/** The colors that are on the chart, to see at a glance which part they are changed in. */
function dots(s: Spec): string[] {
  const d = plotData(s), by = tinted(s), all = by ? [...by.of.values()] : d.series.map((x) => colorOf(s, d, x.name))
  return [...new Set(all)].slice(0, 5)
}

const GROUPS: [string, Part[]][] = [
  ['Data appearance', ['series', 'marks', 'legend']],
  ['Axes and numbers', ['values', 'labels', 'format']],
  ['Chart text', ['title', 'description', 'source']],
  ['Annotations', ['notes', 'refs', 'tip']],
]

function Overview({ spec }: { spec: Spec }) {
  const settings = activeSettings(spec)
  useMaps()
  const checks = runChecks(spec).length
  const has = (p: Part) => p === 'series' || p === 'notes' || p === 'logo' || (p === 'refs' && (hasLines(spec.type) || hasBands(spec.type))) || settings.some((x) => x.part === p)
  const tool = (t: Tool, now: string) => <button data-part-row={t} className="row" onClick={() => openPart(t)}><span>{TOOLS[t]}</span><em>{now}</em></button>
  const row = (p: Part) => <button key={p} data-part-row={p} className="row" onClick={() => openPart(p)}><span>{partName(spec, p)}</span><em>{p === 'series' && dots(spec).map((c, i) => <i key={i} style={{ background: c }} />)}{summary(spec, p)}</em></button>
  return <>
    <section className="rows">
      <h3>Chart setup</h3>
      {tool('type', nameOfType(spec.type))}
      {tool('theme', themeOf(spec.style, useMine.getState().themes)?.name ?? 'Custom')}
      {tool('size', `${spec.width} × ${spec.height}`)}
      {row('chart')}
      {row('logo')}
    </section>
    {GROUPS.map(([name, parts]) => {
      const shown = parts.filter(has)
      return shown.length > 0 && <section key={name} className="rows" aria-label={name}><h3>{name}</h3>{shown.map(row)}</section>
    })}
    <section className="rows"><button className="row" data-part-row="checks" onClick={() => openPart('checks')}><span>Suggestions</span><em>{checks || 'None'}</em></button></section>
  </>
}

const nameOfType = (id: ChartType) => TYPES.find((t) => t.id === id)!.name

function Types({ spec }: { spec: Spec }) {
  const now = useRef<HTMLButtonElement>(null)
  useEffect(() => { now.current?.scrollIntoView({ block: 'nearest' }) }, [])
  return KINDS.map(([kind, ids]) => (
    <section key={kind}>
      <h3>{kind}</h3>
      <div className="types" role="group" aria-label={kind}>
        {ids.map((id) => <button key={id} ref={id === spec.type ? now : undefined} aria-label={nameOfType(id)} aria-pressed={id === spec.type} onClick={() => put(['type'], id)} {...trying(() => ({ ...spec, type: id }))}><Thumb spec={spec} type={id} />{nameOfType(id)}</button>)}
      </div>
    </section>
  ))
}

function MapSummary({ spec }: { spec: Spec }) {
  const d = dataOf(spec)
  if (spec.type !== 'region-map' && spec.type !== 'route-map' && positions(d.series)) return <p className="hint" role="status">Placed by latitude and longitude</p>
  if (siteState(spec, d) !== 'here') return null
  const { missing, spots, links } = siteOf(spec, d), all = links.length ? (spots?.length ?? 0) + missing.length : d.cats.length
  return <p className="hint" role="status">{all - missing.length} of {all} {links.length ? 'places' : 'rows'} found on the map{missing.length > 0 && `. Not found: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ` and ${missing.length - 5} more` : ''}`}</p>
}

/** Every setting of a part, one under the other. */
function Rows({ spec, part, flash }: { spec: Spec; part: Part; flash: string | null }) {
  const ends = part === 'values' ? axisEnds(spec, reach(spec, drawn(spec))) : part === 'labels' && spec.type === 'scatter' ? axisEnds(sideways(spec), (drawn(spec).series[0]?.values ?? []).filter((v) => v !== null)) : {}
  const errors: Record<string, string | undefined> = { [`${part}.${part}.min`]: ends.minError, [`${part}.${part}.max`]: ends.maxError }
  return activeSettings(spec).filter((x) => x.part === part).map((x) => (
    <Fragment key={settingId(x)}>
      {x.group && <h3>{x.group}</h3>}
      <div className="setting" data-setting={settingId(x)} data-wide={['area', 'segment'].includes(x.control.kind) || undefined} data-flash={flash === settingId(x) || undefined}>
        {!(x.control.kind === 'area' && x.label === PARTS[part]) && <span>{x.label}</span>}
        <Field label={x.label} control={x.control} error={errors[settingId(x)]} value={getAt(spec, x.path) || (x.control.kind === 'color' ? spec.style.palette[0] : getAt(spec, x.path))} onChange={(v) => (part === 'size' ? resize(x.path[0] === 'width' ? Number(v) : spec.width, x.path[0] === 'height' ? Number(v) : spec.height, 'size') : put(x.path, v))} />
      </div>
      {errors[settingId(x)] && <p className="error" role="status">{errors[settingId(x)]}</p>}
    </Fragment>
  ))
}

function Detail({ spec, part, flash }: { spec: Spec; part: Part; flash: string | null }) {
  return (
    <section className="settings">
      {part === 'marks' && isMap(spec.type) && <MapSummary spec={spec} />}
      {part === 'series' && <Series spec={spec} />}
      {part === 'notes' && <Notes spec={spec} />}
      {part === 'refs' && <Lines spec={spec} />}
      {part === 'logo' && <Logo spec={spec} />}
      <Rows spec={spec} part={part} flash={flash} />
      {part === 'title' && <Findings spec={spec} titles />}
      {(part === 'title' || part === 'description' || part === 'notes') && <Words spec={spec} />}
      {part === 'tip' && <Tips spec={spec} />}
      {part === 'marks' && hasPoints(spec.type) && !spec.panels && <Points spec={spec} />}
      {part === 'chart' && <Look spec={spec} />}
    </section>
  )
}

/** What the numbers say, ready to become the title or a note. */
function Findings({ spec, titles }: { spec: Spec; titles?: boolean }) {
  const found = useMemo(() => findings(spec), [spec]), spots = useMemo(() => spotsOf(spec), [spec])
  if (!found.length) return null
  return <>
    <h3>{titles ? 'Ideas from your data' : 'What stands out'}</h3>
    {found.map((f) => {
      const near = !titles && f.at && f.note && spotOf(spots, f.at), noted = near && spec.notes.some((n) => n.on?.row === f.at!.row && n.on.col === f.at!.col)
      return <div key={f.id} className="check">
        <p>{f.text}</p>
        <div>
          <button className="btn" disabled={spec.title === f.text} onClick={() => edit((s) => ({ ...s, title: f.text, claim: { text: f.text, type: s.type } }))}>Use as title</button>
          {near && <button className="btn" disabled={!!noted} onClick={() => addNote(f.at, f.note)}>Add a note</button>}
        </div>
      </div>
    })}
  </>
}

/** Columns a tooltip can name, and the ones it lists. */
function Tips({ spec }: { spec: Spec }) {
  const { tip } = spec, names = [...new Set(spec.table[0].slice(1).map((h) => h.trim()))].filter(Boolean).slice(0, 40)
  if (tip.show === 'none') return <p className="hint">Marks say nothing. Readers can still open the data</p>
  return <>
    {tip.show === 'own' && <>
      <p className="hint">Add what changes from mark to mark</p>
      <div className="chips">{['name', 'value', 'series', ...names].map((n) => <button key={n} onClick={() => put(['tip', 'text'], tip.text + (tip.text && !/\s$/.test(tip.text) ? ' ' : '') + `{${n}}`)}>{n}</button>)}</div>
    </>}
    <h3>Also list</h3>
    {names.map((n) => <div key={n} className="setting"><span>{n}</span><Field label={`List ${n} in the tooltip`} control={{ kind: 'switch' }} value={tip.with.includes(n)} onChange={(on) => put(['tip', 'with'], on ? [...tip.with, n] : tip.with.filter((x) => x !== n))} /></div>)}
    <p className="hint">Rest the pointer on a mark to see it. Columns named here are part of a published page</p>
  </>
}

function Checks({ spec, onData }: { spec: Spec; onData: () => void }) {
  const checks = runChecks(spec)
  return (
    <section className="settings">
      <Findings spec={spec} />
      <h3>To check</h3>
      {checks.length === 0 && <p className="hint">Nothing to fix. The chart has a title, a source, alt text and readable colors.</p>}
      {checks.map((c) => <div key={c.id} className="check"><p>{c.text}</p><button className="btn" onClick={() => (c.fix ? edit(c.fix.apply) : c.go ? (c.go.cell ? (onData(), requestAnimationFrame(() => { const cell = document.querySelector<HTMLInputElement>('.grid [aria-invalid]'); cell?.focus(); cell?.select() })) : jump(c.part, c.go.setting)) : openPart(c.part))}>{c.fix?.label ?? c.go?.label ?? `Open ${partName(spec, c.part).toLowerCase()}`}</button>{c.dismiss && <button className="btn" onClick={() => edit(c.dismiss!.apply)}>{c.dismiss.label}</button>}</div>)}
    </section>
  )
}

/** Common places a chart ends up. Text and marks grow with the sheet, so it reads the same at each size. */
export const SIZES: [string, number, number][] = [['Article', 720, 460], ['Slide', 1600, 900], ['Square', 1080, 1080], ['Portrait', 1080, 1350], ['Story', 1080, 1920]]
/** The sheet before its size was changed, and after. Several sizes in a row all start from the first, so a size looks the same however it was reached. */
let turned: { from: Spec; made: Spec } | null = null
export const resize = (width: number, height: number, key?: string) => edit((s) => {
  const from: Spec = turned?.made.style === s.style && turned.made.marks === s.marks ? { ...s, width: turned.from.width, height: turned.from.height, style: turned.from.style, marks: turned.from.marks } : s
  turned = { from, made: sized(from, width, height) }
  return turned.made
}, key)
function Sizes({ spec, flash }: { spec: Spec; flash: string | null }) {
  return <>
    <div className="sizes" role="group" aria-label="Sheet size">
      {SIZES.map(([name, w, h]) => (
        <button key={name} aria-pressed={spec.width === w && spec.height === h} title={`${w} × ${h}`} onClick={() => resize(w, h)}>
          <span><i style={{ width: (24 * w) / Math.max(w, h), height: (24 * h) / Math.max(w, h) }} /></span>{name}<small>{w} × {h}</small>
        </button>
      ))}
    </div>
    <section className="settings"><h3>Any other size</h3><Rows spec={spec} part="size" flash={flash} /></section>
  </>
}

function Look({ spec }: { spec: Spec }) {
  const copied = useStore((s) => s.copiedStyle)
  const sight = useStore((s) => s.sight)
  return <>
    <Colors spec={spec} />
    <h3>See the sheet as</h3>
    <Segment label="See the sheet as" value={sight} options={[{ value: 'normal', label: 'Normal' }, { value: 'blind', label: 'Color blind' }, { value: 'grey', label: 'Grey print' }]} onChange={(v) => useStore.setState({ sight: v })} />
    <h3>Reuse this style</h3>
    <div className="pair">
      <button className="btn" onClick={() => copyStyle(spec)}><Copy />Copy style</button>
      <button className="btn" disabled={!copied} onClick={pasteStyle}><ClipboardText />Paste style</button>
    </div>
    <button className="btn" onClick={() => keepTemplate(spec)}><Layout />Save chart as template</button>
    <button className="btn" onClick={() => { styleAll(spec); toast('Style used on every chart, ⌘Z to undo') }}><Check />Use on all charts</button>
  </>
}

function Series({ spec }: { spec: Spec }) {
  const picked = useStore((s) => s.picked)
  const d = plotData(spec)
  const { names, byRow } = entities(spec, d), tint = byRow ? tinted(spec) : null
  const shown = [...new Set(names)].slice(0, 60)
  const one = picked?.startsWith('series:') ? picked.slice(7) : null
  const color = (n: string) => colorOf({ ...spec, highlight: [] }, d, n)
  const own = one === null ? {} : spec.series[one] ?? {}
  const bright = spec.highlight.filter((h) => names.includes(h) && !spec.series[h]?.hidden), quiet = (n: string) => isMuted(spec, names, n)
  const source = d.series.find(x => x.name === one && x.col > 0)
  const average = source && d.series.find(x => x.col === -1 - source.col)
  const as = own.show ?? (names.length === 1 ? 'bar' : 'number')
  return <>
    {one === null && spec.type === 'line' && <p className="hint">Select a series below to change its color, draw columns or add a moving average.</p>}
    {one !== null && names.includes(one) && <div className="one">
      <strong>{one || 'Unnamed'}</strong>
      {!(spec.type === 'table' && as === 'number') && <div className="setting"><span>Color</span><Field label={`Color for ${one}`} control={{ kind: 'color' }} value={color(one)} onChange={(c) => colorSeries(one, c)} /></div>}
      {quiet(one) && <p className="hint">Drawn grey while {bright.length > 1 ? `${bright.length} others are` : `${bright[0]} is`} emphasized. Choosing a color will emphasize {one} too.</p>}
      <div className="setting"><span>Emphasize</span><Field label={`Emphasize ${one}`} control={{ kind: 'switch' }} value={spec.highlight.includes(one)} onChange={() => toggleEmphasis(one)} /></div>
      {spec.type === 'locator-map' && <div className="setting"><span>Marker</span><Pick label={`Marker for ${one}`} value={markerOf(spec, one, tint?.of.get(one))} options={MARKERS.map((m) => ({ value: m, label: MARKER[m] }))} onChange={(v) => put(['series', one, 'marker'], v)} /></div>}
      {spec.type === 'table' && <Segment label={`Show ${one} as`} value={as} options={[{ value: 'number', label: 'Numbers' }, { value: 'bar', label: 'Bars' }, { value: 'shade', label: 'Shades' }]} onChange={(v) => put(['series', one, 'show'], v)} />}
      {spec.type === 'line' && <>
        <Segment label={`Draw ${one} as`} value={own.columns ? 'columns' : 'line'} options={[{ value: 'line', label: 'Line' }, { value: 'columns', label: 'Columns' }]} onChange={(v) => put(['series', one, 'columns'], v === 'columns')} />
        {!spec.panels && source && <>
          <div className="setting"><span>Moving average</span><Pick label={`Moving average for ${one}`} value={String(own.moving ?? 0)} options={[{ value: '0', label: 'Off' }, ...WINDOWS.map(n => ({ value: String(n), label: n + ' points' }))]} onChange={v => put(['series', one, 'moving'], Number(v))} /></div>
          {!!own.moving && <p className="hint">{average?.values.some(v => v !== null) ? `Uses the last ${own.moving} values. Empty cells restart the count.` : `Needs ${own.moving} consecutive values to draw an average.`}</p>}
        </>}
        {own.columns && <p className="hint">Columns start at zero and use a linear scale.</p>}
      </>}
      {isLine(spec.type) && spec.type !== 'area-stacked' && !(spec.type === 'line' && own.columns) && <>
        <div className="setting"><span>Width</span><Field label={`Width of ${one}`} control={{ kind: 'slider', min: 1, max: 16, step: 0.5, unit: 'px' }} value={own.width ?? spec.marks.line} onChange={(v) => put(['series', one, 'width'], v)} /></div>
        <Segment label="Dash" value={own.dash ?? 'solid'} options={[{ value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' }]} onChange={(v) => put(['series', one, 'dash'], v)} />
      </>}
    </div>}
    {tint && <>
      <h3>{tint.name}<em>{tint.words.length}</em></h3>
      <ul className="series">
        {tint.words.slice(0, 40).map((word) => <li key={word}><div><ColorButton label={`Color for ${word}`} value={tintOf(spec, tint.words, word)} onChange={(c) => put(['series', word, 'color'], c)} /><span className="name">{word}</span>{spec.type === 'locator-map' && <Pick label={`Marker for ${word}`} value={markerOf(spec, '', word)} options={MARKERS.map((m) => ({ value: m, label: MARKER[m] }))} onChange={(v) => put(['series', word, 'marker'], v)} />}</div></li>)}
      </ul>
    </>}
    <h3>{byRow ? 'All items' : 'All series'}<em>{names.length}</em></h3>
    <ul className="series">
      {shown.map((n) => {
        const off = spec.series[n]?.hidden
        return (
          <li key={n} data-on={one === n || undefined} data-off={off || undefined} >
            <div>
              <ColorButton label={`Color for ${n}`} value={color(n)} shown={quiet(n) ? isMap(spec.type) ? mutedMarker(spec) : colorOf(spec, d, n) : undefined} onChange={(c) => colorSeries(n, c)} />
              <button className="name" onClick={() => pick('series:' + n)}>{n || 'Unnamed'}</button>
              <button className="icon" aria-pressed={spec.highlight.includes(n)} aria-label={`Emphasize ${n}`} title="Emphasize" onClick={() => toggleEmphasis(n)}><Highlighter /></button>
              {!byRow && <button className="icon" aria-label={off ? `Show ${n}` : `Hide ${n}`} title={off ? 'Show' : 'Hide'} onClick={() => put(['series', n, 'hidden'], !off)}>{off ? <EyeSlash /> : <Eye />}</button>}
            </div>
          </li>
        )
      })}
    </ul>
    {names.length > shown.length && <p className="hint">First {shown.length} shown. Click a mark on the chart to reach the others</p>}
  </>
}

function Notes({ spec }: { spec: Spec }) {
  const picked = useStore((s) => s.picked)
  const set = (id: string, patch: Partial<Note>) => edit((s) => ({ ...s, notes: s.notes.map((x) => (x.id === id ? { ...x, ...patch } : x)) }), 'note' + id + Object.keys(patch))
  return <>
    {spec.notes.length === 0 && <p className="hint">Point out what matters, then drag the note into place</p>}
    {spec.notes.map((n, i) => (
      <div className="note" key={n.id}>
        <div>
          <textarea className="field" rows={2} aria-label={`Note ${i + 1}`} value={n.text} placeholder="New note" autoFocus={n.text === ''} onFocus={() => pick('note:' + n.id)} onBlur={() => settleNote(n.id)} onChange={(e) => set(n.id, { text: e.target.value })} />
          <button className="icon" aria-label={`Delete note ${i + 1}`} onClick={() => removeNote(n.id)}><Trash /></button>
        </div>
        {picked === 'note:' + n.id && <>
          <div className="setting"><span>Arrow</span><Field label="Arrow" control={{ kind: 'switch' }} value={!!n.to} onChange={(on) => set(n.id, { to: on ? { x: n.x < 0.5 ? n.x + 0.2 : n.x - 0.1, y: n.y < 0.6 ? n.y + 0.2 : n.y - 0.2, bend: true } : null, ...(!on && loose(spec, n)) })} /></div>
          {n.to && <>
            <p className="hint">Drag the blue dot to what the note is about. It sticks to values</p>
            <div className="setting"><span>Curved</span><Field label="Curved arrow" control={{ kind: 'switch' }} value={n.to.bend} onChange={(bend) => set(n.id, { to: { ...n.to!, bend } })} /></div>
          </>}
          <PointsAt spec={spec} note={n} set={(patch) => set(n.id, patch)} />
          <Segment label="Align note" value={n.align} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]} onChange={(align) => set(n.id, { align })} />
          <div className="setting"><span>Widest line</span><Field label="Widest line" control={{ kind: 'slider', min: 10, max: 100, unit: '%' }} value={Math.round(n.wide * 100)} onChange={(v) => set(n.id, { wide: v / 100 })} /></div>
          <div className="setting"><span>Bold</span><Field label="Bold note" control={{ kind: 'switch' }} value={n.bold} onChange={(bold) => set(n.id, { bold })} /></div>
          <div className="setting"><span>Color</span><Field label="Note color" control={{ kind: 'color' }} value={n.color || spec.style.text} onChange={(color) => set(n.id, { color })} /></div>
        </>}
      </div>
    ))}
    <button className="btn" onClick={() => addNote()}><Plus />Add a note</button>
  </>
}
/** A note without its tie, left where it stands. */
function loose(spec: Spec, n: Note): Partial<Note> { const { x, y } = settled(n, spotsOf(spec), spec); return { x, y, on: null } }
/** The value a note is tied to, for choosing it by name instead of by dragging. */
function PointsAt({ spec, note, set }: { spec: Spec; note: Note; set: (patch: Partial<Note>) => void }) {
  const spots = useMemo(() => spotsOf(spec), [spec]), all = [...spots.keys()].slice(0, 400).map((key) => key.split('\0')), many = new Set(all.map((q) => q[1])).size > 1
  if (!all.length) return null
  const tie = (value: string) => {
    if (!value) return set(loose(spec, note))
    const [row, col] = value.split('\0'), [x, y] = spots.get(value)!, now = settled(note, spots, spec)
    const to = { bend: note.to?.bend ?? true, x: x / spec.width, y: y / spec.height }
    set({ x: now.x, y: now.y, ...clearSpot(spec, { ...note, x: now.x, y: now.y }, to, true), to, on: { row, col } })
  }
  const now = note.on ? spotKey(note.on.row, note.on.col) : ''
  return <>
    <div className="setting"><span>Points at</span><Pick label="Points at" value={spots.has(now) ? now : ''} options={[{ value: '', label: note.on && !spotOf(spots, note.on) ? `${note.on.row}, not found` : 'Any place' }, ...all.map(([row, col]) => ({ value: spotKey(row, col), label: many ? `${row}, ${col}` : row }))]} onChange={tie} /></div>
    {note.on && <p className="hint">The note moves along when this value changes</p>}
  </>
}
/** A note that was just added. It found its place before it had words, so it looks for one again once they are written. */
let fresh = ''
function settleNote(id: string) {
  if (fresh !== id) return
  fresh = ''
  const { charts, current } = useStore.getState(), spec = charts.find((c) => c.id === current)!, note = spec.notes.find((n) => n.id === id), clear = note?.text && clearSpot(spec, note, note.to, true)
  if (clear) edit((s) => ({ ...s, notes: s.notes.map((n) => (n.id === id ? { ...n, ...clear } : n)) }), 'note' + id + 'text')
}
export const togglePoint = ({ row, col }: { row: string; col: string }) => edit((s) => {
  const same = (q: { row: string; col: string }) => q.row === row && q.col === col
  return { ...s, points: s.points.some(same) ? s.points.filter((q) => !same(q)) : [...s.points, { row, col, text: '' }] }
})
export function addNote(on?: { row: string; col: string }, text = '') {
  // A mark that is picked is what the note is about.
  const { charts, current, picked } = useStore.getState(), spec = charts.find((c) => c.id === current)!, spots = spotsOf(spec)
  const name = picked?.startsWith('series:') ? picked.slice(7) : null, key = on ? spotKey(on.row, on.col) : name === null ? undefined : [...spots.keys()].find((q) => q.split('\0').includes(name))
  const at = key ? spots.get(key) ?? null : null, x = at ? at[0] / spec.width : 0, y = at ? at[1] / spec.height : 0
  const note = newNote(at ? { x: x < 0.55 ? x + 0.12 : x - 0.3, y: y < 0.4 ? y + 0.18 : y - 0.14, wide: 0.28, to: { x, y, bend: true }, on: { row: key!.split('\0')[0], col: key!.split('\0')[1] } } : {})
  note.text = text
  const clear = clearSpot(spec, note, note.to)
  edit((s) => ({ ...s, notes: [...s.notes, { ...note, ...clear }] }))
  fresh = note.id
  pick('note:' + note.id)
}

type Listed = 'overlays' | 'fills'
const patchIn = <K extends Listed>(list: K, id: string, patch: Partial<Spec[K][number]>) => edit((s) => ({ ...s, [list]: (s[list] as { id: string }[]).map((x) => (x.id === id ? { ...x, ...patch } : x)) }), list + id + Object.keys(patch))
export const dropFrom = (list: Listed, id: string) => { edit((s) => ({ ...s, [list]: (s[list] as { id: string }[]).filter((x) => x.id !== id) })); pick(null) }

/** Marks on the bars that come from other columns. */
function Overlays({ spec }: { spec: Spec }) {
  const names = dataOf(spec).series.map((x) => ({ value: x.name, label: x.name }))
  const set = (id: string, patch: Partial<Overlay>) => patchIn('overlays', id, patch)
  return <>
    <h3>Marks on each bar</h3>
    {names.length < 2 && <p className="hint">Add a second column of numbers, such as a goal or last year, to compare each bar with it</p>}
    {spec.overlays.map((x, i) => (
      <div className="extra" key={x.id}>
        <input className="field" aria-label={`Name of mark ${i + 1}`} value={x.label} placeholder={x.to ? `${x.column} to ${x.to}` : x.column} onChange={(e) => set(x.id, { label: e.target.value })} />
        <button className="icon" aria-label={`Delete mark ${i + 1}`} onClick={() => dropFrom('overlays', x.id)}><Trash /></button>
        <Pick label={`Column of mark ${i + 1}`} value={x.column} options={names} onChange={(column) => set(x.id, { column })} />
        <Pick label={`End of mark ${i + 1}`} value={x.to} options={[{ value: '', label: 'One value' }, ...names.filter((n) => n.value !== x.column).map((n) => ({ ...n, label: `to ${n.label}` }))]} onChange={(to) => set(x.id, { to })} />
        {x.to && <Segment label={`Look of mark ${i + 1}`} value={x.look} options={[{ value: 'shade', label: 'Shade' }, { value: 'error', label: 'Error bar' }]} onChange={(look) => set(x.id, { look })} />}
        <Field label={`Color of mark ${i + 1}`} control={{ kind: 'color' }} value={x.color || spec.style.text} onChange={(color) => set(x.id, { color })} />
      </div>
    ))}
    {names.length > 1 && <button className="btn" onClick={() => addOverlay(spec)}><Plus />Mark from a column</button>}
  </>
}
export function addOverlay(spec: Spec) {
  const names = dataOf(spec).series.map((x) => x.name), free = names.filter((n) => !spec.overlays.some((x) => x.column === n || x.to === n))
  const column = free.length > 1 ? free.at(-1)! : names.at(-1)!
  edit((s) => ({ ...s, overlays: [...s.overlays, { id: crypto.randomUUID(), column, to: '', look: 'shade', label: '', color: '' }] }))
  openPart('refs')
}

/** Areas between two lines, or between a line and zero. */
function Fills({ spec }: { spec: Spec }) {
  const names = dataOf(spec).series.map((x) => ({ value: x.name, label: x.name }))
  const set = (id: string, patch: Partial<Fill>) => patchIn('fills', id, patch)
  return <>
    <h3>Filled areas</h3>
    {spec.fills.length === 0 && <p className="hint">Fill between two lines to show a range of uncertainty or a gap</p>}
    {spec.fills.map((x, i) => {
      const ends = [x.from, x.to].filter(Boolean), hidden = ends.every((n) => spec.series[n]?.hidden)
      return (
        <div className="extra" key={x.id}>
          <input className="field" aria-label={`Name of area ${i + 1}`} value={x.label} placeholder="Name, shown in the key" onChange={(e) => set(x.id, { label: e.target.value })} />
          <button className="icon" aria-label={`Delete area ${i + 1}`} onClick={() => dropFrom('fills', x.id)}><Trash /></button>
          <Pick label={`First line of area ${i + 1}`} value={x.from} options={names} onChange={(from) => set(x.id, { from })} />
          <Pick label={`Second line of area ${i + 1}`} value={x.to} options={[...names.filter((n) => n.value !== x.from).map((n) => ({ ...n, label: `to ${n.label}` })), { value: '', label: 'to zero' }]} onChange={(to) => set(x.id, { to })} />
          <div className="setting"><span>Strength</span><Field label={`Strength of area ${i + 1}`} control={{ kind: 'slider', min: 5, max: 100, unit: '%' }} value={x.strength} onChange={(strength) => set(x.id, { strength })} /></div>
          <div className="setting"><span>Color</span><Field label={`Color of area ${i + 1}`} control={{ kind: 'color' }} value={x.color || colorOf(spec, dataOf(spec), x.from)} onChange={(color) => set(x.id, { color })} /></div>
          <div className="setting"><span>Other color where lower</span><Field label={`Other color where area ${i + 1} is lower`} control={{ kind: 'switch' }} value={!!x.below} onChange={(on) => set(x.id, { below: on ? spec.style.palette[1] ?? spec.style.muted : '' })} /></div>
          {x.below && <div className="setting"><span>Lower color</span><Field label={`Lower color of area ${i + 1}`} control={{ kind: 'color' }} value={x.below} onChange={(below) => set(x.id, { below })} /></div>}
          <div className="setting"><span>Hide its lines</span><Field label={`Hide the lines of area ${i + 1}`} control={{ kind: 'switch' }} value={hidden} disabled={names.length <= ends.length} onChange={(on) => edit((s) => ({ ...s, series: { ...s.series, ...Object.fromEntries(ends.map((n) => [n, { ...s.series[n], hidden: on }])) } }))} /></div>
        </div>
      )
    })}
    {names.length > 1 && <button className="btn" onClick={() => addFill(spec)}><Plus />Area between lines</button>}
  </>
}
export function addFill(spec: Spec) {
  const names = dataOf(spec).series.map((x) => x.name), low = names.find((n) => /low|lower|min|from|bajo|inferior/i.test(n)), high = names.find((n) => n !== low && /high|upper|max|to|alto|superior/i.test(n))
  const [from, to] = low && high ? [high, low] : [names[0], names[1] ?? '']
  edit((s) => ({ ...s, fills: [...s.fills, { id: crypto.randomUUID(), from, to, label: '', color: '', below: '', strength: 20 }] }))
  openPart('refs')
}

function Lines({ spec }: { spec: Spec }) {
  return <>
    <Targets spec={spec} />
    {hasOverlays(spec.type) && <Overlays spec={spec} />}
    {hasFills(spec.type) && <Fills spec={spec} />}
  </>
}
function Targets({ spec }: { spec: Spec }) {
  if (!hasLines(spec.type)) return hasBands(spec.type) ? <Bands spec={spec} /> : <p className="hint">This chart type has no axis to draw a target on. Try bars, columns or lines.</p>
  const names = isStacked(spec.type) || spec.panels ? [] : drawn(spec).series.map((x) => x.name)
  const set = (id: string, patch: { value?: string; label?: string; of?: string }) =>
    edit((s) => ({ ...s, lines: s.lines.map((x) => (x.id === id ? { ...x, ...patch } : x)) }), 'line' + id + Object.keys(patch))
  return <>
    {spec.lines.length === 0 && <p className="hint">Show a goal, a limit or the average across the chart</p>}
    {spec.lines.map((x, i) => (
      <div className="ref" key={x.id}>
        <input className="field" aria-label={`Name of line ${i + 1}`} value={x.label} placeholder={x.value === 'average' ? 'Average' : 'Target'} onChange={(e) => set(x.id, { label: e.target.value })} />
        {x.value === 'average' ? names.length > 1 ? <Pick label={`What line ${i + 1} is the average of`} value={names.includes(x.of ?? '') ? x.of! : ''} options={[{ value: '', label: 'All' }, ...names.map((n) => ({ value: n, label: n }))]} onChange={(of) => set(x.id, { of })} /> : <span className="hint">Auto</span>
          : <input className="field" inputMode="decimal" aria-label={`Value of line ${i + 1}`} aria-invalid={(x.value !== '' && typedNumber(x.value) === null) || undefined} value={x.value} placeholder="Value" autoFocus={x.id === added} onFocus={(e) => e.target.select()} onChange={(e) => set(x.id, { value: e.target.value })} />}
        <button className="icon" aria-label={`Delete line ${i + 1}`} onClick={() => removeLine(x.id)}><Trash /></button>
      </div>
    ))}
    <div className="pair">
      <button className="btn" onClick={() => addLine('')}><Plus />Target</button>
      <button className="btn" onClick={() => addLine('average')}><Plus />Average</button>
    </div>
    {hasBands(spec.type) && <Bands spec={spec} />}
  </>
}
/** Moments on the label axis, each a line with a name. */
function Events({ spec, cats }: { spec: Spec; cats: string[] }) {
  const set = (id: string, patch: Partial<Spec['bands'][number]>) => edit((s) => ({ ...s, bands: s.bands.map((x) => (x.id === id ? { ...x, ...patch } : x)) }), 'band' + id + Object.keys(patch))
  const list = useId(), when = isTime(cats)
  return <>
    <h3>Events</h3>
    {!spec.bands.some((x) => !x.to) && <p className="hint">Mark a moment with a line and a few words{when ? '. Any date works, also between two rows' : ''}</p>}
    <datalist id={list}>{[...new Set(cats)].slice(0, 200).map((c) => <option key={c} value={c} />)}</datalist>
    {spec.bands.filter((x) => !x.to).map((x, i) => (
      <Fragment key={x.id}>
        <div className="ref event">
          <input className="field" aria-label={`Name of event ${i + 1}`} value={x.label} placeholder="What happened" autoFocus={x.label === ''} onChange={(e) => set(x.id, { label: e.target.value })} />
          <input className="field" list={list} aria-label={`${when ? 'Date' : 'Place'} of event ${i + 1}`} aria-invalid={!canPlace(cats, x.from) || undefined} value={x.from} onChange={(e) => set(x.id, { from: e.target.value })} />
          <button className="icon" aria-label={`Delete event ${i + 1}`} onClick={() => removeBand(x.id)}><Trash /></button>
        </div>
        {!canPlace(cats, x.from) && <p className="error" role="status">{when ? `Not shown. Type a date from ${cats[0]} to ${cats.at(-1)}` : 'Not shown. Choose one of the labels'}</p>}
      </Fragment>
    ))}
    <button className="btn" onClick={() => addEvent(cats)}><Plus />Event</button>
  </>
}
export function addEvent(cats: string[]) {
  edit((s) => ({ ...s, bands: [...s.bands, { id: crypto.randomUUID(), from: cats[Math.floor(cats.length / 2)] ?? '', to: '', label: '' }] }))
  openPart('refs')
}
/** Points of lines that carry a label. */
function Points({ spec }: { spec: Spec }) {
  const at = (i: number, text: string) => edit((s) => ({ ...s, points: s.points.map((p, k) => (k === i ? { ...p, text } : p)) }), 'point' + i)
  return <>
    <h3>Labelled points</h3>
    <p className="hint">Double-click a point on the chart to label it</p>
    {spec.points.map((p, i) => (
      <div className="ref point" key={p.row + p.col}>
        <span title={`${p.col}, ${p.row}`}>{p.row}<small>{p.col}</small></span>
        <input className="field" aria-label={`Label of ${p.col}, ${p.row}`} value={p.text} placeholder="Its value" onChange={(e) => at(i, e.target.value)} />
        <button className="icon" aria-label={`Remove the label of ${p.col}, ${p.row}`} onClick={() => edit((s) => ({ ...s, points: s.points.filter((_, k) => k !== i) }))}><Trash /></button>
      </div>
    ))}
  </>
}
/** Shaded stretches of the label axis. */
function Bands({ spec }: { spec: Spec }) {
  const { cats } = drawn(spec), all = [...new Set(cats)].filter(Boolean), said = sayCats(all, spec.labels.dates, spec.format.locale), options = all.map((c, i) => ({ value: c, label: said[i] }))
  const set = (id: string, patch: Partial<Spec['bands'][number]>) => edit((s) => ({ ...s, bands: s.bands.map((x) => (x.id === id ? { ...x, ...patch } : x)) }), 'band' + id + Object.keys(patch))
  const spans = spec.bands.filter((x) => x.to)
  return <>
    <Events spec={spec} cats={cats} />
    <h3>Shaded ranges</h3>
    {spans.length === 0 && <p className="hint">Mark a period, such as a holiday or a crisis</p>}
    {spans.map((x, i) => (
      <div className="band" key={x.id}>
        <input className="field" aria-label={`Name of range ${i + 1}`} value={x.label} placeholder="Name" autoFocus={x.label === ''} onChange={(e) => set(x.id, { label: e.target.value })} />
        <button className="icon" aria-label={`Delete range ${i + 1}`} onClick={() => removeBand(x.id)}><Trash /></button>
        <Pick label={`Start of range ${i + 1}`} value={x.from} options={options} onChange={(v) => set(x.id, { from: v })} />
        <Pick label={`End of range ${i + 1}`} value={x.to} options={options} onChange={(v) => set(x.id, { to: v })} />
      </div>
    ))}
    <button className="btn" onClick={() => addBand(cats)}><Plus />Range</button>
  </>
}
export function addBand(cats: string[]) {
  const at = (k: number) => cats[Math.floor((cats.length - 1) * k)] ?? ''
  edit((s) => ({ ...s, bands: [...s.bands, { id: crypto.randomUUID(), from: at(0.4), to: at(0.6), label: '' }] }))
  openPart('refs')
}
/** The target that was just added, whose value is typed next. */
let added = ''
/** A new target stands in the middle of the values, where it can be seen and dragged. */
export function addLine(value: string) {
  edit((s) => {
    const { series } = drawn(s), all = (s.type === 'scatter' ? series.slice(1, 2) : series).flatMap((x) => x.values).filter((v) => v !== null)
    const at = value || (all.length ? String(+(all.reduce((a, v) => a + v, 0) / all.length).toPrecision(2)) : '')
    added = crypto.randomUUID()
    return { ...s, lines: [...s.lines, { id: added, value: at, label: '' }] }
  })
  openPart('refs')
}
