import { BezierCurve, CaretRight, EyeSlash, GridFour, Highlighter, NotePencil, PencilSimple, Tag, TextAlignCenter, TextAlignLeft, TextAlignRight, TextB, Trash } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { bare, dataOf } from '../chart/data'
import { colorOf, entities, plotData } from '../chart/render'
import { fitSize } from '../chart/themes'
import { hasPoints, type Note, type Spec } from '../chart/types'
import { edit, pick, put, write } from '../store'
import { colorSeries, removeBand, removeLine, removeNote, toggleEmphasis } from './Canvas'
import { ColorButton } from './controls'
import { addNote, dropFrom, togglePoint } from './Inspector'

export interface Spot { row: string; col: string }

const Do = ({ name, on, act, children }: { name: string; on?: boolean; act: () => void; children: ReactNode }) =>
  <button className="icon" aria-label={name} title={name} aria-pressed={on} onClick={act}>{children}</button>

/** The few things people change most about what is picked, right beside it. The card has the rest. */
export function Toolbar({ spec, picked, spot, onSpot, style }: { spec: Spec; picked: string; spot: Spot | null; onSpot: (s: Spot | null) => void; style: React.CSSProperties }) {
  const kind = picked.split(':')[0], id = picked.slice(kind.length + 1)
  const tools = kind === 'series' ? <Series spec={spec} name={id} spot={spot} /> : kind === 'note' ? <NoteTools spec={spec} id={id} />
    : kind === 'title' || kind === 'description' || kind === 'source' ? <Text spec={spec} kind={kind} />
    : kind === 'values' || kind === 'labels' ? <Do name="Gridlines" on={spec[kind].grid} act={() => put([kind, 'grid'], !spec[kind].grid)}><GridFour /></Do>
    : drops[kind] ? <Do name="Delete" act={() => drops[kind](id)}><Trash /></Do> : null
  if (!tools) return null
  return (
    <div className="popup near" role="toolbar" aria-label="Tools for what is picked" style={style} onPointerDown={(e) => e.stopPropagation()}>
      {kind === 'series' && <span className="crumbs">
        <button onClick={() => pick(null)}>Chart</button><CaretRight />
        {spot ? <><button onClick={() => onSpot(null)}>{bare(id) || 'Unnamed'}</button><CaretRight /><b>{bare(spot.row === id ? spot.col : spot.row)}</b></> : <b>{bare(id) || 'Unnamed'}</b>}
      </span>}
      {tools}
    </div>
  )
}

const drops: Record<string, (id: string) => void> = { ref: (id) => removeLine(id), band: (id) => removeBand(id), overlay: (id) => dropFrom('overlays', id), fill: (id) => dropFrom('fills', id) }

function Series({ spec, name, spot }: { spec: Spec; name: string; spot: Spot | null }) {
  const { byRow } = entities(spec, dataOf(spec)), labelled = !!spot && spec.points.some((p) => p.row === spot.row && p.col === spot.col)
  if (spot) return <>
    {hasPoints(spec.type) && !spec.panels && <Do name="Label this value" on={labelled} act={() => togglePoint(spot)}><Tag /></Do>}
    <Do name="Add a note here" act={() => addNote(spot)}><NotePencil /></Do>
  </>
  return <>
    {spec.type !== 'region-map' && <ColorButton label="Color" value={colorOf({ ...spec, highlight: [] }, plotData(spec), name)} onChange={(c) => colorSeries(name, c)} />}
    <Do name="Emphasize" on={spec.highlight.includes(name)} act={() => toggleEmphasis(name)}><Highlighter /></Do>
    <Do name="Add a note here" act={() => addNote()}><NotePencil /></Do>
    {!byRow && <Do name="Hide" act={() => { put(['series', name, 'hidden'], true); pick(null) }}><EyeSlash /></Do>}
  </>
}

const NEXT = { left: 'center', center: 'right', right: 'left' } as const
const ALIGN = { left: <TextAlignLeft />, center: <TextAlignCenter />, right: <TextAlignRight /> }
function NoteTools({ spec, id }: { spec: Spec; id: string }) {
  const n = spec.notes.find((x) => x.id === id)
  if (!n) return null
  const set = (patch: Partial<Note>) => edit((s) => ({ ...s, notes: s.notes.map((x) => (x.id === id ? { ...x, ...patch } : x)) }), 'note' + id + Object.keys(patch))
  return <>
    <Do name="Write" act={() => write('note:' + id)}><PencilSimple /></Do>
    <ColorButton label="Color" value={n.color || spec.style.text} onChange={(color) => set({ color })} />
    <Do name="Bold" on={n.bold} act={() => set({ bold: !n.bold })}><TextB /></Do>
    <Do name={`Aligned ${n.align}`} act={() => set({ align: NEXT[n.align] })}>{ALIGN[n.align]}</Do>
    {n.to && <Do name="Curved arrow" on={n.to.bend} act={() => set({ to: { ...n.to!, bend: !n.to!.bend } })}><BezierCurve /></Do>}
    <Do name="Delete" act={() => removeNote(id)}><Trash /></Do>
  </>
}

function Text({ spec, kind }: { spec: Spec; kind: 'title' | 'description' | 'source' }) {
  const size = (by: number) => put(['style', 'titleSize'], fitSize(spec.style.titleSize + by, 14, 120))
  return <>
    <Do name="Write" act={() => write(kind)}><PencilSimple /></Do>
    {kind === 'title' && <><Do name="Smaller" act={() => size(-2)}><small>A</small></Do><Do name="Larger" act={() => size(2)}><span>A</span></Do></>}
    {kind !== 'source' && <Do name="Centered" on={spec.style.align === 'center'} act={() => put(['style', 'align'], spec.style.align === 'center' ? 'left' : 'center')}><TextAlignCenter /></Do>}
  </>
}
