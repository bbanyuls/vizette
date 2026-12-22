import { Dialog } from '@base-ui/react/dialog'
import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { nameOf } from '../chart/data'
import { sized } from '../chart/themes'
import type { Spec } from '../chart/types'
import { savePictures } from '../export'
import { addAll, useChart } from '../store'
import { Mini } from './Chart'
import { toast } from './toast'

/**
 * Where a picture goes, with the size that place asks for. `scale` is how many pixels one unit of the sheet gets.
 * `clear` stays empty above and below, where Instagram puts the account and the reply field over a story.
 */
const PLACES: { name: string; width: number; height: number; scale: number; clear?: [number, number] }[] = [
  { name: 'LinkedIn post', width: 1200, height: 1200, scale: 1 },
  { name: 'LinkedIn link', width: 1200, height: 627, scale: 1 },
  { name: 'Instagram post', width: 1080, height: 1350, scale: 1 },
  { name: 'Instagram story', width: 1080, height: 1920, scale: 1, clear: [250, 340] },
  { name: 'Article', width: 720, height: 460, scale: 2 },
  { name: 'Presentation', width: 1600, height: 900, scale: 2 },
]
const KEY = 'datahandle.places'
const last = () => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (Array.isArray(v)) return PLACES.map((p) => p.name).filter((n) => v.includes(n)) } catch { /* the usual ones */ } return ['LinkedIn post', 'Instagram post'] }

/** The chart at the sizes of several places at once. The chart itself stays as it is. */
export function Destinations({ onClose }: { onClose: () => void }) {
  const spec = useChart(), [on, setOn] = useState(last), [step, setStep] = useState<number | null>(null)
  const [all] = useState(() => PLACES.map((p) => ({ ...p, spec: sized(spec, p.width, p.height - (p.clear ? p.clear[0] + p.clear[1] : 0)) })))
  const some = all.filter((p) => on.includes(p.name))
  const pick = (name: string) => {
    const next = on.includes(name) ? on.filter((n) => n !== name) : [...on, name]
    setOn(next)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* only a preference */ }
  }
  const download = async () => {
    setStep(0)
    try { await savePictures(some, nameOf(spec), setStep); onClose() } catch { toast('Export failed, try again') }
    setStep(null)
  }
  const open = () => {
    addAll(some.map((p): Spec => ({ ...structuredClone(sized(spec, p.width, p.height)), id: crypto.randomUUID() })))
    onClose()
    toast(some.length === 1 ? 'Added as a chart' : `Added as ${some.length} charts`)
  }
  return (
    <Dialog.Root open onOpenChange={(v) => v || onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="scrim" />
        <Dialog.Popup className="popup dialog places">
          <header>
            <div><Dialog.Title>Sizes for posts and slides</Dialog.Title><Dialog.Description>Text and marks are fitted to each size. This chart stays as it is.</Dialog.Description></div>
            <Dialog.Close className="icon" aria-label="Close"><X /></Dialog.Close>
          </header>
          <div className="spots" role="group" aria-label="Sizes">
            {all.map((p) => (
              <button key={p.name} aria-pressed={on.includes(p.name)} onClick={() => pick(p.name)}>
                <span className="spot"><span style={{ aspectRatio: `${p.width} / ${p.height}`, [p.width > p.height * 1.2 ? 'width' : 'height']: '100%', background: spec.style.background }}><span style={{ marginTop: `${(100 * (p.clear?.[0] ?? 0)) / p.width}%` }}><Mini spec={p.spec} /></span></span></span>
                <span><i aria-hidden><Check /></i><b>{p.name}</b><small>{p.width * p.scale} × {p.height * p.scale}</small></span>
              </button>
            ))}
          </div>
          <div className="dialog-foot">
            <button className="btn" disabled={!some.length || step !== null} onClick={open}>{some.length > 1 ? 'Add as charts' : 'Add as a chart'}</button>
            <button className="btn primary" disabled={!some.length || step !== null} onClick={() => void download()}>{step !== null ? `Drawing ${step + 1} of ${some.length}` : some.length > 1 ? `Download ${some.length} PNGs` : 'Download PNG'}</button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
