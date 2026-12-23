import { Dialog } from '@base-ui/react/dialog'
import { BookmarkSimple, Copy, Trash, X } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { nameOf } from '../chart/data'
import type { Spec } from '../chart/types'
import { ago } from '../shelves'
import { add, edit, useChart, useStore } from '../store'
import { changes, deleted, type Version } from '../versions'
import { Mini } from './Chart'
import { toast } from './toast'
import { dropVersion, keepVersion, loadVersions, nameVersion, returnVersion, useVersions } from './kept'

const time = (at: number) => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const fresh = (s: Spec) => ({ ...structuredClone(s), id: crypto.randomUUID() })

/** Every version of the chart, or the charts that were deleted, with the picked one large beside them. */
export function Versions({ of, onClose }: { of: 'chart' | 'deleted'; onClose: () => void }) {
  const spec = useChart(), { list, ready, full } = useVersions(), charts = useStore((s) => s.charts)
  const [picked, setPicked] = useState<string | null>(null), [name, setName] = useState('')
  useEffect(() => { void loadVersions() }, [])
  const gone = of === 'deleted', some = gone ? deleted(list, charts) : list.filter((v) => v.chart === spec.id)
  const one = some.find((v) => v.id === picked) ?? (gone ? some[0] : undefined), shown = one?.spec ?? (gone ? undefined : spec)
  const keep = async () => { await keepVersion(spec, { name: name.trim(), kept: true }); setName(''); if (!useVersions.getState().full) toast('Version kept') }
  const restore = async (v: Version) => {
    if (gone) add({ ...structuredClone(v.spec), id: v.chart })
    else {
      await keepVersion(spec)
      edit((s) => ({ ...structuredClone(v.spec), id: s.id, shelf: s.shelf }))
    }
    onClose()
    toast(gone ? 'Chart is back' : 'Version restored, ⌘Z to undo')
  }
  const drop = async (v: Version) => { await dropVersion(v.id); setPicked(null); useStore.setState({ aside: () => void returnVersion(v) }); toast('Version deleted, ⌘Z to undo') }
  const row = (v: Version | null, i: number) => {
    const s = v?.spec ?? spec, before = gone ? undefined : v ? some[i + 1]?.spec : some[0]?.spec
    return (
      <li key={v?.id ?? 'now'}>
        <button aria-pressed={v ? one?.id === v.id : !one} onClick={() => setPicked(v?.id ?? null)}>
          <Mini spec={s} />
          <span><b>{v ? v.name || (gone ? nameOf(s) : time(v.at)) : 'Now'}{v?.kept && <BookmarkSimple aria-label="Kept" />}</b><small>{v ? gone ? `Deleted ${ago(v.at)}` : [v.name && time(v.at), before ? changes(before, s) : 'The oldest'].filter(Boolean).join('. ') : before ? changes(before, s) || 'Same as the last version' : 'No versions yet'}</small></span>
        </button>
      </li>
    )
  }
  return (
    <Dialog.Root open onOpenChange={(v) => v || onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="scrim" />
        <Dialog.Popup className="popup dialog versions">
          <header>
            <div><Dialog.Title>{gone ? 'Deleted charts' : 'Versions'}</Dialog.Title>
              <Dialog.Description>{gone ? 'Deleted charts can be brought back for 30 days' : 'The chart is kept as it was before each stretch of work, in this browser'}</Dialog.Description></div>
            <Dialog.Close className="icon" aria-label="Close"><X /></Dialog.Close>
          </header>
          <div className="then">{shown ? <Mini spec={shown} /> : ready && <p role="status">Nothing was deleted</p>}</div>
          <div className="moments">
            {!gone && <form onSubmit={(e) => { e.preventDefault(); void keep() }}><input className="field" aria-label="Name for this version" placeholder="Name this version" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /><button className="btn">Keep</button></form>}
            {full && <p className="bad" role="alert">The browser has no room for more versions</p>}
            <ul aria-label={gone ? 'Deleted charts' : 'Versions'}>
              {!gone && row(null, -1)}
              {some.map(row)}
            </ul>
          </div>
          <div className="dialog-foot">
            <div>{one && !gone && <>
              <input key={one.id} className="field" aria-label="Name of the version" placeholder="Give it a name" defaultValue={one.name} maxLength={80} onBlur={(e) => { if (e.target.value.trim() !== one.name) void nameVersion(one, e.target.value) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
              <button className="icon" aria-label="Delete version" title="Delete version" onClick={() => void drop(one)}><Trash /></button>
            </>}</div>
            <div>{one && <>
              {!gone && <button className="btn" onClick={() => { add(fresh({ ...one.spec, shelf: spec.shelf })); onClose(); toast('Opened as a chart of its own') }}><Copy />Open as a copy</button>}
              <button className="btn primary" onClick={() => void restore(one)}>{gone ? 'Bring it back' : 'Restore'}</button>
            </>}</div>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
