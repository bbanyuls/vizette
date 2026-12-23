import { Popover } from '@base-ui/react/popover'
import { Calculator } from '@phosphor-icons/react'
import { useState } from 'react'
import { addCalc, canStandAlone, calcOf, CALCS, emptyIn } from '../chart/calc'
import { bare, dataOf } from '../chart/data'
import type { Calc } from '../chart/types'
import { edit, useChart } from '../store'
import { Field, Pick } from './controls'
import { toast } from './toast'

/** Adds a column worked out from others, such as growth or cases per 100,000 people. */
export function CalcButton() {
  const spec = useChart(), [open, setOpen] = useState(false)
  const names = dataOf(spec).series.map((x) => x.name)
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="btn quiet" disabled={!names.length}><Calculator />Calculate</Popover.Trigger>
      <Popover.Portal><Popover.Positioner sideOffset={8} align="start" className="layer"><Popover.Popup className="popup calc">
        <Make names={names} onDone={() => setOpen(false)} />
      </Popover.Popup></Popover.Positioner></Popover.Portal>
    </Popover.Root>
  )
}

function Make({ names, onDone }: { names: string[]; onDone: () => void }) {
  const spec = useChart()
  const [kind, setKind] = useState<Calc['kind']>('growth'), [of, setOf] = useState(names[0]), [by, setBy] = useState(names[1] ?? names[0]), [per, setPer] = useState('1')
  const [typed, setTyped] = useState<string | null>(null), [alone, setAlone] = useState<boolean | null>(null)
  const about = calcOf(kind), usual = about.name(bare(of), bare(by), +per), options = names.map((n) => ({ value: n, label: bare(n) }))
  // A percentage beside euros needs a scale of its own.
  const own = alone ?? about.unit !== 'same'
  const calc: Calc = { name: typed ?? usual, kind, of, by: about.two ? by : '', per: kind === 'per' ? +per : 1 }
  const next = addCalc(spec, calc, own), name = next.calcs.at(-1)?.name ?? '', empty = emptyIn(next, name)
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (empty) return; edit((s) => addCalc(s, calc, own)); onDone(); toast(`Column ${name} added, ⌘Z to undo`) }} style={{ display: 'contents' }}>
      <Popover.Title render={<h3 />}>New column</Popover.Title>
      <Pick label="What to calculate" value={kind} onChange={setKind} options={CALCS.filter((c) => !c.two || names.length > 1).map((c) => ({ value: c.kind, label: c.label }))} />
      <div className="setting"><span>{about.two ? 'First' : 'Column'}</span><Pick label="Column to use" value={of} onChange={setOf} options={options} /></div>
      {about.two && <div className="setting"><span>Second</span><Pick label="Second column" value={by} onChange={setBy} options={options} /></div>}
      {kind === 'per' && <div className="setting"><span>Per</span><Pick label="Per how many" value={per} onChange={setPer} options={['1', '100', '1000', '100000', '1000000'].map((v) => ({ value: v, label: Number(v).toLocaleString('en-US') }))} /></div>}
      <div className="setting"><span>Name</span><input className="field" aria-label="Name of the new column" value={typed ?? usual} onChange={(e) => setTyped(e.target.value)} /></div>
      {canStandAlone(spec) && <div className="setting"><span>Draw only this column</span><Field label="Draw only this column" control={{ kind: 'switch' }} value={own} onChange={setAlone} /></div>}
      {empty && <p className="error" role="status">Nothing to show. {about.two && of === by ? 'Choose two different columns' : 'These columns have no numbers this works with'}</p>}
      <button className="btn primary" disabled={empty}>Add column</button>
    </form>
  )
}
