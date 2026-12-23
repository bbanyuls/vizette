import { Dialog } from '@base-ui/react/dialog'
import { useEffect, useState } from 'react'
import { embedCode, saveHtml, toHtml } from '../export'
import { publicTable, webHeight, widest } from '../chart/page'
import { inDark, isDark } from '../chart/dark'
import { put, useChart } from '../store'
import { Field, Segment } from './controls'
import { toast } from './toast'

export function WebDialog({ open, onOpen }: { open: boolean; onOpen: (v: boolean) => void }) {
  const spec = useChart()
  const [html, setHtml] = useState(''), [seen, setSeen] = useState('')
  const [size, setSize] = useState('desktop'), [look, setLook] = useState('light')
  const dark = isDark(spec.style.background)
  useEffect(() => {
    if (!open) return
    let live = true
    toHtml(spec).then((h) => live && setHtml(h)).then(async () => { if (live) setSeen(look === 'dark' && spec.dark ? await toHtml({ ...inDark(spec), dark: false }) : await toHtml({ ...spec, dark: false })) }).catch(() => toast('The page could not be made, try again'))
    return () => { live = false; setHtml('') }
  }, [open, spec, look])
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
            {spec.dark && !dark && <Segment label="Preview mode" value={look} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} onChange={setLook} />}
          </div>
          <div className="web-stage"><iframe title="Preview" sandbox="allow-scripts" srcDoc={seen} style={{ height: webHeight(spec), maxWidth: size === 'phone' ? 360 : widest(spec) }} /></div>
          {!dark && <div className="setting web-dark"><span>Follow the reader’s dark mode</span><Field label="Follow the reader’s dark mode" control={{ kind: 'switch' }} value={spec.dark} onChange={(on) => { put(['dark'], on); setLook(on ? 'dark' : 'light') }} /></div>}
          <p className="hint">Readers can also see and search the table: {publicTable(spec)[0].map((h, i) => h || (i ? 'Value' : 'Name')).join(', ')}</p>
          <div className="dialog-foot">
            <span className="hint">{html && `${Math.round(new Blob([html]).size / 1024)} KB, nothing loaded from elsewhere`}</span>
            <div><button className="btn" disabled={!html} onClick={() => void saveHtml(spec)}>Download page</button><button className="btn primary" disabled={!html} onClick={copy}>Copy embed code</button></div>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
