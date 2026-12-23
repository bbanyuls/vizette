import { Dialog } from '@base-ui/react/dialog'
import { Check, X } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { nameOf } from '../chart/data'
import { PLACES } from '../chart/sizes'
import { sized } from '../chart/themes'
import type { Spec } from '../chart/types'
import { savePictures } from '../export'
import { Art } from '../picture/Art'
import { colorsIn, onPicture } from '../picture/lines'
import { plain } from '../picture/paint'
import { said, shades } from '../picture/shades'
import { addAll, useChart } from '../store'
import { Mini } from './Chart'
import { toast } from './toast'

const KEY = 'datahandle.places', PICTURE = 'datahandle.picture'
const last = () => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (Array.isArray(v)) return PLACES.map((p) => p.name).filter((n) => v.includes(n)) } catch { /* the usual ones */ } return ['LinkedIn post', 'Instagram post'] }
/** Which color of the chart the picture behind it had last, or none. */
const lastColor = () => { try { return Number(localStorage.getItem(PICTURE) ?? -1) } catch { return -1 } }
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* only a preference */ } }

/** The chart at the sizes of several places at once. The chart itself stays as it is. */
export function Destinations({ onClose }: { onClose: () => void }) {
  const spec = useChart(), [on, setOn] = useState(last), [step, setStep] = useState<number | null>(null)
  const colors = useMemo(() => colorsIn(spec), [spec]), [chosen, setChosen] = useState(lastColor), color = chosen < 0 ? undefined : (colors[chosen] ?? colors[0]), painted = color !== undefined
  const all = useMemo(() => PLACES.map((p) => ({ ...p, spec: sized(spec, p.width, p.height - (p.clear ? p.clear[0] + p.clear[1] : 0), p.by), on: painted ? onPicture(spec, p) : undefined })), [spec, painted])
  const some = all.filter((p) => on.includes(p.name))
  const pick = (name: string) => {
    const next = on.includes(name) ? on.filter((n) => n !== name) : [...on, name]
    setOn(next)
    keep(KEY, JSON.stringify(next))
  }
  const paintIn = (i: number) => { setChosen(i); keep(PICTURE, String(i)) }
  const download = async () => {
    setStep(0)
    try { await savePictures(some, nameOf(spec), setStep, color); onClose() } catch { toast('Export failed, try again') }
    setStep(null)
  }
  const open = () => {
    addAll(some.map((p): Spec => ({ ...structuredClone(sized(spec, p.width, p.height, p.by)), id: crypto.randomUUID() })))
    onClose()
    toast(some.length === 1 ? 'Added as a chart' : `Added as ${some.length} charts`)
  }
  return (
    <Dialog.Root open onOpenChange={(v) => v || onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="scrim" />
        <Dialog.Popup className="popup dialog places">
          <header>
            <div><Dialog.Title>Sizes for posts and slides</Dialog.Title><Dialog.Description>Text and marks are fitted to each size. {painted ? 'The background is only in the pictures.' : 'This chart stays as it is.'}</Dialog.Description></div>
            <Dialog.Close className="icon" aria-label="Close"><X /></Dialog.Close>
          </header>
          <div className="spots" role="group" aria-label="Sizes">
            {all.map((p) => (
              <button key={p.name} aria-pressed={on.includes(p.name)} onClick={() => pick(p.name)}>
                <span className="spot"><span style={{ aspectRatio: `${p.width} / ${p.height}`, [p.width > p.height * 1.2 ? 'width' : 'height']: '100%', background: spec.style.background }}>{p.on && color
                  ? <><Art lines={p.on.lines} colors={shades(color)} /><span className="on" style={{ width: `${(100 * p.on.spec.width) / p.width}%`, margin: `${(100 * p.on.y) / p.width}% auto 0` }}><Mini spec={p.on.spec} /></span></>
                  : <span style={{ marginTop: `${(100 * (p.clear?.[0] ?? 0)) / p.width}%` }}><Mini spec={p.spec} /></span>}</span></span>
                <span><i aria-hidden><Check /></i><b>{p.name}</b><small>{p.width * p.scale} × {p.height * p.scale}</small></span>
              </button>
            ))}
          </div>
          <div className="dialog-foot">
            {colors.length > 0 && <div className="behind" role="group" aria-label="Background">
              <span>Background</span>
              <button className="none" aria-label="No background" title="None" aria-pressed={!painted} onClick={() => paintIn(-1)} />
              {colors.map((c, i) => <button key={c} aria-label={`Painted in ${said(c)}`} title={`Painted from this chart, in ${said(c)}`} aria-pressed={c === color} style={{ background: plain(shades(c)) }} onClick={() => paintIn(i)} />)}
            </div>}
            <button className="btn" disabled={!some.length || step !== null} onClick={open}>{some.length > 1 ? 'Add as charts' : 'Add as a chart'}</button>
            <button className="btn primary" disabled={!some.length || step !== null} onClick={() => void download()}>{step !== null ? `Drawing ${step + 1} of ${some.length}` : some.length > 1 ? `Download ${some.length} PNGs` : 'Download PNG'}</button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
