import { Popover } from '@base-ui/react/popover'
import { Select } from '@base-ui/react/select'
import { Slider } from '@base-ui/react/slider'
import { Switch } from '@base-ui/react/switch'
import { CaretDown, Check, Trash, UploadSimple } from '@phosphor-icons/react'
import { useId, useRef, useState, type ReactNode } from 'react'
import { HexColorInput, HexColorPicker } from 'react-colorful'
import { dataOf, wordColumns } from '../chart/data'
import { baseOf } from '../chart/maps'
import { drawn } from '../chart/render'
import { areasOf, MAPS } from '../chart/places'
import { useMaps } from './Chart'
import { importMap, removeMap, useOwn } from './maps'
import { toast } from './toast'
import type { Control } from '../chart/settings'
import { useChart } from '../store'
import { scrub } from './scrub'

interface Props { label: string; value: any; onChange: (v: any) => void; disabled?: boolean }

export function ColorButton({ label, value, onChange, children, className = 'swatch', shown = value }: Props & { children?: ReactNode; className?: string; shown?: string }) {
  const palette = useChart().style.palette
  return (
    <Popover.Root>
      <Popover.Trigger className={className} aria-label={`${label}, ${value}`} style={{ '--c': shown } as React.CSSProperties}>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} className="layer">
          <Popover.Popup className="popup picker">
            <HexColorPicker color={value} onChange={onChange} />
            <div className="picker-row">{palette.map((c) => <button key={c} className="swatch" style={{ '--c': c } as React.CSSProperties} aria-label={`Use ${c}`} onClick={() => onChange(c)} />)}</div>
            <HexColorInput prefixed color={value} onChange={(c) => /^#[0-9a-f]{6}$/i.test(c) && onChange(c)} className="field" aria-label="Hex color" />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

export function Segment({ label, value, onChange, options }: Props & { options: { value: string; label: string }[] }) {
  const name = useId()
  return (
    <div className="segment" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={o.value}><input type="radio" name={name} checked={String(value) === o.value} onChange={() => onChange(typeof value === 'number' ? Number(o.value) : o.value)} /><span>{o.label}</span></label>
      ))}
    </div>
  )
}

export function Pick({ label, value, onChange, options }: Props & { options: { value: string; label: string }[] }) {
  return (
    <Select.Root items={options} value={value} onValueChange={(v) => v !== null && onChange(v)}>
      <Select.Trigger className="field select" aria-label={label}><Select.Value /><CaretDown /></Select.Trigger>
      <Select.Portal>
        <Select.Positioner sideOffset={4} className="layer" alignItemWithTrigger={false}>
          <Select.Popup className="popup menu">
            {options.map((o) => (
              <Select.Item key={o.value} value={o.value} className="menu-item"><Select.ItemText>{o.label}</Select.ItemText><Select.ItemIndicator><Check /></Select.ItemIndicator></Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
}

function Range({ label, value, onChange, min, max, step = 1, unit = '', zero }: Props & { min: number; max: number; step?: number; unit?: string; zero?: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const done = () => {
    const n = parseFloat(draft ?? '')
    if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
    setDraft(null)
  }
  return (
    <div className="range">
      <Slider.Root value={value} min={min} max={max} step={step} onValueChange={(v) => onChange(v)}>
        <Slider.Control className="slider">
          <Slider.Track className="slider-track"><Slider.Indicator className="slider-fill" /><Slider.Thumb className="slider-thumb" aria-label={label} /></Slider.Track>
        </Slider.Control>
      </Slider.Root>
      <span className="range-num">
        <input aria-label={`${label} value`} title={unit} value={draft ?? (value === 0 && zero ? zero : value)} onFocus={(e) => e.target.select()} inputMode="decimal" onChange={(e) => setDraft(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') setDraft(null) }}
          onPointerDown={scrub(value, { min, max, step }, (n) => { setDraft(null); onChange(n) })} />
      </span>
    </div>
  )
}

/** One column of the table, or none. */
function ColumnPick({ control, ...p }: Props & { control: Extract<Control, { none: string }> }) {
  const spec = useChart(), found = control.kind === 'words' ? wordColumns(spec) : control.kind === 'row' ? drawn(spec).cats.slice(1).map((name) => ({ name })) : dataOf(spec).series
  return <Pick {...p} options={[{ value: '', label: control.none }, ...found.map((x) => ({ value: x.name, label: x.name }))]} />
}

/** The maps to draw on, with the user's own and a way to add one. */
function MapPick(p: Props) {
  const own = useOwn((s) => s.list), file = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), mine = own.find((m) => 'own:' + m.id === p.value)
  return (
    <div className="map-pick">
      <Pick {...p} options={[...MAPS, ...own.map((m) => ({ value: 'own:' + m.id, label: m.name })), ...(String(p.value).startsWith('own:') && !mine ? [{ value: String(p.value), label: 'A map that is not here' }] : [])]} />
      <div>
        <button className="btn" disabled={busy} onClick={() => file.current?.click()}><UploadSimple />{busy ? 'Reading the map' : 'Add a map file'}</button>
        {mine && <button className="icon" aria-label={`Delete map ${mine.name}`} title="Delete map" onClick={async () => { await removeMap(mine.id); p.onChange('auto'); toast(`Map ${mine.name} deleted from this browser`) }}><Trash /></button>}
      </div>
      <input ref={file} type="file" accept=".json,.geojson,.topojson" hidden aria-label="Map file" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true); const m = await importMap(f); setBusy(false); if (m) p.onChange('own:' + m.id) }} />
    </div>
  )
}
/** What the map is zoomed to. */
function AreaPick(p: Props) {
  const spec = useChart()
  useMaps()
  const options = [{ value: '', label: 'Auto' }, { value: 'all', label: 'The whole map' }, { value: 'data', label: 'Places in the data' }, ...areasOf(baseOf(spec, dataOf(spec))).map((n) => ({ value: n, label: n }))]
  // A place on another map than this one has no effect.
  return <Pick {...p} value={options.some((o) => o.value === p.value) ? p.value : ''} options={options} />
}

export function Field({ control, error, ...p }: Props & { control: Control; error?: string }) {
  switch (control.kind) {
    case 'switch': return <Switch.Root className="switch" disabled={p.disabled} checked={p.value} onCheckedChange={p.onChange} aria-label={p.label}><Switch.Thumb className="switch-thumb" /></Switch.Root>
    case 'text': return <input className="field" aria-invalid={!!error || undefined} aria-label={p.label} value={p.value} placeholder={control.placeholder} onChange={(e) => p.onChange(e.target.value)} />
    case 'area': return <textarea className="field" rows={3} aria-label={p.label} value={p.value} placeholder={control.placeholder} onChange={(e) => p.onChange(e.target.value)} />
    case 'slider': return <Range {...p} {...control} />
    case 'segment': return <Segment {...p} options={control.options} />
    case 'select': return <Pick {...p} options={control.options} />
    case 'column': case 'words': case 'row': return <ColumnPick {...p} control={control} />
    case 'map': return <MapPick {...p} />
    case 'area-of-map': return <AreaPick {...p} />
    case 'color': return <ColorButton {...p} className="color"><i /><span>{String(p.value).slice(1)}</span></ColorButton>
  }
}
