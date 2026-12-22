import { Dialog } from '@base-ui/react/dialog'
import { Menu } from '@base-ui/react/menu'
import { Copy, LayoutGrid, MoreHorizontal, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { nameOf } from '../chart/data'
import { TYPES, type Spec } from '../chart/types'
import { duplicate, open, remove, useStore } from '../store'
import { Mini } from './Chart'
import { toast } from './toast'

const focusSheet = () => document.querySelector<HTMLElement>('.paper-svg')

function Tile({ spec: c, side, onOpen }: { spec: Spec; side: 'top' | 'bottom'; onOpen?: () => void }) {
  const on = useStore((s) => s.current === c.id), only = useStore((s) => s.charts.length === 1)
  const name = nameOf(c)
  return (
    <li data-on={on || undefined}>
      <button className="tile open" aria-current={on || undefined} title={name} onClick={() => { open(c.id); onOpen?.() }}><Mini spec={c} /><em>{name}</em></button>
      <Menu.Root>
        <Menu.Trigger className="more" aria-label={`Options for ${name}`}><MoreHorizontal /></Menu.Trigger>
        <Menu.Portal><Menu.Positioner className="layer" side={side} sideOffset={4} align="start"><Menu.Popup className="popup menu">
          <Menu.Item className="menu-item" onClick={() => duplicate(c.id)}><Copy />Duplicate</Menu.Item>
          <Menu.Item className="menu-item" disabled={only} onClick={() => { remove(c.id); toast('Chart deleted, ⌘Z to undo') }}><Trash2 />Delete</Menu.Item>
        </Menu.Popup></Menu.Positioner></Menu.Portal>
      </Menu.Root>
    </li>
  )
}

/** Every chart as it looks now, along the bottom. */
export function Strip({ onNew, onAll }: { onNew: () => void; onAll: () => void }) {
  const { charts, current } = useStore()
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => { list.current?.querySelector('[data-on]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [current])
  return (
    <nav className="strip" aria-label="Your charts">
      <button className="tile new" onClick={onNew}><span><Plus /></span><em>New chart</em></button>
      {/* A mouse wheel only turns up and down, so it moves the row sideways. */}
      <ul ref={list} onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY }}>
        {charts.map((c) => <Tile key={c.id} spec={c} side="top" />)}
      </ul>
      <button className="tile new" onClick={onAll}><span><LayoutGrid /></span><em>All {charts.length} charts</em></button>
    </nav>
  )
}

/** All charts at a size where they can be told apart. */
export function AllCharts({ open: shown, onOpen }: { open: boolean; onOpen: (v: boolean) => void }) {
  const charts = useStore((s) => s.charts)
  const [query, setQuery] = useState('')
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = shown ? charts.filter((c) => { const text = `${nameOf(c)} ${TYPES.find((t) => t.id === c.type)!.name}`.toLowerCase(); return words.every((q) => text.includes(q)) }) : []
  const close = () => { onOpen(false); setQuery('') }
  return (
    <Dialog.Root open={shown} onOpenChange={(v) => v || close()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="scrim" />
        <Dialog.Popup className="popup dialog all" finalFocus={focusSheet}>
          <header>
            <Dialog.Title>Your charts</Dialog.Title>
            <input className="field" aria-label="Filter charts" placeholder="Filter by name or type" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && query && found[0]) { open(found[0].id); close() } }} />
            <Dialog.Close className="icon" aria-label="Close"><X /></Dialog.Close>
          </header>
          <ul>{found.map((c) => <Tile key={c.id} spec={c} side="bottom" onOpen={close} />)}</ul>
          {!found.length && <p className="hint">No chart matches “{query}”</p>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
