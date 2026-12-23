import { Highlighter, Pencil, Trash2, TriangleAlert } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { runChecks } from '../chart/checks'
import { dataOf } from '../chart/data'
import { colorOf, render } from '../chart/render'
import { SIZE, type Spec } from '../chart/types'
import { PARTS, type Part } from '../chart/settings'
import { edit, mark, openPart, pick, put, rewind, settle, useChart, useStore } from '../store'
import { ColorButton } from './controls'
import { toast } from './toast'

type Box = { x: number; y: number; w: number; h: number; point?: boolean }
const EDITABLE = ['title', 'description', 'source', 'note']
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export const toggleEmphasis = (name: string) => edit((s) => ({
  ...s, highlight: s.highlight.includes(name) ? s.highlight.filter((n) => n !== name) : [...s.highlight, name],
}))
export const removeNote = (id: string) => { edit((s) => ({ ...s, notes: s.notes.filter((n) => n.id !== id) })); pick(null) }

export const removeLine = (id: string) => { edit((s) => ({ ...s, lines: s.lines.filter((n) => n.id !== id) })); pick(null) }

const textOf = (s: Spec, id: string) =>
  id.startsWith('note:') ? s.notes.find((n) => 'note:' + n.id === id)?.text ?? '' : String(s[id as 'title'] ?? '')
function writeText(id: string, value: string) {
  if (!id.startsWith('note:')) return put([id], value)
  edit((s) => ({ ...s, notes: s.notes.map((n) => ('note:' + n.id === id ? { ...n, text: value } : n)) }), id)
}

export function Canvas() {
  const spec = useChart()
  const picked = useStore((s) => s.picked)
  const area = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState({ w: 800, h: 500 })
  const [boxes, setBoxes] = useState<Box[]>([])
  const [hover, setHover] = useState<Box[]>([])
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const sight = useStore((s) => s.sight)
  const last = useRef<string | null>(null)
  const undoText = useRef<ReturnType<typeof mark>>(null)
  const warning = useMemo(() => runChecks(spec).find((c) => c.serious), [spec])
  const html = useMemo(() => ({ __html: render(spec, { edit: true }) }), [spec])
  const scale = Math.min(1, (room.w - 112) / spec.width, (room.h - 96) / spec.height)

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setRoom({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(area.current!)
    return () => ro.disconnect()
  }, [])

  const find = (id: string): Box[] => {
    const p = paper.current!.getBoundingClientRect()
    const box = (el: Element, point = false) => {
      const r = el.getBoundingClientRect()
      return { x: r.x - p.x, y: r.y - p.y, w: r.width, h: r.height, point }
    }
    return [...paper.current!.querySelectorAll(`[data-part="${CSS.escape(id)}"]`)].flatMap((el) => {
      // A line is marked at its data points. A box around it would cover its neighbours.
      const points = el.querySelectorAll('circle[fill=transparent][data-tip]')
      return points.length > 1 ? [...points].map((c) => box(c, true)) : [box(el)]
    }).filter((b) => b.w + b.h > 0)
  }
  useLayoutEffect(() => { setBoxes(picked && picked !== 'chart' ? find(picked) : []); setHover([]); setTip(null) }, [picked, spec, scale])
  useEffect(() => { if (editing && editing !== picked) setEditing(null) }, [picked, editing])

  const partAt = (t: EventTarget) => (t as Element).closest?.('[data-part]')?.getAttribute('data-part') ?? null

  function down(e: React.PointerEvent) {
    if (e.button !== 0) return
    const id = partAt(e.target)
    pick(id)
    if (!id?.startsWith('note:')) return
    const note = spec.notes.find((n) => 'note:' + n.id === id)!
    drag(e, (dx, dy) => edit((s) => ({
      ...s, notes: s.notes.map((n) => (n.id === note.id ? { ...n, x: clamp(note.x + dx / spec.width, 0, 0.98), y: clamp(note.y + dy / spec.height, 0.03, 0.99) } : n)),
    }), 'drag' + id))
  }
  /** Arrow keys walk through the parts of the chart, and move a note once it is picked. */
  function key(e: React.KeyboardEvent) {
    if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (dir && picked?.startsWith('note:')) {
      e.preventDefault()
      const far = e.shiftKey ? 10 : 1
      return edit((s) => ({ ...s, notes: s.notes.map((n) => ('note:' + n.id === picked ? { ...n, x: clamp(n.x + (dir[0] * far) / s.width, 0, 0.98), y: clamp(n.y + (dir[1] * far) / s.height, 0.03, 0.99) } : n)) }), 'nudge' + picked)
    }
    if (dir) {
      e.preventDefault()
      const ids = [...new Set([...paper.current!.querySelectorAll('[data-part]')].map((el) => el.getAttribute('data-part')!))].filter((id) => id !== 'chart')
      const from = ids.indexOf(picked ?? last.current ?? ''), step = dir[0] + dir[1]
      last.current = ids[from < 0 ? 0 : (from + step + ids.length) % ids.length]
      return pick(last.current)
    }
    if (e.key === 'Enter' && picked) {
      e.preventDefault()
      if (EDITABLE.includes(kind)) setEditing(picked)
      else document.querySelector<HTMLElement>('.quick button, .inspector > header button')?.focus()
    }
  }
  function drag(e: React.PointerEvent, move: (dx: number, dy: number) => void) {
    const [x, y] = [e.clientX, e.clientY]
    const on = (m: PointerEvent) => move((m.clientX - x) / scale, (m.clientY - y) / scale)
    settle()
    const off = () => { settle();  window.removeEventListener('pointermove', on); window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off) }
    window.addEventListener('pointermove', on)
    window.addEventListener('pointerup', off)
    window.addEventListener('pointercancel', off)
  }
  function resize(e: React.PointerEvent, ax: number, ay: number) {
    e.preventDefault()
    const { width, height } = spec
    // The paper stays centred, so an edge moves half as far as the size changes.
    drag(e, (dx, dy) => edit((s) => ({
      ...s, width: clamp(Math.round(width + dx * 2 * ax), ...SIZE.width), height: clamp(Math.round(height + dy * 2 * ay), ...SIZE.height),
    }), 'resize'))
  }
  function over(e: React.PointerEvent) {
    if (e.buttons) return
    const id = partAt(e.target)
    setHover(id && id !== 'chart' && id !== picked ? find(id) : [])
    const text = (e.target as Element).getAttribute('data-tip')
    const p = paper.current!.getBoundingClientRect()
    setTip(text ? { x: e.clientX - p.x, y: e.clientY - p.y, text } : null)
  }

  const kind = picked?.split(':')[0] ?? ''
  const name = picked?.slice(kind.length + 1) ?? ''
  const first = boxes.length ? boxes.reduce((a, b) => (b.y < a.y ? b : a)) : null
  const edBox = editing && first
  const size = spec.style

  return (
    <div className="desk" ref={area} onPointerDown={(e) => e.target === e.currentTarget && pick(null)}>
      <div className="paper" style={{ width: spec.width * scale, height: spec.height * scale }}>
        <div ref={paper} className="paper-svg" data-sight={sight} tabIndex={0} role="group" aria-roledescription="chart editor" aria-label="Chart. Arrow keys pick a part, Enter changes it" onKeyDown={key} onPointerDown={down} onPointerMove={over} onPointerLeave={() => { setHover([]); setTip(null) }}
          onDoubleClick={() => EDITABLE.includes(kind) && setEditing(picked)} dangerouslySetInnerHTML={html} />
        {hover.map((b, i) => <Mark key={i} box={b} />)}
        {!editing && boxes.map((b, i) => <Mark key={i} box={b} picked />)}

        {first && !editing && (kind === 'series' || kind === 'ref' || EDITABLE.includes(kind)) && (
          <div className="quick" style={{ left: clamp(first.x + first.w / 2, 90, spec.width * scale - 90), top: first.y - 12 }}>
            {kind === 'series' && <>
              <ColorButton label={`Color for ${name}`} value={colorOf({ ...spec, highlight: [] }, dataOf(spec), name)} onChange={(c) => put(['series', name, 'color'], c)} />
              <button aria-pressed={spec.highlight.includes(name)} onClick={() => toggleEmphasis(name)}><Highlighter />{spec.highlight.includes(name) ? 'Remove emphasis' : 'Emphasize'}</button>
            </>}
            {EDITABLE.includes(kind) && <button onClick={() => setEditing(picked)}><Pencil />Edit text</button>}
            {kind === 'ref' && <button onClick={() => removeLine(name)}><Trash2 />Delete line</button>}
            {kind === 'note' && <button onClick={() => removeNote(name)} aria-label="Delete note"><Trash2 /></button>}
          </div>
        )}

        {edBox && (
          <textarea className="inline-edit" autoFocus aria-label={`Edit ${kind}`} value={textOf(spec, editing)}
            onFocus={(e) => { undoText.current = mark(); e.target.select() }} onChange={(e) => writeText(editing, e.target.value)} onBlur={() => setEditing(null)}
            onKeyDown={(e) => { if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') rewind(undoText.current!); setEditing(null); paper.current?.focus() } }}
            style={{
              left: edBox.x - 7, top: edBox.y - 7, width: kind === 'note' ? Math.max(200, edBox.w + 40) : (spec.width - size.padding * 2) * scale + 14, height: Math.max(edBox.h, 20) + 16,
              fontFamily: size.font, fontSize: (kind === 'title' ? size.titleSize : size.textSize + 1) * scale, fontWeight: kind === 'title' ? size.titleWeight : 400,
              lineHeight: kind === 'title' ? 1.16 : 1.4, color: size.text, background: size.background,
            }} />
        )}
        {tip && <div className="tip" style={{ left: tip.x, top: tip.y - 14 }}>{tip.text}</div>}
        <i className="grip e" onPointerDown={(e) => resize(e, 1, 0)} />
        <i className="grip s" onPointerDown={(e) => resize(e, 0, 1)} />
        <i className="grip se" onPointerDown={(e) => resize(e, 1, 1)} />
        {['tl', 'tr', 'bl', 'br'].map((c) => <i key={c} className={`crop ${c}`} />)}
        <Dimension side="width" />
        <Dimension side="height" />
      </div>
      <span className="unseen" role="status">{picked && kind !== 'chart' ? [PARTS[({ note: 'notes', ref: 'refs' }[kind] ?? kind) as Part], ['note', 'title', 'description', 'source'].includes(kind) ? textOf(spec, picked) || 'empty' : kind === 'series' ? name : ''].filter(Boolean).join(', ') : ''}</span>
      <svg width="0" height="0" aria-hidden><filter id="see-blind"><feColorMatrix values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0" /></filter></svg>
      {sight !== 'normal' && <button className="btn sight" onClick={() => useStore.setState({ sight: 'normal' })}>{sight === 'blind' ? 'Seen as color blind' : 'Seen as grey print'}, back to normal</button>}
      {warning && sight === 'normal' && <button className="btn sight" onClick={() => openPart('checks')}><TriangleAlert />{warning.text}</button>}
      {scale < 0.995 && <span className="zoom">{Math.round(scale * 100)}%</span>}
    </div>
  )
}

const Mark = ({ box: b, picked }: { box: Box; picked?: boolean }) => b.point
  ? <div className="vertex" data-picked={picked || undefined} style={{ left: b.x + b.w / 2, top: b.y + b.h / 2 }} />
  : <div className="outline" data-picked={picked || undefined} style={{ left: b.x - 4, top: b.y - 4, width: b.w + 8, height: b.h + 8 }} />

/** Sheet size, written at the edge it measures and editable in place. */
function Dimension({ side }: { side: 'width' | 'height' }) {
  const value = useChart()[side]
  const [draft, setDraft] = useState<string | null>(null)
  const [lo, hi] = SIZE[side]
  return (
    <input className={`dim ${side}`} aria-label={`Sheet ${side} in pixels`} inputMode="numeric" value={draft ?? value} onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setDraft(null) }}
      onBlur={() => { const n = parseInt(draft ?? ''); if (Number.isFinite(n)) { put([side], clamp(n, lo, hi)); if (n < lo || n > hi) toast(`Sheet ${side} goes from ${lo} to ${hi}`) } setDraft(null) }} />
  )
}
