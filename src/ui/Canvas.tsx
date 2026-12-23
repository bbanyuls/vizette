import { Minus, Plus, Question, Warning } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useMaps } from './Chart'
import { runChecks } from '../chart/checks'
import { entities, isMuted, formatter, plotData, render, settled, typedNumber, type Hold, type Spots } from '../chart/render'
import { together } from '../chart/tip'
import { sparkline } from '../chart/told'
import { runs } from '../chart/words'
import { onColor } from '../chart/color'
import { hasPoints, isLine, SIZE, type Note, type Spec } from '../chart/types'
import { setAt, partName, type Part } from '../chart/settings'
import { guided } from '../chart/guides'
import { asOpened, edit, openPart, pick, put, settle, useChart, useStore, write } from '../store'
import { Inspector, resize as sheetTo, togglePoint } from './Inspector'
import { scrub } from './scrub'
import { Toolbar, type Spot } from './Toolbar'
import { WordBar } from './Words'
import { toast } from './toast'

type Box = { x: number; y: number; w: number; h: number; point?: boolean }
const CAPTIONS = ['title', 'description', 'source']
const EDITABLE = [...CAPTIONS, 'note']
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// A deliberate color choice should be visible immediately and undo in one step.
export const colorSeries = (name: string, color: string) => edit(s => {
  const next = setAt(s, ['series', name, 'color'], color)
  if (s.highlight.length && isMuted(s, entities(s, plotData(s)).names, name)) next.highlight = [...s.highlight, name]
  return next
}, 'series.' + name + '.color')

export const toggleEmphasis = (name: string) => edit((s) => ({
  ...s, highlight: s.highlight.includes(name) ? s.highlight.filter((n) => n !== name) : [...s.highlight, name],
}))
export const removeNote = (id: string) => { edit((s) => ({ ...s, notes: s.notes.filter((n) => n.id !== id) })); pick(null) }

export const removeBand = (id: string) => { edit((s) => ({ ...s, bands: s.bands.filter((n) => n.id !== id) })); pick(null) }
export const removeLine = (id: string) => { edit((s) => ({ ...s, lines: s.lines.filter((n) => n.id !== id) })); pick(null) }

const textOf = (s: Spec, id: string) =>
  id.startsWith('note:') ? s.notes.find((n) => 'note:' + n.id === id)?.text ?? '' : String(s[id as 'title'] ?? '')
function writeText(id: string, value: string) {
  if (!id.startsWith('note:')) return put([id], value)
  edit((s) => ({ ...s, notes: s.notes.map((n) => ('note:' + n.id === id ? { ...n, text: value } : n)) }), id)
}

/** The smallest of 1, 2, 5, 10, 20 and so on that is not less. */
function roundest(n: number) { const ten = 10 ** Math.floor(Math.log10(n || 1)); return [1, 2, 5, 10].map((k) => k * ten).find((k) => k >= n * 0.999)! }

/** The value drawn closest to a place on the sheet. */
function nearest(spots: Spots, x: number, y: number, most: number) {
  let best: { row: string; col: string; at: [number, number] } | null = null, least = most
  for (const [key, at] of spots) { const far = Math.hypot(at[0] - x, at[1] - y); if (far < least) { const [row, col] = key.split('\0'); least = far; best = { row, col, at } } }
  return best
}

/** Space beside the sheet for the settings card and the height label. */
const CARD = 296, GAP = 56

const pen = document.createElement('canvas').getContext('2d')!
/** How far below the top of a line of text its letters stand. */
function baseline(font: string, weight: number, size: number, lead: number) {
  pen.font = `${weight} ${size}px '${font}'`
  // Browsers lay out lines with whole pixels above and below the letters.
  const m = pen.measureText('A'), up = Math.round(m.fontBoundingBoxAscent), down = Math.round(m.fontBoundingBoxDescent)
  return Math.floor((lead * size - up - down) / 2) + up
}

export function Canvas({ onData, onSearch }: { onSearch: () => void; onData: () => void }) {
  const own = useChart(), trial = useStore((s) => s.peek), spec = trial ?? own
  const picked = useStore((s) => s.picked)
  const area = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState({ w: 0, h: 0 })
  const [boxes, setBoxes] = useState<Box[]>([])
  const [hover, setHover] = useState<Box[]>([])
  const [tip, setTip] = useState<{ x: number; y: number; text: string; spark: string; all: ReturnType<typeof together> } | null>(null)
  const editing = useStore((s) => s.editing), setEditing = (id: string | null) => useStore.setState({ editing: id })
  const sight = useStore((s) => s.sight)
  const last = useRef<string | null>(null)
  /** One value of the picked series, and the lines a dragged note is held by. */
  const [spot, setSpot] = useState<Spot | null>(null)
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({})
  /** Something is being dragged, so the tools for it are out of the way. */
  const [moving, setMoving] = useState(false)
  /** A target on its way to another value. */
  const [pull, setPull] = useState<{ side: 'x' | 'y'; at: number; text: string } | null>(null)
  const maps = useMaps(), warning = useMemo(() => runChecks(own).find((c) => c.serious), [own, maps])
  /** A title that is about to be written has its room already, so nothing moves with the first letter. */
  const blank = (editing === 'title' || editing === 'description') && !spec[editing] ? editing : ''
  const [html, spots, holds] = useMemo(() => { const spots: Spots = new Map(), holds = new Map<string, Hold>(); return [{ __html: render(blank ? { ...spec, [blank]: '\u00a0' } : spec, { edit: true, spots, holds }) }, spots, holds] as const }, [spec, maps, blank])
  const carded = useStore((s) => s.part !== null)
  // The zoom always leaves room for the card, so the chart keeps its size when the card opens.
  const fit = Math.min(1.6, (room.w - CARD - GAP - 48) / spec.width, (room.h - 104) / spec.height)
  /** While an edge is dragged the sheet stays where it is, so the edge follows the pointer. */
  const [held, setHeld] = useState<{ scale: number; x: number; y: number } | null>(null)
  /** Closer than the whole sheet, and how far it is moved from the middle. */
  const [near, setNear] = useState<{ scale: number; x: number; y: number } | null>(null)
  useEffect(() => setNear(null), [spec.id])
  const scale = held?.scale ?? near?.scale ?? fit, pan = near ?? { x: 0, y: 0 }
  const side = (room.w - spec.width * scale) / 2, above = (room.h - spec.height * scale) / 2
  const rest = (room.w - spec.width * (near ? fit : scale)) / 2, aside = carded ? Math.max(0, CARD + GAP + 16 - rest) : 0
  const shift = held ? side - held.x : aside
  const farthest = (k: number) => ({ x: (spec.width * k + room.w) / 2 - 120, y: (spec.height * k + room.h) / 2 - 80 })
  /** Comes closer to a place on the desk, which stays under the pointer. Some of the sheet is always in view. */
  const zoom = (to: number, at = { x: room.w / 2 - aside, y: room.h / 2 }, by = { x: 0, y: 0 }) => {
    const k = clamp(to, Math.min(fit, 0.25), 6), mid = { x: room.w / 2 - aside, y: room.h / 2 }, x = at.x - mid.x - ((at.x - mid.x - pan.x) * k) / scale - by.x, y = at.y - mid.y - ((at.y - mid.y - pan.y) * k) / scale - by.y
    const far = farthest(k)
    setNear({ scale: k, x: clamp(x, -far.x, far.x), y: clamp(y, -far.y, far.y) })
  }
  /** The desk is held while the space bar is down, and moves with the pointer. A button that was clicked keeps the focus, but only the keyboard presses it with the space bar. */
  const [grab, setGrab] = useState(false)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== ' ' || (e.target as Element).closest?.('input, textarea, select, [role=dialog], [contenteditable]' + (document.documentElement.dataset.by === 'keys' ? ', button, a' : '')) || document.querySelector('[role=dialog]')) return
      e.preventDefault()
      setGrab(e.type === 'keydown')
    }
    const off = () => setGrab(false)
    // Let go anywhere, also when a button has the keyboard by then.
    const up = (e: KeyboardEvent) => e.key === ' ' && off()
    window.addEventListener('keydown', on); window.addEventListener('keyup', up); window.addEventListener('blur', off)
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', up); window.removeEventListener('blur', off) }
  }, [])
  const haul = (e: React.PointerEvent) => {
    if (!(grab && e.button === 0) && e.button !== 1) return
    e.preventDefault(); e.stopPropagation()
    const el = area.current!, from = { x: e.clientX, y: e.clientY }, start = pan
    el.dataset.moving = ''
    const on = (m: PointerEvent) => { const far = farthest(scale); setNear({ scale, x: clamp(start.x + m.clientX - from.x, -far.x, far.x), y: clamp(start.y + m.clientY - from.y, -far.y, far.y) }) }
    const off = () => { delete el.dataset.moving; window.removeEventListener('pointermove', on); window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off) }
    window.addEventListener('pointermove', on); window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off)
  }
  const wheel = useRef<(e: WheelEvent) => void>(() => {})
  wheel.current = (e) => {
    if ((e.target as Element).closest('.inspector')) return
    const a = area.current!.getBoundingClientRect()
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(scale * Math.exp(-e.deltaY * (Math.abs(e.deltaY) < 40 ? 0.01 : 0.002)), { x: e.clientX - a.x, y: e.clientY - a.y }) }
    else if (near) { e.preventDefault(); zoom(scale, undefined, e.shiftKey ? { x: e.deltaY, y: 0 } : { x: e.deltaX, y: e.deltaY }) }
  }
  // React listens to the wheel without a way to stop the page from zooming itself.
  useEffect(() => { const el = area.current!, on = (e: WheelEvent) => wheel.current(e); el.addEventListener('wheel', on, { passive: false }); return () => el.removeEventListener('wheel', on) }, [])

  // Measured before the first paint, so the sheet appears in its place instead of sliding there.
  useLayoutEffect(() => {
    const measure = () => setRoom({ w: area.current!.clientWidth, h: area.current!.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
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
  useLayoutEffect(() => { setBoxes(picked && picked !== 'chart' ? find(picked) : []); setHover([]); setTip(null) }, [picked, spec, scale, blank])
  useEffect(() => { if (editing && editing !== picked) setEditing(null) }, [picked, editing])
  useEffect(() => setSpot(null), [picked, own.type])

  const partAt = (t: EventTarget) => (t as Element).closest?.('[data-part]')?.getAttribute('data-part') ?? null

  /** When the field of an empty text was opened. The second press of a double click lands beside it, because the chart makes room. */
  const opened = useRef(0), justOpened = () => editing !== null && performance.now() - opened.current < 500

  function down(e: React.PointerEvent) {
    if (e.button !== 0 || justOpened()) return
    let id = partAt(e.target)
    // Where lines run close together, the point nearest to the pointer decides, and the picked line keeps its own.
    if (id?.startsWith('series:') && isLine(spec.type) && !spec.panels) {
      const p = paper.current!.getBoundingClientRect(), x = (e.clientX - p.x) / scale, y = (e.clientY - p.y) / scale, own = kind === 'series' && nearest(new Map([...spots].filter(([k]) => k.split('\0')[1] === name)), x, y, 8 / scale)
      const near = own || nearest(spots, x, y, 8 / scale)
      if (near) id = 'series:' + near.col
    }
    const hold = id?.startsWith('ref:') ? holds.get(id.slice(4)) : undefined
    if (hold) {
      const values = plotData(spec).series.flatMap((x) => x.values).filter((n) => n !== null), whole = values.every(Number.isInteger) && Math.max(...values) - Math.min(...values) > 10
      const step = Math.max(whole ? 1 : 0, roundest(4 * Math.abs(hold.value(hold.at + 1 / scale) - hold.value(hold.at))))
      let to: string | null = null
      pick(id)
      return drag(e, (dx, dy, free) => {
        const at = hold.at + (hold.side === 'y' ? dy : dx), exact = hold.value(at), value = free ? +exact.toPrecision(6) : +(Math.round(exact / step) * step).toPrecision(12)
        if (to === null && Math.hypot(dx, dy) * scale < 3) return
        // 1.234 is read as a thousand, so a third decimal never stands at the end.
        to = typedNumber(String(value)) === value ? String(value) : value.toFixed(4)
        setPull({ side: hold.side, at, text: formatter(spec, [value])(value) })
      }, () => { setPull(null); if (to !== null) edit((s) => ({ ...s, lines: s.lines.map((x) => ('ref:' + x.id === id ? { ...x, value: to! } : x)) })) })
    }
    if (!id?.startsWith('note:')) {
      // The first click picks a series, the next one a value of it.
      if (id === picked && kind === 'series') {
        const p = paper.current!.getBoundingClientRect(), near = nearest(new Map([...spots].filter(([k]) => k.split('\0').includes(name))), (e.clientX - p.x) / scale, (e.clientY - p.y) / scale, 60)
        return setSpot(near && { row: near.row, col: near.col })
      }
      return pick(id)
    }
    // Opening the card moves the sheet, so a closed card waits until the note is dropped.
    if (carded) pick(id); else useStore.setState({ picked: id })
    const note = settled(spec.notes.find((n) => 'note:' + n.id === id)!, spots, spec)
    const words = find(id)[0], others = spec.notes.filter((n) => n.id !== note.id).map((n) => settled(n, spots, spec))
    drag(e, (dx, dy, free) => {
      const to = { x: note.x * spec.width + dx, y: note.y * spec.height + dy }
      const held = free || !words ? { ...to, at: {} } : guided(to, { left: words.x / scale - note.x * spec.width, width: words.w / scale }, others.map((n) => ({ x: n.x * spec.width, y: n.y * spec.height })), spec, 5 / scale)
      setGuides(held.at)
      edit((s) => ({ ...s, notes: s.notes.map((n) => (n.id === note.id ? { ...note, x: clamp(held.x / spec.width, 0, 0.98), y: clamp(held.y / spec.height, 0.03, 0.99) } : n)) }), 'drag' + id)
    }, () => { setGuides({}); if (!carded) pick(id) })
  }
  /** Arrow keys walk through the parts of the chart, and move a note once it is picked. */
  function key(e: React.KeyboardEvent) {
    if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (dir && picked?.startsWith('note:')) {
      e.preventDefault()
      const far = e.shiftKey ? 10 : 1
      return edit((s) => ({ ...s, notes: s.notes.map((old) => { if ('note:' + old.id !== picked) return old; const n = settled(old, spots, s); return { ...n, x: clamp(n.x + (dir[0] * far) / s.width, 0, 0.98), y: clamp(n.y + (dir[1] * far) / s.height, 0.03, 0.99) } }) }), 'nudge' + picked)
    }
    if (dir) {
      e.preventDefault()
      const ids = [...new Set([...paper.current!.querySelectorAll('[data-part]')].map((el) => el.getAttribute('data-part')!))].filter((id) => id !== 'chart')
      const from = ids.indexOf(picked ?? last.current ?? ''), step = dir[0] + dir[1]
      last.current = ids[from < 0 ? 0 : (from + step + ids.length) % ids.length]
      return pick(last.current)
    }
    if (!e.metaKey && !e.ctrlKey && (e.key === '+' || e.key === '-' || e.key === '0')) return e.key === '0' ? setNear(null) : zoom(e.key === '+' ? scale * 1.25 : scale / 1.25)
    if (e.key === 'Enter' && picked) {
      e.preventDefault()
      if (EDITABLE.includes(kind)) setEditing(picked)
      else document.querySelector<HTMLElement>('.inspector .panel :is(input, textarea, button)')?.focus()
    }
  }
  function drag(e: React.PointerEvent, move: (dx: number, dy: number, free: boolean) => void, done: () => void) {
    const [x, y] = [e.clientX, e.clientY]
    const on = (m: PointerEvent) => { if (Math.hypot(m.clientX - x, m.clientY - y) > 2) setMoving(true); move((m.clientX - x) / scale, (m.clientY - y) / scale, m.metaKey || m.ctrlKey) }
    settle()
    const off = () => { settle(); setMoving(false); done(); window.removeEventListener('pointermove', on); window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off) }
    window.addEventListener('pointermove', on)
    window.addEventListener('pointerup', off)
    window.addEventListener('pointercancel', off)
  }
  function resize(e: React.PointerEvent, ax: number, ay: number) {
    e.preventDefault()
    const { width, height } = spec
    setHeld({ scale, x: side - shift + pan.x, y: above + pan.y })
    drag(e, (dx, dy) => edit((s) => ({
      ...s, width: clamp(Math.round(width + dx * ax), ...SIZE.width), height: clamp(Math.round(height + dy * ay), ...SIZE.height),
    }), 'resize'), () => setHeld(null))
  }
  function over(e: React.PointerEvent) {
    if (e.buttons) return
    const id = partAt(e.target)
    setHover(id && id !== 'chart' && id !== picked ? find(id) : [])
    // The fill of an area may lie over the points of another.
    const under = document.elementsFromPoint(e.clientX, e.clientY), on = under.filter((el) => el.matches('.paper-svg circle[data-c]')).map((el) => { const b = el.getBoundingClientRect(); return { el, far: Math.hypot(b.x + b.width / 2 - e.clientX, b.y + b.height / 2 - e.clientY) } }).sort((a, b) => a.far - b.far)[0]?.el ?? under.map((el) => el.closest('.paper-svg [data-tip]')).find((el) => el !== null) ?? (e.target as Element), text = spec.tip.show === 'none' ? null : on.getAttribute('data-tip')
    const p = paper.current!.getBoundingClientRect()
    setTip(text ? { x: e.clientX - p.x, y: e.clientY - p.y, text, spark: on.getAttribute('data-spark') ?? '', all: together(on) } : null)
  }

  const kind = picked?.split(':')[0] ?? ''
  const name = picked?.slice(kind.length + 1) ?? ''
  const first = boxes.length ? boxes.reduce((a, b) => (b.y < a.y ? b : a)) : null
  const edBox = editing && first
  const size = spec.style
  /** The words selected in the text being written. All of it is a job for the settings of the text. */
  const [chosen, setChosen] = useState('')
  const mirror = useRef<HTMLDivElement>(null)
  const written = editing ? textOf(spec, editing) : '', phrase = editing && editing !== 'source' && chosen !== written.trim() && written.includes(chosen) ? chosen : ''
  const wide = kind === 'note' && edBox ? Math.max(200, edBox.w + 40) : (spec.width - size.padding * 2) * scale + 14, high = edBox ? Math.max(edBox.h, 20) + (kind === 'title' ? 9 : 16) : 0
  const letter = (kind === 'title' ? size.titleSize : size.textSize + 1) * scale, lead = kind === 'title' ? 1.16 : 1.4
  // The words must not move when they become a field, so both stand on the same line.
  const line = editing && paper.current?.querySelector(`[data-part="${CSS.escape(editing)}"] text`)?.getAttribute('y')
  const top = edBox ? (line ? +line * scale - baseline(size.font, kind === 'title' ? size.titleWeight : 400, letter, lead) : edBox.y) : 0
  const typing: React.CSSProperties = edBox ? {
    left: edBox.x - 7, top: top - 7, width: wide, height: high,
    fontFamily: `'${size.font}'`, fontSize: letter, fontWeight: kind === 'title' ? size.titleWeight : 400, lineHeight: lead,
  } : {}
  const aimed = useMemo(() => { const n = kind === 'note' ? spec.notes.find((n) => n.id === name) : undefined; return n && settled(n, spots, spec) }, [spec, spots, kind, name])
  /** Point the arrow of a note somewhere. It sticks to a value it comes close to. */
  const aim = (from: Note, x: number, y: number, key: string, stick = true) => edit((s) => {
    const near = stick && nearest(spots, x * s.width, y * s.height, 9)
    const to = { ...from.to!, x: near ? near.at[0] / s.width : clamp(x, 0, 1), y: near ? near.at[1] / s.height : clamp(y, 0, 1) }
    return { ...s, notes: s.notes.map((n) => (n.id === from.id ? { ...from, to, on: near ? { row: near.row, col: near.col } : null } : n)) }
  }, key + name)
  /** Label a point of a line with its value, or take the label away. */
  function label(e: React.MouseEvent) {
    const p = paper.current!.getBoundingClientRect(), near = nearest(spots, (e.clientX - p.x) / scale, (e.clientY - p.y) / scale, 12)
    if (near) togglePoint(near)
  }

  // Beside what is picked: over it, or under it when there is no room.
  const at = spot && spots.get(spot.row + '\0' + spot.col), all = at ? [{ x: at[0] * scale - 6, y: at[1] * scale - 6, w: 12, h: 12 }] : boxes
  const edge = all.length ? { l: Math.min(...all.map((b) => b.x)), r: Math.max(...all.map((b) => b.x + b.w)), t: Math.min(...all.map((b) => b.y)), b: Math.max(...all.map((b) => b.y + b.h)) } : null
  // A single value has its tooltip above it.
  // Nor over the arrow of a note, when that goes up.
  const upward = edge && !at && above + pan.y + edge.t > 60 && !(aimed?.to && aimed.to.y < aimed.y - 0.02)
  /** Texts at the top stand close to each other, so their tools are at the end of their own line. */
  const inline = edge && (kind === 'description' || kind === 'source' || (kind === 'title' && !upward))
  const beside: React.CSSProperties = edge ? inline ? { left: Math.min(edge.r + 12, spec.width * scale - 12), top: (edge.t + edge.b) / 2, translate: edge.r + 180 > spec.width * scale ? '-100% -50%' : '0 -50%' } : { left: clamp((edge.l + edge.r) / 2, 120, Math.max(120, spec.width * scale - 120)), top: upward ? edge.t - 12 : edge.b + 12, translate: upward ? '-50% -100%' : '-50% 0' } : {}

  /** The tools for a line stand where the chart is empty, as close to the line as that allows. */
  useLayoutEffect(() => {
    const el = area.current!.querySelector<HTMLElement>('.paper > .near')
    if (!el || !edge || at || kind !== 'series' || !isLine(spec.type) || spec.panels) return
    const p = paper.current!.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, wide = spec.width * scale, high = spec.height * scale, gap = 6
    const words = [...paper.current!.querySelectorAll('[data-part] text')].map((t) => { const r = t.getBoundingClientRect(); return [r.x - p.x, r.y - p.y, r.right - p.x, r.bottom - p.y] })
    const ways = [...paper.current!.querySelectorAll<SVGPathElement>('[data-part^="series:"] path[fill=none]:not([stroke=transparent])')].flatMap((way) => { const long = way.getTotalLength(), m = way.getScreenCTM()!; return Array.from({ length: Math.ceil((long * scale) / 10) + 1 }, (_, i) => { const q = way.getPointAtLength((i * 10) / scale).matrixTransform(m); return [q.x - p.x, q.y - p.y, q.x - p.x, q.y - p.y] }) })
    const full = [...words, ...ways], free = (x: number, y: number) => !full.some(([l, t, r, b]) => l < x + w + gap && r > x - gap && t < y + h + gap && b > y - gap)
    let best: { x: number; y: number; far: number } | null = null
    for (let y = 8; y + h < high - 8; y += 8) for (let x = 8; x + w < wide - 8; x += 16) {
      const far = Math.min(...boxes.map((b) => Math.hypot(Math.max(x - b.x - b.w, 0, b.x - x - w), Math.max(y - b.y - b.h, 0, b.y - y - h))))
      if ((!best || far < best.far) && free(x, y)) best = { x, y, far }
    }
    if (best) Object.assign(el.style, { left: `${best.x}px`, top: `${best.y}px`, translate: 'none' })
  }, [boxes, moving, spot, editing, trial])

  return (
    <div className="desk" ref={area} data-grab={grab || undefined} onPointerDownCapture={haul} style={near ? { backgroundPosition: `calc(50% + ${pan.x}px) calc(50% + ${pan.y}px)` } : undefined} onPointerDown={(e) => e.target === e.currentTarget && pick(null)}>
      {room.w > 0 && <div className="paper" style={{ width: spec.width * scale, height: spec.height * scale, translate: `${-shift + (held ? 0 : pan.x)}px ${held ? held.y - above : pan.y}px`, transition: held || near ? 'none' : undefined }}>
        <div ref={paper} className="paper-svg" data-sight={sight} tabIndex={0} role="group" aria-roledescription="chart editor" aria-label="Chart. Arrow keys pick a part, Enter changes it" onKeyDown={key} onPointerDown={down} onMouseDown={(e) => justOpened() && e.preventDefault()} onPointerMove={over} onPointerLeave={() => { setHover([]); setTip(null) }}
          onClick={(e) => { const id = partAt(e.target); if (id && (e.target as Element).closest('[data-prompt]')) { opened.current = performance.now(); setEditing(id) } }}
          onDoubleClick={(e) => (EDITABLE.includes(kind) ? setEditing(picked) : hasPoints(spec.type) && !spec.panels && label(e))} dangerouslySetInnerHTML={html} />
        {hover.map((b, i) => <Mark key={i} box={b} />)}
        {guides.x !== undefined && <i className="guide x" style={{ left: guides.x * scale }} />}
        {pull && <div className="pull" data-side={pull.side} style={{ [pull.side === 'y' ? 'top' : 'left']: pull.at * scale }}><b>{pull.text}</b></div>}
        {guides.y !== undefined && <i className="guide y" style={{ top: guides.y * scale }} />}
        {!editing && !trial && at && <div className="vertex" data-picked style={{ left: at[0] * scale, top: at[1] * scale }} />}
        {!editing && !trial && picked && edge && !moving && !(CAPTIONS.includes(kind) && !textOf(spec, picked)) && <Toolbar spec={spec} picked={picked} spot={spot} onSpot={setSpot} style={beside} />}
        {!editing && !trial && !at && boxes.map((b, i) => <Mark key={i} box={b} picked />)}

        {edBox && <>
          {/* A field cannot color its words, so they are drawn right behind it. */}
          <div className="inline-edit mirror" ref={mirror} aria-hidden style={{ ...typing, color: size.text, background: size.background }}>
            {runs([written], editing === 'source' ? [] : spec.words)[0].map((r, i) => <span key={i} style={r.word && { color: r.word.mark ? onColor(r.word.color || size.palette[0]) : r.word.color || undefined, background: r.word.mark ? r.word.color || size.palette[0] : undefined, WebkitTextStroke: r.word.bold ? '0.03em' : undefined }}>{r.text}</span>)}
          </div>
          <textarea key={editing} className="inline-edit" autoFocus aria-label={`Edit ${kind}`} placeholder={kind === 'title' ? 'What does the chart show?' : kind === 'description' ? 'Add a description' : kind === 'source' ? 'Add a source' : undefined} value={written}
            onFocus={(e) => { if (e.relatedTarget?.closest('.word-bar')) return; settle(); e.target.select() }} onChange={(e) => writeText(editing, e.target.value)}
            onSelect={(e) => { const el = e.currentTarget; setChosen(el.value.slice(el.selectionStart, el.selectionEnd).trim()) }} onScroll={(e) => { mirror.current!.scrollTop = e.currentTarget.scrollTop }}
            onBlur={(e) => { if (!e.relatedTarget?.closest('.word-bar')) setEditing(null) }}
            onKeyDown={(e) => {
              if (e.key === 'Tab' && CAPTIONS.includes(kind) && !phrase) {
                const next = CAPTIONS[CAPTIONS.indexOf(kind) + (e.shiftKey ? -1 : 1)]
                if (next) { e.preventDefault(); e.stopPropagation(); write(next) }
              }
              if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                e.preventDefault(); e.stopPropagation()
                setEditing(null); paper.current?.focus()
              }
            }}
            style={{ ...typing, caretColor: size.text, color: written ? 'transparent' : size.text }} />
          {phrase && <WordBar spec={spec} text={phrase} left={edBox.x - 7} top={top - 7 + high + 8} onDone={() => { setEditing(null); paper.current?.focus() }} />}
        </>}
        {tip && <div className="tip" style={{ left: tip.x, top: tip.y - 14 }}>{tip.all ? <><b>{tip.all.head}</b>{tip.all.rows.map((r, i) => <div key={i} data-on={r.on || undefined}><i style={{ background: r.color }} />{r.name}<em>{r.value}</em></div>)}{tip.all.more > 0 && <div>and {tip.all.more} more</div>}</> : tip.text}{tip.spark && <svg className="spark" viewBox="0 0 120 32"><polyline points={sparkline(tip.spark, 120, 32)} /></svg>}</div>}
        {aimed?.to && !editing && <button className="aim" aria-label="Arrow tip. Arrow keys move it" style={{ left: aimed.to.x * spec.width * scale, top: aimed.to.y * spec.height * scale }}
          onPointerDown={(e) => { const from = aimed.to!; drag(e, (dx, dy) => aim(aimed, from.x + dx / spec.width, from.y + dy / spec.height, 'aim'), () => {}) }}
          onKeyDown={(e) => {
            const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], far = e.shiftKey ? 10 : 1
            if (dir) { e.preventDefault(); aim(aimed, aimed.to!.x + (dir[0] * far) / spec.width, aimed.to!.y + (dir[1] * far) / spec.height, 'aim-key', false) }
          }} />}
        <i className="grip e" onPointerDown={(e) => resize(e, 1, 0)} />
        <i className="grip s" onPointerDown={(e) => resize(e, 0, 1)} />
        <i className="grip se" onPointerDown={(e) => resize(e, 1, 1)} />
        {['tl', 'tr', 'bl', 'br'].map((c) => <i key={c} className={`crop ${c}`} />)}
        <Dimension side="width" />
        <Dimension side="height" />
      </div>}
      <span className="unseen" role="status">{picked && kind !== 'chart' ? [partName(spec, ({ note: 'notes', ref: 'refs', band: 'refs' }[kind] ?? kind) as Part), ['note', 'title', 'description', 'source'].includes(kind) ? textOf(spec, picked) || 'empty' : kind === 'series' ? name : ''].filter(Boolean).join(', ') : ''}</span>
      <svg className="unseen" aria-hidden><filter id="see-blind"><feColorMatrix values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0" /></filter></svg>
      {sight !== 'normal' && <button className="btn sight" style={{ left: side - shift + (spec.width * scale) / 2 }} onClick={() => useStore.setState({ sight: 'normal' })}>{sight === 'blind' ? 'Seen as color blind' : 'Seen as grey print'}, back to normal</button>}
      {trial && trial === asOpened(own) && <span className="btn sight" style={{ left: side - shift + (spec.width * scale) / 2 }}>As you opened it</span>}
      {warning && !trial && sight === 'normal' && <button className="btn sight" style={{ left: side - shift + (spec.width * scale) / 2 }} onClick={() => openPart('checks')}>{warning.text.endsWith('?') ? <Question /> : <Warning />}{warning.text}</button>}
      {room.w > 0 && <Inspector onSearch={onSearch} onData={onData} />}
      <div className="zoom" role="group" aria-label="Zoom">
        <button className="icon" aria-label="Zoom out" onClick={() => zoom(scale / 1.25)}><Minus /></button>
        <button aria-label={`${Math.round(scale * 100)}%, show the whole chart`} title="Show the whole chart" onClick={() => setNear(null)}>{Math.round(scale * 100)}%</button>
        <button className="icon" aria-label="Zoom in" onClick={() => zoom(scale * 1.25)}><Plus /></button>
      </div>
    </div>
  )
}

const Mark = ({ box: b, picked }: { box: Box; picked?: boolean }) => b.point
  ? <div className="vertex" data-picked={picked || undefined} style={{ left: b.x + b.w / 2, top: b.y + b.h / 2 }} />
  : <div className="outline" data-picked={picked || undefined} style={{ left: b.x - 4, top: b.y - 4, width: b.w + 8, height: b.h + 8 }} />

/** Sheet size, written at the edge it measures and editable in place. */
function Dimension({ side }: { side: 'width' | 'height' }) {
  const { width, height } = useChart(), value = side === 'width' ? width : height, set = (n: number) => (side === 'width' ? sheetTo(n, height, 'size') : sheetTo(width, n, 'size'))
  const [draft, setDraft] = useState<string | null>(null)
  const [lo, hi] = SIZE[side]
  function commit() {
    const n = parseInt(draft ?? '')
    if (Number.isFinite(n)) { set(clamp(n, lo, hi)); if (n < lo || n > hi) toast(`Sheet ${side} goes from ${lo} to ${hi}`) }
    setDraft(null)
  }
  return (
    <input className={`dim ${side}`} aria-label={`Sheet ${side} in pixels`} inputMode="numeric" value={draft ?? value} onFocus={(e) => e.target.select()}
      onPointerDown={scrub(value, { min: lo, max: hi, step: 1 }, set, side === 'height' ? 'y' : 'x')} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { commit(); e.currentTarget.select() } if (e.key === 'Escape') setDraft(null) }} onBlur={commit} />
  )
}
