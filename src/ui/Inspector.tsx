import { ArrowLeft, Check, ChevronRight, ClipboardPaste, Copy, Eye, EyeOff, Highlighter, Plus, Trash2 } from 'lucide-react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { runChecks } from '../chart/checks'
import { dataOf } from '../chart/data'
import { axisEnds, colorOf, drawn, entities, formatter, reach, typedNumber } from '../chart/render'
import { activeSettings, getAt, PARTS, settingId, type Part } from '../chart/settings'
import { THEMES } from '../chart/themes'
import { hasLines, isLine, TYPES, type Spec } from '../chart/types'
import { edit, jump, openPart, pick, put, styleAll, useChart, useStore } from '../store'
import { removeLine, removeNote, toggleEmphasis } from './Canvas'
import { Thumb } from './Chart'
import { ColorButton, Field, Segment } from './controls'
import { toast } from './toast'

export const applyTheme = (id: string) => {
  const t = THEMES.find((x) => x.id === id)!
  edit((s) => ({ ...s, style: structuredClone(t.style), series: Object.fromEntries(Object.entries(s.series).map(([k, v]) => [k, { ...v, color: undefined }])) }))
}
export const copyStyle = (s: Spec) => { useStore.setState({ copiedStyle: structuredClone(s.style) }); toast('Style copied') }
export const pasteStyle = () => {
  const st = useStore.getState().copiedStyle
  if (st) edit((s) => ({ ...s, style: structuredClone(st) }))
}

export function Inspector() {
  const spec = useChart()
  const { part, flash } = useStore()
  const body = useRef<HTMLDivElement>(null)

  const before = useRef(part)
  useEffect(() => {
    body.current?.scrollTo(0, 0)
    // Opening a panel or going back removes the button that was pressed, so focus follows to where it leads.
    if (before.current !== part && (!document.activeElement || document.activeElement === document.body))
      document.querySelector<HTMLElement>(part ? '.inspector > header button' : `.inspector [data-part-row="${before.current}"]`)?.focus()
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

  return (
    <aside className="inspector" aria-label="Chart settings">
      {part && <header><button className="icon" aria-label="Back to all settings" onClick={() => openPart(null)}><ArrowLeft /></button><h2>{part === 'checks' ? 'Suggestions' : PARTS[part]}</h2></header>}
      <div className="panel" ref={body} key={part ?? 'overview'}>
        {part === null ? <Overview spec={spec} /> : part === 'checks' ? <Checks spec={spec} /> : <Detail spec={spec} part={part} flash={flash} />}
      </div>
    </aside>
  )
}

function summary(s: Spec, part: Part): string {
  const d = dataOf(s)
  const vals = d.series.flatMap((x) => x.values).filter((v): v is number => v !== null)
  switch (part) {
    case 'chart': return THEMES.find((t) => JSON.stringify(t.style) === JSON.stringify(s.style))?.name ?? 'Custom'
    case 'title': return s.title || 'Empty'
    case 'description': return s.description || 'Empty'
    case 'series': return s.highlight.length === 1 ? s.highlight[0] : s.highlight.length ? `${s.highlight.length} emphasized` : String(entities(s, d).names.length)
    case 'values': return s.values.min || s.values.max ? `${s.values.min || 'auto'} to ${s.values.max || 'auto'}` : 'Auto'
    case 'labels': return s.labels.show ? 'Shown' : 'Hidden'
    case 'format': return vals.length ? formatter(s, vals)(Math.max(...vals)) : ''
    case 'legend': return { auto: 'Auto', direct: 'On lines', top: 'Top', none: 'None' }[s.legend]
    case 'refs': return String(s.lines.length)
    case 'notes': return String(s.notes.length)
    case 'source': return s.source || 'Empty'
    default: return isLine(s.type) ? `${s.marks.line}px` : { none: 'As typed', desc: 'Largest first', asc: 'Smallest first' }[s.marks.sort]
  }
}

const GROUPS: Part[][] = [['title', 'description', 'source'], ['series', 'marks', 'legend'], ['refs', 'notes'], ['values', 'labels', 'format']]

function Overview({ spec }: { spec: Spec }) {
  const [peek, setPeek] = useState<string | null>(null)
  const settings = activeSettings(spec)
  const checks = runChecks(spec).length
  const has = (p: Part) => p === 'series' || p === 'notes' || (p === 'refs' && hasLines(spec.type)) || settings.some((x) => x.part === p)
  const row = (p: Part) => <button key={p} data-part-row={p} className="row" onClick={() => openPart(p)}><span>{PARTS[p]}</span><em>{summary(spec, p)}</em><ChevronRight /></button>
  return <>
    <section>
      <h3>Type<em>{peek ?? TYPES.find((t) => t.id === spec.type)!.name}</em></h3>
      <div className="types" role="group" aria-label="Chart type" onPointerLeave={() => setPeek(null)}>
        {TYPES.map((t) => <button key={t.id} aria-label={t.name} aria-pressed={t.id === spec.type} onPointerEnter={() => setPeek(t.name)} onFocus={() => setPeek(t.name)} onBlur={() => setPeek(null)} onClick={() => put(['type'], t.id)}><Thumb spec={spec} type={t.id} /></button>)}
      </div>
    </section>
    <section>
      <h3>Theme</h3>
      <div className="themes">
        {THEMES.map((t) => (
          <button key={t.id} onClick={() => applyTheme(t.id)} aria-pressed={summary(spec, 'chart') === t.name}>
            <span style={{ background: t.style.background, color: t.style.text, fontFamily: t.style.font }}>Aa<i style={{ background: t.style.palette[0] }} /></span>{t.name}
          </button>
        ))}
      </div>
      <div className="rows">{row('chart')}</div>
    </section>
    {GROUPS.map((g, i) => <section key={i} className="rows">{g.filter(has).map(row)}</section>)}
    <section className="rows"><button className="row" data-part-row="checks" onClick={() => openPart('checks')}><span>Suggestions</span><em>{checks || 'None'}</em><ChevronRight /></button></section>
  </>
}

function Detail({ spec, part, flash }: { spec: Spec; part: Part; flash: string | null }) {
  const ends = part === 'values' ? axisEnds(spec, reach(spec, drawn(spec))) : {}
  const errors: Record<string, string | undefined> = { 'values.values.min': ends.minError, 'values.values.max': ends.maxError }
  return (
    <section className="settings">
      {part === 'chart' && <Sizes spec={spec} />}
      {part === 'series' && <Series spec={spec} />}
      {part === 'notes' && <Notes spec={spec} />}
      {part === 'refs' && <Lines spec={spec} />}
      {activeSettings(spec).filter((x) => x.part === part).map((x) => (
        <Fragment key={settingId(x)}>
          {x.group && <h3>{x.group}</h3>}
          <div className="setting" data-setting={settingId(x)} data-wide={['area', 'segment'].includes(x.control.kind) || undefined} data-flash={flash === settingId(x) || undefined}>
            {!(x.control.kind === 'area' && x.label === PARTS[part]) && <span>{x.label}</span>}
            <Field label={x.label} control={x.control} error={errors[settingId(x)]} value={getAt(spec, x.path)} onChange={(v) => put(x.path, v)} />
          </div>
          {errors[settingId(x)] && <p className="error" role="status">{errors[settingId(x)]}</p>}
        </Fragment>
      ))}
      {part === 'chart' && <Look spec={spec} />}
    </section>
  )
}

function Checks({ spec }: { spec: Spec }) {
  const checks = runChecks(spec)
  return (
    <section className="settings">
      {checks.length === 0 && <p className="hint">Nothing to fix. The chart has a title, a source, alt text and readable colors.</p>}
      {checks.map((c) => <div key={c.id} className="check"><p>{c.text}</p><button className="btn" onClick={() => (c.fix ? edit(c.fix.apply) : c.go ? (c.go.cell ? document.querySelector<HTMLElement>('.grid [aria-invalid]')?.focus() : jump(c.part, c.go.setting)) : openPart(c.part))}>{c.fix?.label ?? c.go?.label ?? `Open ${PARTS[c.part].toLowerCase()}`}</button>{c.dismiss && <button className="btn" onClick={() => edit(c.dismiss!.apply)}>{c.dismiss.label}</button>}</div>)}
    </section>
  )
}

/** Common places a chart ends up. Text and marks grow with the sheet, so it reads the same at each size. */
const SIZES: [string, number, number][] = [['Article', 720, 460], ['Slide', 1600, 900], ['Square', 1080, 1080], ['Portrait', 1080, 1350], ['Story', 1080, 1920]]
export function resize(width: number, height: number) {
  edit((s) => {
    const k = Math.min(width, height * 1.25) / Math.min(s.width, s.height * 1.25), scale = (n: number, lo: number, hi: number, step = 1) => Math.min(hi, Math.max(lo, Math.round((n * k) / step) * step))
    return {
      ...s, width, height,
      style: { ...s.style, titleSize: scale(s.style.titleSize, 14, 120), textSize: scale(s.style.textSize, 10, 48), padding: scale(s.style.padding, 0, 160) },
      marks: { ...s.marks, line: scale(s.marks.line, 1, 16, 0.5), dot: scale(s.marks.dot, 3, 40), radius: scale(s.marks.radius, 0, 24) },
    }
  })
}
function Sizes({ spec }: { spec: Spec }) {
  return <>
    <h3>Made for</h3>
    <div className="sizes">
      {SIZES.map(([name, w, h]) => (
        <button key={name} aria-pressed={spec.width === w && spec.height === h} title={`${w} × ${h}`} onClick={() => resize(w, h)}>
          <span><i style={{ width: (24 * w) / Math.max(w, h), height: (24 * h) / Math.max(w, h) }} /></span>{name}
        </button>
      ))}
    </div>
  </>
}

function Look({ spec }: { spec: Spec }) {
  const copied = useStore((s) => s.copiedStyle)
  const sight = useStore((s) => s.sight)
  return <>
    <h3>Palette</h3>
    <div className="palette">{spec.style.palette.map((c, i) => <ColorButton key={i} label={`Palette color ${i + 1}`} value={c} onChange={(v) => put(['style', 'palette'], spec.style.palette.map((x, j) => (j === i ? v : x)))} />)}</div>
    <h3>See the sheet as</h3>
    <Segment label="See the sheet as" value={sight} options={[{ value: 'normal', label: 'Normal' }, { value: 'blind', label: 'Color blind' }, { value: 'grey', label: 'Grey print' }]} onChange={(v) => useStore.setState({ sight: v })} />
    <h3>Reuse this style</h3>
    <div className="pair">
      <button className="btn" onClick={() => copyStyle(spec)}><Copy />Copy style</button>
      <button className="btn" disabled={!copied} onClick={pasteStyle}><ClipboardPaste />Paste style</button>
    </div>
    <button className="btn" onClick={() => { styleAll(spec.style); toast('Style used on every chart, ⌘Z to undo') }}><Check />Use on all charts</button>
  </>
}

function Series({ spec }: { spec: Spec }) {
  const picked = useStore((s) => s.picked)
  const d = dataOf(spec)
  const { names, byRow } = entities(spec, d)
  const plain = { ...spec, highlight: [] }
  const shown = [...new Set(names)].slice(0, 60)
  return <>
    <ul className="series">
      {shown.map((n) => {
        const own = spec.series[n] ?? {}
        const on = picked === 'series:' + n
        return (
          <li key={n} data-on={on || undefined} data-off={own.hidden || undefined}>
            <div>
              <ColorButton label={`Color for ${n}`} value={colorOf(plain, d, n)} onChange={(c) => put(['series', n, 'color'], c)} />
              <button className="name" onClick={() => pick('series:' + n)}>{n || 'Unnamed'}</button>
              <button className="icon" aria-pressed={spec.highlight.includes(n)} aria-label={`Emphasize ${n}`} title="Emphasize" onClick={() => toggleEmphasis(n)}><Highlighter /></button>
              {!byRow && <button className="icon" aria-label={own.hidden ? `Show ${n}` : `Hide ${n}`} title={own.hidden ? 'Show' : 'Hide'} onClick={() => put(['series', n, 'hidden'], !own.hidden)}>{own.hidden ? <EyeOff /> : <Eye />}</button>}
            </div>
            {on && isLine(spec.type) && spec.type !== 'area-stacked' && <div className="series-more">
              <Segment label="Dash" value={own.dash ?? 'solid'} options={[{ value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' }]} onChange={(v) => put(['series', n, 'dash'], v)} />
              <Field label={`Width of ${n}`} control={{ kind: 'slider', min: 1, max: 10, step: 0.5, unit: 'px' }} value={own.width ?? spec.marks.line} onChange={(v) => put(['series', n, 'width'], v)} />
            </div>}
          </li>
        )
      })}
    </ul>
    <p className="hint">{names.length > shown.length ? `First ${shown.length} shown. Click a mark on the chart to reach the others` : 'Emphasize one and the rest turn grey'}</p>
  </>
}

function Notes({ spec }: { spec: Spec }) {
  return <>
    {spec.notes.length === 0 && <p className="hint">Point out what matters, then drag the note into place</p>}
    {spec.notes.map((n, i) => (
      <div className="note" key={n.id}>
        <textarea className="field" rows={2} aria-label={`Note ${i + 1}`} value={n.text} placeholder="New note" autoFocus={n.text === ''} onFocus={() => pick('note:' + n.id)}
          onChange={(e) => edit((s) => ({ ...s, notes: s.notes.map((x) => (x.id === n.id ? { ...x, text: e.target.value } : x)) }), 'note' + n.id)} />
        <button className="icon" aria-label={`Delete note ${i + 1}`} onClick={() => removeNote(n.id)}><Trash2 /></button>
      </div>
    ))}
    <button className="btn" onClick={addNote}><Plus />Add a note</button>
  </>
}
export function addNote() {
  const id = crypto.randomUUID()
  edit((s) => ({ ...s, notes: [...s.notes, { id, text: '', x: 0.4, y: 0.45 }] }))
  pick('note:' + id)
}

function Lines({ spec }: { spec: Spec }) {
  if (!hasLines(spec.type)) return <p className="hint">This chart type has no axis to draw a target on. Try bars, columns or lines.</p>
  const set = (id: string, patch: { value?: string; label?: string }) =>
    edit((s) => ({ ...s, lines: s.lines.map((x) => (x.id === id ? { ...x, ...patch } : x)) }), 'line' + id + Object.keys(patch))
  return <>
    {spec.lines.length === 0 && <p className="hint">Show a goal, a limit or the average across the chart</p>}
    {spec.lines.map((x, i) => (
      <div className="ref" key={x.id}>
        <input className="field" aria-label={`Name of line ${i + 1}`} value={x.label} placeholder={x.value === 'average' ? 'Average' : 'Target'} onChange={(e) => set(x.id, { label: e.target.value })} />
        {x.value === 'average' ? <span className="hint">Auto</span>
          : <input className="field" inputMode="decimal" aria-label={`Value of line ${i + 1}`} aria-invalid={(x.value !== '' && typedNumber(x.value) === null) || undefined} value={x.value} placeholder="Value" autoFocus={x.value === ''} onChange={(e) => set(x.id, { value: e.target.value })} />}
        <button className="icon" aria-label={`Delete line ${i + 1}`} onClick={() => removeLine(x.id)}><Trash2 /></button>
      </div>
    ))}
    <div className="pair">
      <button className="btn" onClick={() => addLine('')}><Plus />Target</button>
      <button className="btn" onClick={() => addLine('average')}><Plus />Average</button>
    </div>
  </>
}
export function addLine(value: string) {
  edit((s) => ({ ...s, lines: [...s.lines, { id: crypto.randomUUID(), value, label: '' }] }))
  openPart('refs')
}
