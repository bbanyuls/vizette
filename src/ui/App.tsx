import { Menu } from '@base-ui/react/menu'
import { ChevronRight, Copy, HardDrive, MoreHorizontal, Moon, Plus, Redo2, Search, Sun, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { isTable, readFile, typed, type Incoming } from '../import'
import { MAX_ROWS, readPaste, readTable } from '../chart/data'
import { copyPng, saveBackup, saveCsv, savePng, saveSvg } from '../export'
import { add, draft, duplicate, open, pick, redo, remove, restore, undo, useChart, useStore } from '../store'
import { Canvas, removeLine, removeNote } from './Canvas'
import { TypeIcon } from './Chart'
import { DataGrid, MarkPicker, SwapButton } from './DataGrid'
import { Inspector } from './Inspector'
import { toggleMode, useMode } from './mode'
import { NewChart } from './NewChart'
import { Palette } from './Palette'
import { Toast, toast } from './toast'
import { WebDialog } from './WebDialog'

const typing = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('input:not([type=radio]), textarea, [contenteditable]')

export function App() {
  const [search, setSearch] = useState(false)
  const origin = useRef<Element | null>(null)
  /** Data waiting in the new chart window, or null when it is closed. */
  const [making, setMaking] = useState<Incoming | null>(null)
  const [web, setWeb] = useState(false)
  const [dropping, setDropping] = useState(false)

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase()
      if (mod && k === 'k') { e.preventDefault(); if (!document.querySelector('[cmdk-root]')) origin.current = document.activeElement; setSearch((v) => !v) }
      else if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() }
      else if (e.key === 'Escape' && !typing(e.target)) pick(null)
      else if ((e.key === 'Backspace' || e.key === 'Delete') && !typing(e.target)) {
        const p = useStore.getState().picked
        if (p?.startsWith('note:')) removeNote(p.slice(5))
        if (p?.startsWith('ref:')) removeLine(p.slice(4))
      }
    }
    const paste = (e: ClipboardEvent) => {
      if (typing(e.target)) return
      const { table, total } = readPaste(e.clipboardData?.getData('text/plain') ?? '')
      if (!isTable(table)) return
      if (!readTable(table).series.length) return toast('No column of numbers in what you pasted')
      add(draft(table))
      toast(total > MAX_ROWS ? `New chart from the first ${MAX_ROWS.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} rows` : 'New chart from your clipboard')
    }
    window.addEventListener('keydown', keys)
    window.addEventListener('paste', paste)
    return () => { window.removeEventListener('keydown', keys); window.removeEventListener('paste', paste) }
  }, [])

  // Search can open from anywhere, so remember where the keyboard was and go back there.
  useEffect(() => {
    if (search) return
    const back = origin.current
    const t = setTimeout(() => { if (document.activeElement === document.body && back?.isConnected) (back as HTMLElement).focus() })
    return () => clearTimeout(t)
  }, [search])

  return (
    <div className="app" data-drop={dropping || undefined}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true) } }}
      onDragLeave={(e) => e.currentTarget.contains(e.relatedTarget as Node) || setDropping(false)}
      onDrop={(e) => { e.preventDefault(); setDropping(false); void readFile(e.dataTransfer.files[0]).then((t) => t && setMaking(t)) }}>
      <nav className="skips" aria-label="Skip to">
        {[['Chart', '.paper-svg'], ['Data', '.dock-bar button'], ['Settings', '.inspector button']].map(([name, to]) => <button key={name} onClick={() => document.querySelector<HTMLElement>(to)?.focus()}>Skip to {name.toLowerCase()}</button>)}
      </nav>
      <Rail onNew={() => setMaking(typed(''))} onSearch={() => { origin.current = document.activeElement; setSearch(true) }} />
      <main><Top onWeb={() => setWeb(true)} /><Canvas /><Dock /></main>
      <Inspector />
      <Palette open={search} onOpen={setSearch} onNew={() => setMaking(typed(''))} onWeb={() => setWeb(true)} />
      <NewChart data={making} onData={setMaking} />
      <WebDialog open={web} onOpen={setWeb} />
      <Toast />
    </div>
  )
}

function Rail({ onNew, onSearch }: { onNew: () => void; onSearch: () => void }) {
  const { charts, current } = useStore()
  return (
    <nav className="rail" aria-label="Your charts">
      <div className="brand">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><circle cx="8" cy="8" r="4.25" /><path d="M8 .5v15M.5 8h15" /></svg>DataHandle
      </div>
      <div className="rail-actions">
        <button className="row" onClick={onNew}><Plus /><span>New chart</span></button>
        <button className="row" onClick={onSearch}><Search /><span>Search</span><kbd>⌘</kbd><kbd>K</kbd></button>
      </div>
      <h3>Charts<em>{charts.length}</em></h3>
      <ul>
        {charts.map((c) => (
          <li key={c.id} data-on={c.id === current || undefined}>
            <button className="row open" aria-current={c.id === current || undefined} title={c.title} onClick={() => open(c.id)}><TypeIcon type={c.type} /><span>{c.title || 'Untitled chart'}</span></button>
            <Menu.Root>
              <Menu.Trigger className="more" aria-label={`Options for ${c.title || 'untitled chart'}`}><MoreHorizontal /></Menu.Trigger>
              <Menu.Portal><Menu.Positioner className="layer" sideOffset={4} align="start"><Menu.Popup className="popup menu">
                <Menu.Item className="menu-item" onClick={() => duplicate(c.id)}><Copy />Duplicate</Menu.Item>
                <Menu.Item className="menu-item" disabled={charts.length === 1} onClick={() => { remove(c.id); toast('Chart deleted, ⌘Z to undo') }}><Trash2 />Delete</Menu.Item>
              </Menu.Popup></Menu.Positioner></Menu.Portal>
            </Menu.Root>
          </li>
        ))}
      </ul>
      <Backup />
    </nav>
  )
}

function Top({ onWeb }: { onWeb: () => void }) {
  const spec = useChart()
  const mode = useMode((s) => s.mode)
  const past = useStore((s) => s.past.length), future = useStore((s) => s.future.length), failed = useStore((s) => s.saveFailed)
  const run = (fn: () => Promise<unknown>, done?: string) => async () => {
    try { await fn(); if (done) toast(done) } catch { toast('Export failed, try again') }
  }
  return (
    <header className="top">
      <h1>{spec.title || 'Untitled chart'}</h1>
      {failed && <span className="bad" role="alert">Not saved, browser storage is full</span>}
      <button className="icon" aria-label="Undo" title="Undo ⌘Z" disabled={!past} onClick={undo}><Undo2 /></button>
      <button className="icon" aria-label="Redo" title="Redo ⇧⌘Z" disabled={!future} onClick={redo}><Redo2 /></button>
      <button className="icon" aria-label={mode === 'dark' ? 'Use light interface' : 'Use dark interface'} title={mode === 'dark' ? 'Light interface' : 'Dark interface'} onClick={toggleMode}>{mode === 'dark' ? <Sun /> : <Moon />}</button>
      <Menu.Root>
        <Menu.Trigger className="btn primary">Export</Menu.Trigger>
        <Menu.Portal><Menu.Positioner className="layer" sideOffset={8} align="end"><Menu.Popup className="popup menu">
          <Menu.Item className="menu-item" onClick={run(() => copyPng(spec), 'Copied as PNG')}>Copy as PNG</Menu.Item>
          <Menu.Item className="menu-item" onClick={run(() => savePng(spec))}>Download PNG</Menu.Item>
          <Menu.Item className="menu-item" onClick={run(() => saveSvg(spec))}>Download SVG</Menu.Item>
          <Menu.Item className="menu-item" onClick={run(() => saveCsv(spec))}>Download CSV</Menu.Item>
          <Menu.Separator className="menu-line" />
          <Menu.Item className="menu-item" onClick={onWeb}>Put on a website</Menu.Item>
        </Menu.Popup></Menu.Positioner></Menu.Portal>
      </Menu.Root>
    </header>
  )
}

function Dock() {
  const { table, id } = useChart()
  const [shown, setShown] = useState(true)
  const [height, setHeight] = useState(224)
  function drag(e: React.PointerEvent) {
    e.preventDefault()
    const y = e.clientY
    const move = (m: PointerEvent) => setHeight(Math.min(window.innerHeight * 0.6, Math.max(110, height + y - m.clientY)))
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  return (
    <section className="dock" aria-label="Data" style={{ height: shown ? height : 44 }}>
      {shown && <i className="dock-grip" onPointerDown={drag} />}
      <div className="dock-bar">
        <button className="btn quiet" aria-expanded={shown} onClick={() => setShown(!shown)}><ChevronRight />Data</button>
        <span>{table.length - 1} {table.length === 2 ? 'row' : 'rows'}, {table[0].length - 1} {table[0].length === 2 ? 'column' : 'columns'}</span>
        {shown && <><MarkPicker /><SwapButton /></>}
      </div>
      {shown && <DataGrid key={id} />}
    </section>
  )
}

function Backup() {
  const file = useRef<HTMLInputElement>(null)
  async function read(f?: File) {
    if (!f) return
    let n = { read: 0, added: 0 }
    try { n = restore(JSON.parse(await f.text())) } catch { /* reported below */ }
    toast(n.added ? `${n.added} ${n.added === 1 ? 'chart' : 'charts'} restored` : n.read ? 'Those charts are already here' : 'That file is not a DataHandle backup')
  }
  return (
    <div className="backup">
      <input ref={file} type="file" accept=".json" hidden aria-label="Backup file" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = '' }} />
      <Menu.Root>
        <Menu.Trigger className="row"><HardDrive /><span>Saved in this browser</span></Menu.Trigger>
        <Menu.Portal><Menu.Positioner className="layer" side="top" sideOffset={4} align="start"><Menu.Popup className="popup menu">
          <Menu.Item className="menu-item" onClick={() => saveBackup(useStore.getState().charts)}>Download a backup</Menu.Item>
          <Menu.Item className="menu-item" onClick={() => file.current?.click()}>Restore a backup</Menu.Item>
        </Menu.Popup></Menu.Positioner></Menu.Portal>
      </Menu.Root>
    </div>
  )
}
