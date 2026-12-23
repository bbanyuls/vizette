import { Menu } from '@base-ui/react/menu'
import { Popover } from '@base-ui/react/popover'
import { ChevronDown, Copy, MoreHorizontal, Plus, Redo2, Search, Trash2, Undo2, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { isTable, readFile, typed, type Incoming } from '../import'
import { MAX_ROWS, readPaste, readTable } from '../chart/data'
import { copyPng, saveBackup, saveCsv, savePng, saveSvg } from '../export'
import { add, draft, duplicate, open, openPart, pick, redo, remove, restore, undo, useChart, useStore } from '../store'
import { Canvas, removeLine, removeNote } from './Canvas'
import { Mini } from './Chart'
import { DataGrid, MarkPicker, SwapButton } from './DataGrid'
import { Sizes, Themes, Types } from './Inspector'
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
  const [data, setData] = useState(false)
  // Beside a tall sheet the table goes to the left, so neither has to shrink.
  const tall = useStore((s) => { const c = s.charts.find((x) => x.id === s.current)!; return c.height > c.width })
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
        {[['Chart', '.paper-svg'], ['Tools', '.tools button'], ['Your charts', '.strip button']].map(([name, to]) => <button key={name} onClick={() => document.querySelector<HTMLElement>(to)?.focus()}>Skip to {name.toLowerCase()}</button>)}
      </nav>
      <Bar data={data} onData={() => setData(!data)} onWeb={() => setWeb(true)} onNew={() => setMaking(typed(''))} onSearch={() => { origin.current = document.activeElement; setSearch(true) }} />
      <main className="work" data-tall={tall || undefined}>
        <Canvas onData={() => setData(true)} />
        {data && <DataDrawer tall={tall} onClose={() => setData(false)} />}
      </main>
      <Strip onNew={() => setMaking(typed(''))} />
      <Palette open={search} onOpen={setSearch} onNew={() => setMaking(typed(''))} onWeb={() => setWeb(true)} onData={() => setData(true)} />
      <NewChart data={making} onData={setMaking} />
      <WebDialog open={web} onOpen={setWeb} />
      <Toast />
    </div>
  )
}

interface Actions { onNew: () => void; onSearch: () => void; onWeb: () => void; data: boolean; onData: () => void }

function Bar({ onNew, onSearch, onWeb, data, onData }: Actions) {
  const spec = useChart()
  const part = useStore((s) => s.part), past = useStore((s) => s.past.length), future = useStore((s) => s.future.length), failed = useStore((s) => s.saveFailed)
  const run = (fn: () => Promise<unknown>, done?: string) => async () => {
    try { await fn(); if (done) toast(done) } catch { toast('Export failed, try again') }
  }
  return (
    <header className="bar">
      <div>
        <Brand onNew={onNew} />
        <h1>{spec.title || 'Untitled chart'}</h1>
        {failed && <span className="bad" role="alert">Not saved, browser storage is full</span>}
      </div>
      <nav className="tools" aria-label="Chart tools">
        <Drop name="Type"><Types spec={spec} /></Drop>
        <Drop name="Theme"><Themes spec={spec} /></Drop>
        <Drop name="Size"><Sizes spec={spec} /></Drop>
        <button className="tool" aria-pressed={data} onClick={onData}>Data</button>
        <button className="tool" aria-pressed={part !== null} onClick={() => openPart(part === null ? 'all' : null)}>Settings</button>
      </nav>
      <div>
        <button className="icon" aria-label="Search" title="Search ⌘K" onClick={onSearch}><Search /></button>
        <button className="icon" aria-label="Undo" title="Undo ⌘Z" disabled={!past} onClick={undo}><Undo2 /></button>
        <button className="icon" aria-label="Redo" title="Redo ⇧⌘Z" disabled={!future} onClick={redo}><Redo2 /></button>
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
      </div>
    </header>
  )
}

/** A tool that opens under its own name, for choices made by looking. */
const Drop = ({ name, children }: { name: string; children: ReactNode }) => (
  <Popover.Root>
    <Popover.Trigger className="tool">{name}</Popover.Trigger>
    <Popover.Portal><Popover.Positioner className="layer" sideOffset={8}><Popover.Popup className="popup drop" aria-label={name}>{children}</Popover.Popup></Popover.Positioner></Popover.Portal>
  </Popover.Root>
)

function Brand({ onNew }: { onNew: () => void }) {
  const file = useRef<HTMLInputElement>(null)
  const mode = useMode((s) => s.mode)
  async function read(f?: File) {
    if (!f) return
    let n = { read: 0, added: 0 }
    try { n = restore(JSON.parse(await f.text())) } catch { /* reported below */ }
    toast(n.added ? `${n.added} ${n.added === 1 ? 'chart' : 'charts'} restored` : n.read ? 'Those charts are already here' : 'That file is not a DataHandle backup')
  }
  return <>
    <input ref={file} type="file" accept=".json" hidden aria-label="Backup file" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = '' }} />
    <Menu.Root>
      <Menu.Trigger className="brand" aria-label="DataHandle menu"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><circle cx="8" cy="8" r="4.25" /><path d="M8 .5v15M.5 8h15" /></svg><ChevronDown /></Menu.Trigger>
      <Menu.Portal><Menu.Positioner className="layer" sideOffset={8} align="start"><Menu.Popup className="popup menu">
        <Menu.Item className="menu-item" onClick={onNew}>New chart</Menu.Item>
        <Menu.Separator className="menu-line" />
        <Menu.Item className="menu-item" onClick={() => saveBackup(useStore.getState().charts)}>Download a backup</Menu.Item>
        <Menu.Item className="menu-item" onClick={() => file.current?.click()}>Restore a backup</Menu.Item>
        <Menu.Separator className="menu-line" />
        <Menu.Item className="menu-item" onClick={toggleMode}>{mode === 'dark' ? 'Light interface' : 'Dark interface'}</Menu.Item>
        <p className="menu-note">Charts are saved in this browser</p>
      </Menu.Popup></Menu.Positioner></Menu.Portal>
    </Menu.Root>
  </>
}

/** Every chart as it looks now, along the bottom. */
function Strip({ onNew }: { onNew: () => void }) {
  const { charts, current } = useStore()
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => { list.current?.querySelector('[data-on]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [current])
  return (
    <nav className="strip" aria-label="Your charts">
      <button className="tile new" onClick={onNew}><span><Plus /></span><em>New chart</em></button>
      <ul ref={list}>
        {charts.map((c) => (
          <li key={c.id} data-on={c.id === current || undefined}>
            <button className="tile open" aria-current={c.id === current || undefined} title={c.title} onClick={() => open(c.id)}><Mini spec={c} /><em>{c.title || 'Untitled chart'}</em></button>
            <Menu.Root>
              <Menu.Trigger className="more" aria-label={`Options for ${c.title || 'untitled chart'}`}><MoreHorizontal /></Menu.Trigger>
              <Menu.Portal><Menu.Positioner className="layer" side="top" sideOffset={4} align="start"><Menu.Popup className="popup menu">
                <Menu.Item className="menu-item" onClick={() => duplicate(c.id)}><Copy />Duplicate</Menu.Item>
                <Menu.Item className="menu-item" disabled={charts.length === 1} onClick={() => { remove(c.id); toast('Chart deleted, ⌘Z to undo') }}><Trash2 />Delete</Menu.Item>
              </Menu.Popup></Menu.Positioner></Menu.Portal>
            </Menu.Root>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** The table, under a wide sheet or beside a tall one. */
function DataDrawer({ tall, onClose }: { tall: boolean; onClose: () => void }) {
  const { table, id } = useChart()
  const [height, setHeight] = useState(248)
  function drag(e: React.PointerEvent) {
    e.preventDefault()
    const y = e.clientY
    const move = (m: PointerEvent) => setHeight(Math.min(window.innerHeight * 0.6, Math.max(140, height + y - m.clientY)))
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  return (
    <section className="dock" aria-label="Data" style={tall ? undefined : { height }}>
      {!tall && <i className="dock-grip" onPointerDown={drag} />}
      <div className="dock-bar">
        <h2>Data</h2>
        <span>{table.length - 1} {table.length === 2 ? 'row' : 'rows'}, {table[0].length - 1} {table[0].length === 2 ? 'column' : 'columns'}</span>
        <MarkPicker /><SwapButton />
        <button className="icon" aria-label="Close data" onClick={onClose}><X /></button>
      </div>
      <DataGrid key={id} />
    </section>
  )
}
