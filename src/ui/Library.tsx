import { Dialog } from '@base-ui/react/dialog'
import { Menu } from '@base-ui/react/menu'
import { ArrowDown, ArrowUp, ChevronRight, Copy, Download, FolderInput, Layers, LayoutTemplate, MoreHorizontal, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { flushSync } from 'react-dom'
import { nameOf } from '../chart/data'
import { TYPES, type Spec } from '../chart/types'
import { ago, shelvesOf, type Shelf } from '../shelves'
import { duplicate, nameShelf, open, remove, shelve, shiftShelf, useStore } from '../store'
import { saveAll } from '../export'
import { Mini } from './Chart'
import { Segment } from './controls'
import { keepTemplate } from './templates'
import { toast } from './toast'

/** Shelves with nothing on them yet, and how large charts are shown. Neither belongs to a chart. */
const KEY = 'datahandle.library'
interface Kept { empty: string[]; size: 'large' | 'small' }
function kept(): Kept {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return { empty: Array.isArray(raw?.empty) ? raw.empty.filter((n: unknown) => typeof n === 'string' && n) : [], size: raw?.size === 'small' ? 'small' : 'large' }
  } catch { return { empty: [], size: 'large' } }
}
const TALL = { large: 216, small: 120 }
const LOOSE = 'Not on a shelf'
const fresh = (taken: string[]) => { for (let n = 1; ; n++) { const name = n === 1 ? 'New shelf' : `New shelf ${n}`; if (!taken.includes(name)) return name } }

/** Let one sheet turn into the other while the page around it changes. */
function morph(from: Element | null | undefined, to: () => Element | null | undefined, change: () => void) {
  if (!from || !('startViewTransition' in document) || matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
  const name = (el: Element | null | undefined, v: string) => { if (el) (el as HTMLElement).style.viewTransitionName = v }
  name(from, 'sheet')
  let end: Element | null | undefined
  const run = document.startViewTransition(() => { name(from, ''); flushSync(change); end = to(); name(end, 'sheet') })
  void run.finished.finally(() => name(end, ''))
}

interface Drag { id: string; shelf: string; before: string | null }

/** Every chart, on shelves, at a size where it can be read. */
export function Library({ onClose, onNew, onExamples }: { onClose: () => void; onNew: (shelf: string) => void; onExamples: () => void }) {
  const { charts, current } = useStore()
  const [{ empty, size }, setKept] = useState(kept)
  const [query, setQuery] = useState('')
  const [drag, setDrag] = useState<Drag | null>(null)
  const [naming, setNaming] = useState<string | null>(null)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ empty, size })) } catch { /* lasts for this visit */ } }, [empty, size])

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const fits = (c: Spec) => { const text = `${nameOf(c)} ${TYPES.find((t) => t.id === c.type)!.name} ${c.shelf}`.toLowerCase(); return words.every((w) => text.includes(w)) }
  const found = charts.filter(fits)
  const all = shelvesOf(charts, empty), shown = words.length ? shelvesOf(found) : all
  const names = all.map((s) => s.name).filter(Boolean)
  const filled = all.filter((s) => s.charts.length)

  const setEmpty = (fn: (list: string[]) => string[]) => setKept((k) => ({ ...k, empty: fn(k.empty) }))
  const show = (id: string, from?: Element | null) => morph(from, () => document.querySelector('.paper'), () => { open(id); onClose() })
  const addShelf = () => { const name = fresh(names); setEmpty((l) => [name, ...l]); setNaming(name); return name }
  // The shelf a chart leaves stays, so moving the last one does not take the shelf away.
  const move = (id: string, to: string, before: string | null = null) => {
    const from = charts.find((c) => c.id === id)!.shelf
    if (from === to && !before && charts.findLast((c) => c.shelf === to)?.id === id) return
    if (from && from !== to && charts.filter((c) => c.shelf === from).length === 1) setEmpty((l) => [...new Set([...l, from])])
    shelve(id, to, before)
  }
  const rename = (from: string, typed: string) => {
    const to = typed.trim().replace(/\s+/g, ' ').slice(0, 60)
    if (!to || to === from) return
    setEmpty((l) => [...new Set(l.map((n) => (n === from ? to : n)))])
    if (charts.some((c) => c.shelf === from)) nameShelf(from, to)
  }

  return (
    <Dialog.Root open onOpenChange={(v) => v || onClose()}>
      <Dialog.Portal>
        <Dialog.Popup className="library" style={{ ['--tall' as string]: `${TALL[size]}px` }} finalFocus={() => document.querySelector<HTMLElement>('.paper-svg')} data-size={size}>
          <header>
            <Dialog.Title>Your charts</Dialog.Title>
            <input className="field" aria-label="Filter charts" placeholder="Filter by name, type or shelf" value={query} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && query && found[0]) show(found[0].id)
                if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery('') }
              }} />
            <Segment label="Chart size" value={size} options={[{ value: 'large', label: 'Large' }, { value: 'small', label: 'Small' }]} onChange={(v) => setKept((k) => ({ ...k, size: v as Kept['size'] }))} />
            <button className="btn" onClick={onExamples}>Examples</button>
            <button className="btn" onClick={() => { setQuery(''); addShelf() }}>New shelf</button>
            <button className="btn primary" onClick={() => onNew(charts.find((c) => c.id === current)!.shelf)}>New chart</button>
            <Dialog.Close className="icon" aria-label="Close"><X /></Dialog.Close>
          </header>
          <div className="shelves">
            {shown.map((s) => (
              <Row key={s.name || '\0'} shelf={s} current={current} wrap={words.length > 0 || filled.length === 1} naming={naming === s.name} small={size === 'small'}
                names={names} place={filled.findIndex((f) => f.name === s.name)} last={filled.length - 1} drag={drag} onDrag={setDrag} onMove={move}
                onDrop={() => { if (drag) move(drag.id, drag.shelf, drag.before); setDrag(null) }}
                onOpen={show} onNew={() => onNew(s.name)} onNewShelf={(id) => move(id, addShelf())}
                onName={(to) => { setNaming(null); rename(s.name, to) }}
                onRemove={() => { setEmpty((l) => l.filter((n) => n !== s.name)); if (s.charts.length) { nameShelf(s.name, ''); toast('Shelf removed, its charts are kept. ⌘Z to undo') } }} />
            ))}
            {!shown.length && <p className="nothing" role="status">No chart matches “{query}”</p>}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

interface RowProps {
  shelf: Shelf; current: string; wrap: boolean; naming: boolean; small: boolean; names: string[]; place: number; last: number
  drag: Drag | null; onDrag: (d: Drag | null) => void; onDrop: () => void; onMove: (id: string, to: string) => void
  onOpen: (id: string, from: Element | null) => void; onNew: () => void; onNewShelf: (id: string) => void; onName: (to: string) => void; onRemove: () => void
}

function Row({ shelf: { name, charts }, current, wrap, naming, small, names, place, last, drag, onDrag, onDrop, onMove, onOpen, onNew, onNewShelf, onName, onRemove }: RowProps) {
  const list = useRef<HTMLUListElement>(null), title = useRef<HTMLTextAreaElement>(null)
  const [open, setOpen] = useState(false), [long, setLong] = useState(false)
  const label = name || LOOSE
  useEffect(() => { if (naming) { title.current?.select(); title.current?.scrollIntoView({ block: 'nearest' }) } }, [naming])
  useEffect(() => {
    const el = list.current
    if (!el) return
    const look = () => setLong(el.scrollWidth > el.clientWidth + 1)
    const watch = new ResizeObserver(look)
    watch.observe(el)
    look()
    return () => watch.disconnect()
  }, [charts, small, open, wrap])
  // Coming in, the chart last used is in view.
  useEffect(() => { list.current?.querySelector('[data-on]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [])

  async function images() {
    try { await saveAll(charts, label, (i) => toast(`Making image ${i + 1} of ${charts.length}`)); toast(`${charts.length} ${charts.length === 1 ? 'image' : 'images'} downloaded`) } catch { toast('The images could not be made, try again') }
  }
  const edited = Math.max(0, ...charts.map((c) => c.edited))
  const over = drag?.shelf === name && drag.id !== drag.before
  /** The chart the pointer is in front of, looking along the row it is on. */
  const aim = (e: DragEvent) => {
    if (!drag) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    const next = [...(list.current?.querySelectorAll<HTMLElement>('.card') ?? [])].find((el) => { const b = el.getBoundingClientRect(); return e.clientY < b.bottom + 10 && e.clientX < b.left + b.width / 2 })
    const before = next?.dataset.id ?? null
    if (drag.shelf !== name || drag.before !== before) onDrag({ ...drag, shelf: name, before })
  }
  return (
    <section className="shelf" aria-label={label} data-over={over ? (drag.before ? 'before' : 'end') : undefined} onDragOver={aim} onDrop={(e) => { if (drag) { e.preventDefault(); e.stopPropagation(); onDrop() } }}>
      <div>
        <textarea key={name} ref={title} rows={1} className="shelf-name" aria-label="Shelf name" title={name} defaultValue={name} placeholder={LOOSE} maxLength={60} spellCheck={false}
          onBlur={(e) => { onName(e.target.value); if (!e.target.value.trim()) e.target.value = name }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() }
            if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.value = name; e.currentTarget.blur() }
          }} />
        <p>{charts.length ? `${charts.length} ${charts.length === 1 ? 'chart' : 'charts'}` : 'Empty'}</p>
        {edited > 0 && <p>Edited {ago(edited)}</p>}
        <div className="shelf-do">
          <button className="icon" aria-label={`New chart on ${label}`} title="New chart here" onClick={onNew}><Plus /></button>
          <Menu.Root>
            <Menu.Trigger className="icon" aria-label={`Options for shelf ${label}`}><MoreHorizontal /></Menu.Trigger>
            <Menu.Portal><Menu.Positioner className="layer" sideOffset={4} align="start"><Menu.Popup className="popup menu">
              <Menu.Item className="menu-item" disabled={place < 1} onClick={() => shiftShelf(name, -1)}><ArrowUp />Move up</Menu.Item>
              <Menu.Item className="menu-item" disabled={place < 0 || place === last} onClick={() => shiftShelf(name, 1)}><ArrowDown />Move down</Menu.Item>
              <Menu.Item className="menu-item" disabled={!charts.length} onClick={() => void images()}><Download />Download as images</Menu.Item>
              {name && <Menu.Item className="menu-item" onClick={onRemove}><Trash2 />Remove shelf</Menu.Item>}
            </Menu.Popup></Menu.Positioner></Menu.Portal>
          </Menu.Root>
          {(long || open) && !wrap && <button className="btn quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'One row' : 'Show all'}</button>}
        </div>
      </div>
      {charts.length ? (
        <ul ref={list} className="cards" data-wrap={wrap || open || undefined}>
          {charts.map((c) => <Card key={c.id} spec={c} on={c.id === current} small={small} names={names} dragged={drag?.id === c.id} before={over && drag.before === c.id}
            onDrag={(v) => onDrag(v ? { id: c.id, shelf: name, before: c.id } : null)} onOpen={onOpen} onMove={onMove} onNewShelf={onNewShelf} />)}
        </ul>
      ) : <div className="bare">Drag a chart here<button className="btn" onClick={onNew}>New chart</button></div>}
    </section>
  )
}

interface CardProps {
  spec: Spec; on: boolean; small: boolean; names: string[]; dragged: boolean; before: boolean
  onDrag: (on: boolean) => void; onOpen: (id: string, from: Element | null) => void; onMove: (id: string, to: string) => void; onNewShelf: (id: string) => void
}

function Card({ spec: c, on, small, names, dragged, before, onDrag, onOpen, onMove, onNewShelf }: CardProps) {
  const only = useStore((s) => s.charts.length === 1), name = nameOf(c)
  const others = names.filter((n) => n !== c.shelf)
  return (
    <li className="card" data-id={c.id} data-on={on || undefined} data-dragged={dragged || undefined} data-before={before || undefined} draggable
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', name); onDrag(true) }} onDragEnd={() => onDrag(false)}>
      <button aria-label={name} aria-current={on || undefined} title={name} style={{ width: `calc(var(--tall) * ${Math.min(2.4, Math.max(0.5, c.width / c.height))})` }}
        onClick={(e) => onOpen(c.id, e.currentTarget.firstElementChild)}><Mini spec={c} />{small && <em>{name}</em>}</button>
      <Menu.Root>
        <Menu.Trigger className="more" aria-label={`Options for ${name}`}><MoreHorizontal /></Menu.Trigger>
        <Menu.Portal><Menu.Positioner className="layer" sideOffset={4} align="end"><Menu.Popup className="popup menu">
          <Menu.SubmenuRoot>
            <Menu.SubmenuTrigger className="menu-item"><FolderInput />Move to<ChevronRight className="onward" /></Menu.SubmenuTrigger>
            <Menu.Portal><Menu.Positioner className="layer" sideOffset={4} alignOffset={-4}><Menu.Popup className="popup menu tall">
              {others.map((n) => <Menu.Item key={n} className="menu-item" onClick={() => onMove(c.id, n)}>{n}</Menu.Item>)}
              {c.shelf && <Menu.Item className="menu-item" onClick={() => onMove(c.id, '')}>{LOOSE}</Menu.Item>}
              <Menu.Separator className="menu-line" />
              <Menu.Item className="menu-item" onClick={() => onNewShelf(c.id)}><Layers />New shelf</Menu.Item>
            </Menu.Popup></Menu.Positioner></Menu.Portal>
          </Menu.SubmenuRoot>
          <Menu.Item className="menu-item" onClick={() => duplicate(c.id)}><Copy />Duplicate</Menu.Item>
          <Menu.Item className="menu-item" onClick={() => keepTemplate(c)}><LayoutTemplate />Save as template</Menu.Item>
          <Menu.Item className="menu-item" disabled={only} onClick={() => { remove(c.id); toast('Chart deleted, ⌘Z to undo') }}><Trash2 />Delete</Menu.Item>
        </Menu.Popup></Menu.Positioner></Menu.Portal>
      </Menu.Root>
    </li>
  )
}
