import { Dialog } from '@base-ui/react/dialog'
import { useEffect, useState } from 'react'
import { embedCode, saveHtml, toHtml } from '../export'
import { publicTable, webHeight } from '../chart/page'
import { useChart } from '../store'
import { Segment } from './controls'
import { toast } from './toast'

export function WebDialog({ open, onOpen }: { open: boolean; onOpen: (v: boolean) => void }) {
  const spec = useChart()
  const [html, setHtml] = useState('')
  const [size, setSize] = useState('desktop')
  useEffect(() => {
    if (!open) return
    let live = true
    toHtml(spec).then((h) => live && setHtml(h)).catch(() => toast('The page could not be made, try again'))
    return () => { live = false; setHtml('') }
  }, [open, spec])
  async function copy() {
    try { await navigator.clipboard.writeText(embedCode(spec, html)); toast('Embed code copied') } catch { toast('Copy was blocked by the browser') }
  }
  return (
    <Dialog.Root open={open} onOpenChange={onOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className="scrim" />
        <Dialog.Popup className="popup dialog">
          <div className="web-top">
            <div><Dialog.Title>Put on a website</Dialog.Title><Dialog.Description className="hint">Readers can hover for values, and the chart rearranges itself on phones</Dialog.Description></div>
            <Segment label="Preview size" value={size} options={[{ value: 'desktop', label: 'Desktop' }, { value: 'phone', label: 'Phone' }]} onChange={setSize} />
          </div>
          <div className="web-stage"><iframe title="Preview" sandbox="allow-scripts" srcDoc={html} style={{ height: webHeight(spec), maxWidth: size === 'phone' ? 360 : spec.width }} /></div>
          <p className="hint">Included in Show data · {publicTable(spec)[0].join(' · ')}</p>
          <div className="dialog-foot">
            <span className="hint">{html && `${Math.round(new Blob([html]).size / 1024)} KB, nothing loaded from elsewhere`}</span>
            <div><button className="btn" disabled={!html} onClick={() => void saveHtml(spec)}>Download page</button><button className="btn primary" disabled={!html} onClick={copy}>Copy embed code</button></div>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
