import { Menu } from '@base-ui/react/menu'
import { ArrowUUpLeft, ArrowUUpRight, ArrowsClockwise, CaretDown, ChartLine, ClockCounterClockwise, FrameCorners, MagnifyingGlass, PaintBrushBroad, SlidersHorizontal, SquareSplitHorizontal, SquaresFour, Table, X, Warning } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { canChart, isTable, readFile, typed, type Incoming } from '../import'
import { credited, markOf, MAX_ROWS, nameOf, readPaste } from '../chart/data'
import { copyPng, saveBackup, saveCsv, savePng, saveSvg } from '../export'
import { runChecks } from '../chart/checks'
import { aboutOf, facing, tally } from '../chart/long'
import { draft } from '../chart/draft'
import { add, asOpened, isTool, peek, openPart, pick, redo, restore, undo, useChart, useStore } from '../store'
import { Canvas, removeBand, removeLine, removeNote } from './Canvas'
import { useMaps } from './Chart'
import { Strip } from './Charts'
import { CalcButton } from './Calculate'
import { DataGrid, MarkPicker, SwapButton } from './DataGrid'
import { dropFrom, TOOLS } from './Inspector'
import { addThemes, useMine } from './mine'
import { toggleMode, useMode } from './mode'
import { Keys } from './Keys'
import { Library } from './Library'
import { Versions } from './VersionWindow'
import { addVersions, keepVersion, useVersions } from './kept'
import { NewChart } from './NewChart'
import { Palette } from './Palette'
import { MakeSet, ReplaceData } from './Reuse'
import { addMaps } from './maps'
import { addTemplates, useTemplates } from './templates'
import type { Spec } from '../chart/types'
import type { Example } from '../examples'
import { hide, Toast, toast } from './toast'
import { Destinations } from './Destinations'
import { WebDialog } from './WebDialog'

const typing = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('input:not([type=radio]), textarea, [contenteditable]')

export function App() {
  const [search, setSearch] = useState(false)
  const origin = useRef<Element | null>(null)
  /** Data waiting in the new chart window, or null when it is closed. */
  const [making, setMaking] = useState<Incoming | null>(null)
  /** The shelf a new chart goes on. Without one it joins the chart in use. */
  const [shelf, setShelf] = useState<string | null>(null)
  const here = useStore((s) => s.charts.find((c) => c.id === s.current)!.shelf)
  const start = (on: string | null = null) => { hide(); setShelf(on); setMaking(typed('')) }
  const [web, setWeb] = useState(false)
  const [reuse, setReuse] = useState<'replace' | 'set' | null>(null)
  const [all, setAll] = useState(false)
  /** The examples and their window come in a file of their own. */
  const [gallery, setGallery] = useState<{ Gallery: typeof import('./Gallery').default; list: Example[] } | null>(null)
  const browse = () => { Promise.all([import('./Gallery'), import('../examples')]).then(([g, x]) => { setMaking(null); setGallery({ Gallery: g.default, list: x.examples() }) }, () => toast('The examples could not be loaded, try again')) }
  const [data, setData] = useState(false)
  const [places, setPlaces] = useState(false), [listed, setListed] = useState(false)
  const [versions, setVersions] = useState<'chart' | 'deleted' | null>(null)
  // Beside a tall sheet the table goes to the left, so neither has to shrink.
  const tall = useStore((s) => { const c = s.charts.find((x) => x.id === s.current)!; return c.height > c.width })
  const [dropping, setDropping] = useState(false)

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase()
      if (mod && k === 'k') { e.preventDefault(); if (!document.querySelector('[cmdk-root]')) origin.current = document.activeElement; setSearch((v) => !v) }
      else if (mod && k === 's') {
        e.preventDefault()
        const { charts, current } = useStore.getState()
        void keepVersion(charts.find((c) => c.id === current)!, { kept: true }).then(() => toast(useVersions.getState().full ? 'The browser has no room for more versions' : 'Version kept'))
      }
      else if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() }
      else if (e.key === '?' && !typing(e.target) && !document.querySelector('[role=dialog]')) setListed(true)
      else if (e.key === 'Escape' && !typing(e.target)) {
        // One step back at a time: let go of the part, then the panel, then close the card.
        const { picked, part } = useStore.getState()
        if (picked) pick(null); else openPart(part === null || part === 'all' ? null : 'all')
      }
      else if ((e.key === 'Backspace' || e.key === 'Delete') && !typing(e.target)) {
        const p = useStore.getState().picked
        if (p?.startsWith('note:')) removeNote(p.slice(5))
        if (p?.startsWith('ref:')) removeLine(p.slice(4))
        if (p?.startsWith('overlay:')) dropFrom('overlays', p.slice(8))
        if (p?.startsWith('fill:')) dropFrom('fills', p.slice(5))
        if (p?.startsWith('band:')) removeBand(p.slice(5))
      }
    }
    // Held, not switched, so the chart cannot be left in its old state by accident.
    const compare = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'b' || e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || document.querySelector('[role=dialog]')) return
      const { charts, current } = useStore.getState()
      if (!e.repeat) peek(e.type === 'keydown' ? asOpened(charts.find((c) => c.id === current)!) : null)
    }
    const release = () => peek(null)
    const paste = (e: ClipboardEvent) => {
      if (typing(e.target)) return
      const text = e.clipboardData?.getData('text/plain') ?? '', { table, full, total, source, foot, title, about } = readPaste(text), mark = markOf(text)
      if (!isTable(table)) return text.trim() ? toast('To paste a chart, copy a table with a column of labels and one of numbers') : undefined
      if (!canChart(table, mark)) return toast('No column of numbers in what you pasted')
      const seen = facing(full), { turned, by, latest, choice } = seen, ready = seen.table.slice(0, MAX_ROWS + 1)
      add({ ...draft(ready, undefined, mark, turned ? seen.table.length - 1 : total), ...(mark !== 'auto' && { unsure: true as const }), source: credited(source, foot), title, description: aboutOf(seen, { title, about }) })
      toast(tally(table) ? `Counted answers for ${ready[0][0]}` : choice ? `New chart of ${choice.value}, one of ${choice.options.length} in your data. Use New chart to choose another` : latest ? `New chart of ${latest}, the latest in your data` : by ? `New chart, with a column for each ${by}` : turned ? 'New chart, with the dates across the top turned to run down' : total > MAX_ROWS ? `New chart from the first ${MAX_ROWS.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} rows` : 'New chart from your clipboard')
    }
    const by = (e: Event) => { if (e.type === 'pointerdown') delete document.documentElement.dataset.by; else if (/^(Tab|Arrow)/.test((e as KeyboardEvent).key) && !typing(e.target)) document.documentElement.dataset.by = 'keys' }
    window.addEventListener('pointerdown', by, true)
    window.addEventListener('keydown', by, true)
    window.addEventListener('keydown', keys)
    window.addEventListener('paste', paste)
    window.addEventListener('keydown', compare)
    window.addEventListener('keyup', compare)
    window.addEventListener('blur', release)
    return () => { window.removeEventListener('pointerdown', by, true); window.removeEventListener('keydown', by, true); window.removeEventListener('keydown', compare); window.removeEventListener('keyup', compare); window.removeEventListener('blur', release); window.removeEventListener('keydown', keys); window.removeEventListener('paste', paste) }
  }, [])

  // Search can open from anywhere, so remember where the keyboard was and go back there.
  useEffect(() => {
    if (search) return
    const back = origin.current
    const t = setTimeout(() => { if (document.activeElement === document.body && back?.isConnected) (back as HTMLElement).focus() })
    return () => clearTimeout(t)
  }, [search])

  const openSearch = () => { origin.current = document.activeElement; setSearch(true) }
  return (
    <div className="app" data-drop={dropping || undefined}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true) } }}
      onDragLeave={(e) => e.currentTarget.contains(e.relatedTarget as Node) || setDropping(false)}
      onDrop={(e) => { e.preventDefault(); setDropping(false); void readFile(e.dataTransfer.files[0]).then((t) => t && setMaking(t)) }}>
      <nav className="skips" aria-label="Skip to">
        {[['Chart', '.paper-svg'], ['Tools', '.tools button'], ['Your charts', '.strip button']].map(([name, to]) => <button key={name} onClick={() => document.querySelector<HTMLElement>(to)?.focus()}>Skip to {name.toLowerCase()}</button>)}
      </nav>
      <Bar onKeys={() => setListed(true)} onPlaces={() => setPlaces(true)} onVersions={setVersions} onAll={() => setAll(true)} data={data} onData={() => setData(!data)} onWeb={() => setWeb(true)} onNew={() => start()} onSearch={openSearch} />
      <main className="work" data-tall={tall || undefined}>
        <Canvas onSearch={openSearch} onData={() => setData(true)} />
        {data && <DataDrawer tall={tall} onClose={() => setData(false)} onReuse={setReuse} />}
      </main>
      <Strip onNew={() => start()} onAll={() => setAll(true)} />
      {all && <Library onClose={() => setAll(false)} onNew={start} onExamples={browse} />}
      {places && <Destinations onClose={() => setPlaces(false)} />}
      {versions && <Versions of={versions} onClose={() => setVersions(null)} />}
      {gallery && <gallery.Gallery list={gallery.list} shelf={shelf ?? here} onClose={() => { setGallery(null); setShelf(null) }} onMade={() => { setGallery(null); setShelf(null); setAll(false) }} />}
      <Palette onKeys={() => setListed(true)} onPlaces={() => setPlaces(true)} open={search} onOpen={setSearch} onNew={() => start()} onWeb={() => setWeb(true)} onData={() => setData(true)} onAll={() => setAll(true)} onExamples={browse} onVersions={setVersions} onReplace={() => setReuse('replace')} onSet={() => setReuse('set')} />
      {reuse === 'replace' && <ReplaceData onClose={() => setReuse(null)} />}
      {reuse === 'set' && <MakeSet onClose={() => setReuse(null)} onMade={() => { setReuse(null); setAll(true) }} />}
      <NewChart data={making} onData={(v) => { setMaking(v); if (!v) setShelf(null) }} shelf={shelf ?? here} onMade={() => setAll(false)} onExamples={browse} />
      {listed && <Keys onClose={() => setListed(false)} />}
      <WebDialog open={web} onOpen={setWeb} />
      <Toast />
    </div>
  )
}

interface Actions { onKeys: () => void; onPlaces: () => void; onVersions: (of: 'chart' | 'deleted') => void; onNew: () => void; onAll: () => void; onSearch: () => void; onWeb: () => void; data: boolean; onData: () => void }

const SIGNS = { type: <ChartLine />, theme: <PaintBrushBroad />, size: <FrameCorners /> }

function Bar({ onKeys, onPlaces, onVersions, onNew, onAll, onSearch, onWeb, data, onData }: Actions) {
  const spec = useChart()
  const part = useStore((s) => s.part), past = useStore((s) => s.past.length > 0 || s.aside !== null), future = useStore((s) => s.future.length), failed = useStore((s) => s.saveFailed)
  const maps = useMaps(), warning = useMemo(() => runChecks(spec).find((c) => c.serious), [spec, maps])
  const run = (fn: () => Promise<unknown>, done?: string) => async () => {
    try { await fn(); if (done) toast(done) } catch { toast('Export failed, try again') }
  }
  return (
    <header className="bar">
      <div>
        <Brand onKeys={onKeys} onNew={onNew} onAll={onAll} onDeleted={() => onVersions('deleted')} />
        <h1>{nameOf(spec)}</h1>
        {failed && <span className="bad" role="alert">Not saved, browser storage is full</span>}
      </div>
      <nav className="tools" aria-label="Chart tools">
        {(['type', 'theme', 'size'] as const).map((t) => <button key={t} className="tool" aria-pressed={part === t} onClick={() => openPart(part === t ? null : t)}>{SIGNS[t]}{TOOLS[t]}</button>)}
        <button className="tool" aria-pressed={data} onClick={onData}><Table />Data</button>
        <button className="tool" aria-pressed={part !== null && !isTool(part)} onClick={() => openPart(part === null || isTool(part) ? 'all' : null)}><SlidersHorizontal />Settings</button>
      </nav>
      <div>
        <button className="icon" aria-label="Search" title="Search ⌘K" onClick={onSearch}><MagnifyingGlass /></button>
        <button className="icon" aria-label="Undo" title="Undo ⌘Z" disabled={!past} onClick={undo}><ArrowUUpLeft /></button>
        <button className="icon" aria-label="Redo" title="Redo ⇧⌘Z" disabled={!future} onClick={redo}><ArrowUUpRight /></button>
        <Compare spec={spec} />
        <button className="icon" aria-label="Versions" title="Versions, ⌘S keeps one" onClick={() => onVersions('chart')}><ClockCounterClockwise /></button>
        <Menu.Root>
          <Menu.Trigger className="btn primary">Export</Menu.Trigger>
          <Menu.Portal><Menu.Positioner className="layer" sideOffset={8} align="end"><Menu.Popup className="popup menu">
            {/* What a reader could get wrong is said once more before the chart leaves. */}
            {warning && <><Menu.Item className="menu-item menu-warning" onClick={() => openPart('checks')}><Warning />{warning.text}</Menu.Item><Menu.Separator className="menu-line" /></>}
            <Menu.Item className="menu-item" onClick={run(() => copyPng(spec), 'Copied as PNG')}>Copy as PNG</Menu.Item>
            <Menu.Item className="menu-item" onClick={run(() => savePng(spec))}>Download PNG</Menu.Item>
            <Menu.Item className="menu-item" onClick={run(() => savePng(spec, 4))}>Download PNG for print</Menu.Item>
            <Menu.Item className="menu-item" onClick={run(() => savePng(spec, 2, true))}>Download PNG, no background</Menu.Item>
            <Menu.Separator className="menu-line" />
            <Menu.Item className="menu-item" onClick={run(() => saveSvg(spec))}>Download SVG</Menu.Item>
            <Menu.Item className="menu-item" onClick={run(() => saveCsv(spec))}>Download CSV</Menu.Item>
            <Menu.Separator className="menu-line" />
            <Menu.Item className="menu-item" onClick={onPlaces}>Sizes for posts and slides</Menu.Item>
            <Menu.Item className="menu-item" onClick={onWeb}>Put on a website</Menu.Item>
          </Menu.Popup></Menu.Positioner></Menu.Portal>
        </Menu.Root>
      </div>
    </header>
  )
}

/** Held down, it shows the chart as it was when it was opened. */
function Compare({ spec }: { spec: Spec }) {
  const was = asOpened(spec), off = () => peek(null)
  return (
    <button className="icon" aria-label="Hold to see the chart as you opened it" title="Hold to compare with the chart as you opened it, B" disabled={!was}
      onPointerDown={() => peek(was)} onPointerUp={off} onPointerLeave={off} onPointerCancel={off} onBlur={off}
      onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); peek(was) } }} onKeyUp={off}><SquareSplitHorizontal /></button>
  )
}

function Brand({ onKeys, onNew, onAll, onDeleted }: { onKeys: () => void; onDeleted: () => void; onNew: () => void; onAll: () => void }) {
  const file = useRef<HTMLInputElement>(null)
  const mode = useMode((s) => s.mode)
  async function read(f?: File) {
    if (!f) return
    let n = { read: 0, added: 0, lost: 0, now: new Map<string, string>() }, looks = 0
    try { const raw = JSON.parse(await f.text()); looks = addThemes(raw?.themes) + addTemplates(raw?.templates) + (await addMaps(raw?.maps)); n = restore(raw); await addVersions(raw?.versions, n.now) } catch { /* reported below */ }
    toast(n.added ? `${n.added} ${n.added === 1 ? 'chart' : 'charts'} restored${n.lost ? `, ${n.lost} could not be read` : ''}` : looks ? `${looks} ${looks === 1 ? 'theme, template or map' : 'themes, templates and maps'} restored` : n.read ? 'Those charts are already here' : 'That file is not a Vizette backup')
  }
  return <>
    <input ref={file} type="file" accept=".json" hidden aria-label="Backup file" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = '' }} />
    <Menu.Root>
      <Menu.Trigger className="brand" aria-label="Vizette menu"><svg viewBox="0 0 32 32" width="16" height="16" aria-hidden><path d="M11.07 13.12v10.56a2.6 2.6 0 0 1-4.73 1.49 11.8 11.8 0 0 1 0-13.54 2.6 2.6 0 0 1 4.73 1.49zM12.57 9.24a2.6 2.6 0 0 1 2.36-2.59 11.8 11.8 0 0 1 2.14 0 2.6 2.6 0 0 1 2.36 2.59v18.32a2.6 2.6 0 0 1-2.36 2.59 11.8 11.8 0 0 1-2.14 0 2.6 2.6 0 0 1-2.36-2.59zM20.93 5a2.6 2.6 0 0 1 2.6-2.6h1.67a2.6 2.6 0 0 1 2.6 2.6v13.4a11.8 11.8 0 0 1-2.14 6.77 2.6 2.6 0 0 1-4.73-1.49z" /></svg><CaretDown /></Menu.Trigger>
      <Menu.Portal><Menu.Positioner className="layer" sideOffset={8} align="start"><Menu.Popup className="popup menu">
        <Menu.Item className="menu-item" onClick={onNew}>New chart</Menu.Item>
        <Menu.Item className="menu-item" onClick={onAll}>Your charts</Menu.Item>
        <Menu.Item className="menu-item" onClick={onDeleted}>Deleted charts</Menu.Item>
        <Menu.Separator className="menu-line" />
        <Menu.Item className="menu-item" onClick={() => saveBackup(useStore.getState().charts, useMine.getState().themes, useTemplates.getState().list)}>Download a backup</Menu.Item>
        <Menu.Item className="menu-item" onClick={() => file.current?.click()}>Restore a backup</Menu.Item>
        <Menu.Separator className="menu-line" />
        <Menu.Item className="menu-item" onClick={toggleMode}>{mode === 'dark' ? 'Light interface' : 'Dark interface'}</Menu.Item>
        <Menu.Item className="menu-item" onClick={onKeys}>Keyboard and pointer</Menu.Item>
        <p className="menu-note">Charts are saved in this browser</p>
      </Menu.Popup></Menu.Positioner></Menu.Portal>
    </Menu.Root>
  </>
}

/** The table, under a wide sheet or beside a tall one. */
function DataDrawer({ tall, onClose, onReuse }: { tall: boolean; onClose: () => void; onReuse: (how: 'replace' | 'set') => void }) {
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
        <button className="btn quiet" onClick={() => onReuse('replace')}><ArrowsClockwise />Replace data</button><button className="btn quiet" onClick={() => onReuse('set')}><SquaresFour />Make a set</button><CalcButton /><MarkPicker /><SwapButton />
        <button className="icon" aria-label="Close data" onClick={onClose}><X /></button>
      </div>
      <DataGrid key={id} />
    </section>
  )
}
