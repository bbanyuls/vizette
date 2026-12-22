import { Dialog } from '@base-ui/react/dialog'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { fetchCSV, refresh, sourceURL } from '../chart/feed'
import { dataOf, readPaste, readTable } from '../chart/data'
import { makeSet, MOST, refit, splitsOf } from '../chart/reuse'
import { mapOfWords } from '../chart/maps'
import type { Spec } from '../chart/types'
import { isTable, readFile, typed, type Incoming } from '../import'
import { addAll, edit, useChart } from '../store'
import { Mini } from './Chart'
import { Field, Pick, Segment } from './controls'
import { toast } from './toast'

const toSheet = () => document.querySelector<HTMLElement>('.paper-svg')
const count = (n: number, one: string) => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`

/** New numbers in a finished chart, seen before they are used. */
export function ReplaceData({ onClose }: { onClose: () => void }) {
  const spec = useChart()
  const [data, setData] = useState<Incoming>(() => typed('')), file = useRef<HTMLInputElement>(null)
  const settled = useDeferredValue(data)
  const [linked, setLinked] = useState(!!spec.feed)
  const [url, setUrl] = useState(spec.feed?.url ?? '')
  const [result, setPreview] = useState<{ original: Spec; update: ReturnType<typeof refresh> }>()
  const preview = result?.original === spec ? result.update : undefined
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const load = async () => {
    const controller = new AbortController()
    request.current = controller
    setBusy(true); setPreview(undefined); setMessage('')
    try {
      const csv = await fetchCSV(sourceURL(url), AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]))
      if (!controller.signal.aborted) setPreview({ original: spec, update: refresh(spec, csv) })
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error && error.name === 'Error' ? error.message : 'Could not read the CSV. Check the link and whether the host allows browser downloads.')
    } finally { setBusy(false) }
  }
  const manual = useMemo(() => {
    const { table, full } = readPaste(settled.text)
    return isTable(table) && (readTable(table, settled.mark).series.length || mapOfWords(table)) ? refit(spec, full, settled.mark) : null
  }, [settled, spec])
  const made = linked ? preview : data === settled ? manual : null
  const size = (s: Spec) => `${count(s.table.length - 1, 'row')}, ${count(s.table[0].length - 1, 'column')}`
  const use = () => { edit((s) => ({ ...made!.spec, feed: linked ? { url: sourceURL(url), updated: Date.now() } : undefined, id: s.id, shelf: s.shelf })); onClose(); toast('Data replaced, ⌘Z to undo') }
  return (
    <Dialog.Root open onOpenChange={(v) => v || onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="scrim" />
        <Dialog.Popup className="popup dialog replace" finalFocus={toSheet}>
          <Dialog.Title>Replace data</Dialog.Title>
          <Dialog.Description>The design stays. Colors, notes and labels follow the names in your table</Dialog.Description>
          <div className="make">
            <div>
              <Segment label="Data source" value={linked ? 'link' : 'manual'} options={[{ value: 'manual', label: 'Paste or file' }, { value: 'link', label: 'Linked CSV' }]} onChange={v => setLinked(v === 'link')} />
              {linked ? <>
                <label className="hint" htmlFor="csv-link">Public CSV download link</label>
                <input id="csv-link" className="field" type="url" placeholder="https://…" value={url} disabled={busy} onChange={e => { setUrl(e.target.value); setPreview(undefined); setMessage('') }} />
                <p className="hint">Use a public HTTPS link without secrets. The address stays in the chart and its backups. Refresh manually here.</p>
                <button className="btn" disabled={busy || !sourceURL(url)} onClick={load}>{busy ? 'Checking…' : 'Check for updates'}</button>
                {spec.feed && <p className="hint">Last applied {new Date(spec.feed.updated).toLocaleString()}</p>}
                {result && !preview && <p role="alert">The chart changed. Check for updates again.</p>}
                {message && <p role="alert">{message} Your chart is unchanged.</p>}
                {preview && <div className="feed-changes" role="status">
                  <strong>{count(preview.changed, 'value')} changed</strong>
                  <p>{count(preview.added, 'row')} added · {count(preview.removed, 'row')} removed</p>
                  {preview.reordered && <p>Row order changed</p>}
                  {preview.changes.map((change, i) => <p key={i}>{change}</p>)}
                </div>}
              </> : <>
              {spec.feed && <p className="hint">Replacing manually disconnects the CSV link.</p>}
              {data.sheets.length > 1 && <Pick label="Sheet to use" value={data.sheets.find((x) => x.text === data.text)?.name ?? data.sheets[0].name} options={data.sheets.map((x) => ({ value: x.name, label: x.name }))} onChange={(n) => setData({ ...data, text: data.sheets.find((x) => x.name === n)!.text })} />}
              <textarea className="field data" aria-label="New data" value={data.text} spellCheck={false} placeholder="Paste cells from Excel or Google Sheets" onChange={(e) => setData(typed(e.target.value))} />
              <p className="hint" role="status">{made ? `${size(made.spec)}. Before: ${size(spec)}` : settled.text.trim() ? 'Needs a column of labels and a column of numbers' : `Now: ${size(spec)}`}</p>
            </>}
            </div>
            <div className="refit">
              <Mini spec={made?.spec ?? spec} />
              {made && (made.lost.length ? <p role="status"><strong>Not in the new data: {made.lost.slice(0, 6).join(', ')}{made.lost.length > 6 ? ` and ${made.lost.length - 6} more` : ''}.</strong> What was tied to {made.lost.length === 1 ? 'it' : 'them'}, such as a color or a label, does not show.</p>
                : <p role="status">Every name the design uses was found.</p>)}
              {made && (spec.title || spec.description) && <p className="hint">Check that the title and description are still true.</p>}
            </div>
          </div>
          <input ref={file} type="file" accept=".csv,.tsv,.txt,.xlsx" hidden aria-label="New data file" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; const t = await readFile(f); if (t) setData(t) }} />
          <div className="dialog-foot">
            {linked ? spec.feed ? <button className="btn" onClick={() => { edit(s => ({ ...s, feed: undefined })); onClose(); toast('Link removed, data kept') }}>Disconnect link</button> : <span /> : <button className="btn" onClick={() => file.current?.click()}>Choose a file</button>}
            <button className="btn primary" disabled={!made} onClick={use}>{linked ? 'Apply update' : 'Replace data'}</button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** A title that names one of the parts, such as "Rents in Madrid", with the name left open. */
function openTitle(s: Spec, by: string): string {
  const d = dataOf(s), names = by === 'column' ? d.series.map((x) => x.name) : by === 'row' ? d.cats : []
  const all = names.filter((n) => n.length > 2 && s.title.includes(n)).sort((a, b) => b.length - a.length), found = all[0]
  // What is said about one part is not true of the next, so each gets a sentence from its own data.
  if (s.title === s.claim?.text || (found && (s.title.startsWith(found) || all.length > 1 || /\d/.test(s.title.replace(found, ''))))) return by === 'column' ? '{headline}' : '{name}: {headline}'
  return found ? s.title.replace(found, '{name}') : s.title ? `${s.title}: {name}` : '{name}'
}

/** One chart for each column, row or group, all in the look of this one. */
export function MakeSet({ onClose, onMade }: { onClose: () => void; onMade: () => void }) {
  const spec = useChart(), splits = useMemo(() => splitsOf(spec), [spec])
  const [by, setBy] = useState(splits[0]?.id ?? ''), [own, setOwn] = useState<string | null>(null), [together, setTogether] = useState(true)
  const title = own ?? openTitle(spec, by), late = useDeferredValue(title)
  const made = useMemo(() => (by ? makeSet(spec, by, late, together) : []), [spec, by, late, together])
  const all = splits.find((x) => x.id === by)?.count ?? 0
  const make = () => {
    const shelf = (spec.title || 'New set').slice(0, 60)
    addAll(made.map((c) => ({ ...c, shelf })))
    toast(`${count(made.length, 'chart')} made, ⌘Z to undo`)
    onMade()
  }
  return (
    <Dialog.Root open onOpenChange={(v) => v || onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="scrim" />
        <Dialog.Popup className="popup dialog" finalFocus={toSheet}>
          <Dialog.Title>Make a set</Dialog.Title>
          <Dialog.Description>{splits.length ? 'Many charts from one table, all with the look of this one' : 'This table has one column of numbers, so there is nothing to split. Add columns, or a column of words such as a region'}</Dialog.Description>
          {splits.length > 0 && <div className="make">
            <div className="set">
              <h3>One chart for each</h3>
              <Segment label="One chart for each" value={by} options={splits.slice(0, 4).map((x) => ({ value: x.id, label: x.name }))} onChange={(v) => { setBy(v); setOwn(null) }} />
              <h3>Title</h3>
              <textarea className="field" rows={3} aria-label="Title of each chart" value={title} onChange={(e) => setOwn(e.target.value)} />
              <p className="hint">{'{name}'} becomes the name of each part, {'{value}'} its last number, and {'{headline}'} a sentence from its own data</p>
              <div className="setting"><span>Same scale in every chart</span><Field label="Same scale in every chart" control={{ kind: 'switch' }} value={together} onChange={setTogether} /></div>
            </div>
            <div className="set-view">
              {made.slice(0, 4).map((c) => <Mini key={c.id} spec={c} />)}
              <p className="hint" role="status">{made.length > 4 ? `And ${made.length - 4} more` : ''}{all > MOST ? `. A set has at most ${MOST} charts, so ${all - MOST} are left out` : ''}</p>
            </div>
          </div>}
          <div className="dialog-foot">
            <span className="hint">{made.length > 0 && 'They go on a shelf of their own'}</span>
            <button className="btn primary" disabled={!made.length} onClick={make}>{made.length ? `Make ${count(made.length, 'chart')}` : 'Make charts'}</button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
