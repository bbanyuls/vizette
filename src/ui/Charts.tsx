import { Menu } from '@base-ui/react/menu'
import { Copy, LayoutGrid, MoreHorizontal, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { nameOf } from '../chart/data'
import type { Spec } from '../chart/types'
import { duplicate, open, remove, useStore } from '../store'
import { Mini } from './Chart'
import { toast } from './toast'

function Tile({ spec: c }: { spec: Spec }) {
  const on = useStore((s) => s.current === c.id), only = useStore((s) => s.charts.length === 1)
  const name = nameOf(c)
  return (
    <li data-on={on || undefined}>
      <button className="tile open" data-chart={c.id} aria-current={on || undefined} title={name} onClick={() => open(c.id)}><Mini spec={c} /><em>{name}</em></button>
      <Menu.Root>
        <Menu.Trigger className="more" aria-label={`Options for ${name}`}><MoreHorizontal /></Menu.Trigger>
        <Menu.Portal><Menu.Positioner className="layer" side="top" sideOffset={4} align="start"><Menu.Popup className="popup menu">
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
        {charts.map((c) => <Tile key={c.id} spec={c} />)}
      </ul>
      <button className="tile new" onClick={onAll}><span><LayoutGrid /></span><em>{charts.length === 1 ? 'Library' : `All ${charts.length} charts`}</em></button>
    </nav>
  )
}

