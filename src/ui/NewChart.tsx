import { Dialog } from '@base-ui/react/dialog'
import { ClipboardText, Trash } from '@phosphor-icons/react'
import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { credited, decimalMark, markOf, MAX_ROWS, readPaste, readTable, skipped, suggestTypes, toNumber, unclear } from '../chart/data'
import { aboutOf, facing, tally, type Facing } from '../chart/long'
import { areCities, isRoutes, mapOfWords, siteOf, siteState } from '../chart/maps'
import { baseFrom, labelOf, matchPlaces, positions } from '../chart/places'
import { refit } from '../chart/reuse'
import { drawn, render } from '../chart/render'
import { isMap, TYPES, type ChartType } from '../chart/types'
import { canChart, readFile, typed, type Incoming } from '../import'
import { useMaps } from './Chart'
import { Pick } from './controls'
import { draft } from '../chart/draft'
import { add, useStore, write } from '../store'
import { removeTemplate, returnTemplate, useTemplates } from './templates'
import { toast } from './toast'

const MAP = 'State\tSample visits\nCA\t940\nTX\t620\nNY\t590\nWA\t480\nOR\t280\nAZ\t320\nFL\t520\nCO\t360\nIL\t490\nNV\t180\nUT\t260\nMA\t410\nGA\t290\nNC\t340\nVA\t430'
const EXAMPLE = 'Month\tMadrid\tBarcelona\tValencia\nJan\t10\t14\t16\nFeb\t12\t15\t17\nMar\t16\t17\t19\nApr\t18\t19\t21\nMay\t23\t22\t24\nJun\t29\t26\t28\nJul\t33\t29\t30\nAug\t32\t29\t31\nSep\t27\t26\t28\nOct\t20\t22\t24\nNov\t14\t17\t20\nDec\t10\t14\t17'

export function NewChart({ data, onData, shelf, onMade, onExamples }: { onExamples: () => void; data: Incoming | null; onData: (v: Incoming | null) => void; shelf: string; onMade: () => void }) {
  const text = data?.text ?? null, mark = data?.mark ?? 'auto'
  // What was chosen for the decimals stays while the text is changed.
  const onText = (v: string) => { const now = typed(v); onData(mark === markOf(text ?? '') ? now : { ...now, mark }) }
  const file = useRef<HTMLInputElement>(null), maps = useMaps()
  /** A chart was just made, so its title is next and the window must not take the focus back. */
  const made = useRef(false)
  const [choice, setChoice] = useState<string | null>(null)
  const settled = useDeferredValue(text ?? '')
  /** Which numbers to draw, when the table holds several. */
  const [about, setAbout] = useState<string>()
  const { raw, table, total, named, ready, turned, by, latest, left, choice: several, topic, source, foot, full, title, notes } = useMemo(() => {
    const read = readPaste(settled), ready = canChart(read.table, mark)
    const seen: Facing = ready ? facing(read.full, about) : { table: read.table, turned: false }
    return { ...read, notes: read.left, left: undefined, by: undefined, ...seen, topic: aboutOf(seen, read), raw: read.table, ready, table: seen.table.slice(0, MAX_ROWS + 1), total: seen.turned ? seen.table.length - 1 : read.total }
  }, [settled, mark, maps, about])
  const vague = ready && data?.mark !== undefined ? unclear(raw) : null, read = mark === 'auto' ? decimalMark(raw.slice(1).flatMap((r) => r.slice(1))) : mark
  const odd = ready ? null : skipped({ table: raw, mark })
  /** A table is read as it was pasted. Charts may need it turned. */
  const facingFor = (t: ChartType) => (t === 'table' ? raw : table)
  const [restored, setRestored] = useState<{ table: string[][]; type: ChartType; names: string[] }>()
  const options = useMemo(() => {
    if (!ready) return []
    const { cats, series } = readTable(table, mark)
    const found = matchPlaces(cats, baseFrom(table[0][0])).rows.size, maps: ChartType[] = found >= Math.max(1, cats.length / 2) ? ['region-map', 'symbol-map'] : []
    if (!maps.length && cats.length > 1 && areCities(cats)) maps.push('symbol-map', 'locator-map')
    const [first, ...others] = suggestTypes(table)
    // Positions have no other use than a map. A long list of places reads best as one too.
    const best: ChartType[] = isRoutes(table) ? ['route-map', ...(series.length ? [first] : [])] : !series.length ? mapOfWords(table) === 'locator-map' ? ['locator-map', 'region-map'] : ['region-map', 'symbol-map', 'locator-map'] : positions(series) ? series.length > 2 ? ['symbol-map', 'locator-map'] : ['locator-map', 'symbol-map'] : first === 'histogram' && found > cats.length * 0.9 ? [...maps, first, ...others] : [first, ...maps, ...others]
    return [...best.slice(0, 5), ...(series.length ? ['table' as const] : [])].map((type) => {
      const spec = { ...draft(facingFor(type), type, mark, total), source: credited(source, foot), title, description: type === 'table' ? '' : topic }
      const bounds = [...spec.fills.flatMap(f => [f.from, f.to]), ...spec.overlays.flatMap(o => [o.column, o.to])].filter(Boolean)
      const optional = Object.keys(spec.series).filter(n => spec.series[n].hidden && !bounds.includes(n))
      if (restored?.table === table && restored.type === type) {
        for (const n of optional) if (restored.names.includes(n)) spec.series[n].hidden = false
      }
      return { bounds, optional, id: type as string, name: TYPES.find((t) => t.id === type)!.name, spec, html: { __html: render({ ...spec, style: { ...spec.style, padding: 16 } }, { width: 400, height: 260 }) } }
    })
  }, [table, raw, ready, mark, total, maps, restored])
  const templates = useTemplates((s) => s.list)
  const kept = useMemo(() => (ready ? templates.map((t) => {
    const { spec } = refit(t.spec, full, mark, about)
    return { id: 'own:' + t.id, name: t.name, spec: { ...spec, description: topic, id: crypto.randomUUID() }, html: { __html: render(spec) } }
  }) : []), [templates, raw, ready, mark, total, maps])
  const every = [...options, ...kept], chosen = every.find((o) => o.id === choice) ?? every[0]
  const selected = options.find(o => o === chosen)
  const spec = chosen?.spec
  const geo = spec && isMap(spec.type) ? readTable(spec.table, spec.mark) : null
  const match = spec && geo && !(spec.type !== 'region-map' && positions(geo.series)) && siteState(spec, geo) === 'here' ? siteOf(spec, geo) : null, asked = match && geo ? match.links.length ? match.missing.length + (match.spots?.length ?? 0) : geo.cats.length : 0
  const close = () => { setRestored(undefined); setChoice(null); setAbout(undefined); onData(null) }
  const make = (o: (typeof every)[number]) => { add({ ...o.spec, shelf }); made.current = true; close(); onMade() }

  return (
    <Dialog.Root open={text !== null} onOpenChange={(v) => v || close()}
      onOpenChangeComplete={(open) => { if (open) made.current = false; else if (made.current) write('title') }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="scrim" />
        <Dialog.Popup className="popup dialog" onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && chosen) { e.preventDefault(); make(chosen) } }} finalFocus={() => (made.current ? false : document.querySelector<HTMLElement>('.paper-svg'))}>
          <Dialog.Title>New chart</Dialog.Title>
          <Dialog.Description>{chosen ? 'Choose a preview, then select Create chart. You can change the chart type later.' : 'Paste a table or choose a file. Put column names in the first row.'}</Dialog.Description>
          <div className="make">
            <div>
              {data && data.sheets.length > 1 && <Pick label="Sheet to use" value={data.sheets.find((x) => x.text === data.text)?.name ?? data.sheets[0].name} options={data.sheets.map((x) => ({ value: x.name, label: x.name }))}
                onChange={(n) => onData({ ...data, text: data.sheets.find((x) => x.name === n)!.text })} />}
              <textarea className="field data" aria-label="Your data" value={text ?? ''} spellCheck={false} placeholder="Paste cells from Excel or Google Sheets" onChange={(e) => onText(e.target.value)} onPaste={(e) => { const el = e.currentTarget; requestAnimationFrame(() => { el.scrollLeft = 0 }) }} />
              {several && <label className="several"><span>{several.label}</span><Pick label={`${several.label} to draw`} value={several.value} options={several.options.map((o) => ({ value: o, label: o }))} onChange={setAbout} /></label>}
              {vague && <label className="several"><span>{vague} is</span><Pick label={`How to read ${vague}`} value={read} options={(['.', ','] as const).map((m) => ({ value: m, label: `${toNumber(vague, m)!.toLocaleString('en-US')}${m === (vague.includes(',') ? ',' : '.') ? ', a decimal' : ', in thousands'}` }))} onChange={(m) => onData({ text: text ?? '', sheets: data?.sheets ?? [], mark: m as '.' | ',' })} /></label>}
              <p className="hint" role="status">{!settled.trim() ? 'Or drop a CSV or Excel file here' : !ready ? odd ? `“${odd.cell}”${odd.name ? ` under ${odd.name}` : ''} is not a number we can read` : 'Needs a column of labels and a column of numbers, or places and words for a map'
                : total > MAX_ROWS ? `Using the first ${MAX_ROWS.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} rows` : `${total} ${total === 1 ? 'row' : 'rows'}, ${table[0].length - 1} ${table[0].length === 2 ? 'column' : 'columns'}${latest ? `. Only ${latest} is drawn` : by ? `. Each ${by} got a column of its own` : tally(raw) ? '. Answers are counted' : turned ? '. The dates across the top now run down' : ''}${foot.length ? `. The ${foot.length > 1 ? 'footnotes stand' : 'footnote stands'} beside the source` : source ? '. The last line became the source' : ''}${left ? `. ${left} is the sum of the others and is not drawn` : ''}${notes.length ? `. Left out: “${notes[0].slice(0, 60)}${notes[0].length > 60 ? '…' : ''}”${notes.length > 1 ? ` and ${notes.length - 1} more` : ''}` : ''}${named ? '. No names in the first row, so some were added' : ''}`}</p>
              {selected && (selected.bounds.length > 0 || selected.optional.length > 0 || selected.spec.panels) && <div className="import-fields">
                <p><strong>{selected.spec.panels ? 'Separate panels' : 'Drawn'}</strong> · {drawn(selected.spec).series.map(x => x.name).join(', ')}</p>
                {selected.bounds.length > 0 && <p><strong>Range</strong> · {selected.bounds.join(' to ')}</p>}
                {selected.optional.map(name => <label key={name}>
                  <input type="checkbox" checked={!selected.spec.series[name].hidden} onChange={e => {
                    const names = selected.optional.filter(n => n === name ? e.target.checked : !selected.spec.series[n].hidden)
                    setRestored({ table, type: selected.spec.type, names })
                  }} />
                  Include {name}
                </label>)}
              </div>}
              {match && <div className="import-fields" role="status">
                <p><strong>{labelOf(match.base)}</strong> · {asked - match.missing.length} of {asked} places matched</p>
                {!!match.missing.length && <p>Unmatched or repeated · {match.missing.slice(0, 3).join(', ')}{match.missing.length > 3 ? '…' : ''}</p>}
              </div>}
            </div>
            <div className="options" role="group" aria-label="Charts that suit your data">
              {options.map((o) => (
                <button key={o.id} aria-label={o.name} aria-pressed={o === chosen} onClick={() => setChoice(o.id)} onDoubleClick={() => make(o)}><span aria-hidden dangerouslySetInnerHTML={o.html} />{o.name}</button>
              ))}
              {kept.length > 0 && <h3>Your templates</h3>}
              {kept.map((o, i) => (
                <div key={o.id} className="kept">
                  <button aria-label={`Template ${o.name}`} aria-pressed={o === chosen} onClick={() => setChoice(o.id)} onDoubleClick={() => make(o)}><span aria-hidden style={{ background: o.spec.style.background }} dangerouslySetInnerHTML={o.html} />{o.name}</button>
                  <button className="icon" aria-label={`Delete template ${o.name}`} title="Delete template" onClick={() => { const t = templates[i]; if (removeTemplate(t.id)) { useStore.setState({ aside: () => returnTemplate(t, i) }); toast('Template deleted, ⌘Z to undo') } }}><Trash /></button>
                </div>
              ))}
              {!options.length && <div className="waiting"><ClipboardText /><p>Your chart previews will appear here</p><button className="btn" onClick={onExamples}>Start from an example</button><button className="btn" onClick={() => onData(typed(EXAMPLE))}>Try sample data</button><button className="btn" onClick={() => { setChoice('region-map'); onData(typed(MAP)) }}>Try a map</button></div>}
            </div>
          </div>
          <input ref={file} type="file" accept=".csv,.tsv,.txt,.xlsx" hidden aria-label="Data file" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; const t = await readFile(f); if (t) onData(t) }} />
          <div className="dialog-foot">
            <button className="btn" onClick={() => file.current?.click()}>Choose a file</button>
            <button className="btn primary" title="Create chart ⌘Enter" disabled={!chosen} onClick={() => chosen && make(chosen)}>Create chart</button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
