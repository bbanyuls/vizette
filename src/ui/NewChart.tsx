import { Dialog } from '@base-ui/react/dialog'
import { ClipboardPaste } from 'lucide-react'
import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { parseText, readTable, suggestTypes } from '../chart/data'
import { render } from '../chart/render'
import { TYPES, type ChartType } from '../chart/types'
import { isTable, readFile } from '../import'
import { add, draft } from '../store'

const LIMIT = 2000
const EXAMPLE = 'Month\tMadrid\tBarcelona\tValencia\nJan\t10\t14\t16\nFeb\t12\t15\t17\nMar\t16\t17\t19\nApr\t18\t19\t21\nMay\t23\t22\t24\nJun\t29\t26\t28\nJul\t33\t29\t30\nAug\t32\t29\t31\nSep\t27\t26\t28\nOct\t20\t22\t24\nNov\t14\t17\t20\nDec\t10\t14\t17'

export function NewChart({ text, onText }: { text: string | null; onText: (v: string | null) => void }) {
  const file = useRef<HTMLInputElement>(null)
  const [choice, setChoice] = useState<ChartType | null>(null)
  const settled = useDeferredValue(text ?? '')
  const { table, total, ready } = useMemo(() => {
    const all = parseText(settled)
    return { table: all.slice(0, LIMIT + 1), total: all.length - 1, ready: isTable(all) && readTable(all.slice(0, LIMIT + 1)).series.length > 0 }
  }, [settled])
  const options = useMemo(() => (ready ? suggestTypes(table).map((type) => {
    const spec = draft(table, type)
    return { type, name: TYPES.find((t) => t.id === type)!.name, html: { __html: render({ ...spec, style: { ...spec.style, padding: 16 } }, { width: 400, height: 260 }) } }
  }) : []), [table, ready])
  const type = options.some((o) => o.type === choice) ? choice! : options[0]?.type
  const close = () => { setChoice(null); onText(null) }
  const make = (t: ChartType) => { add(draft(table, t)); close() }

  return (
    <Dialog.Root open={text !== null} onOpenChange={(v) => v || close()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="scrim" />
        <Dialog.Popup className="popup dialog">
          <Dialog.Title>New chart</Dialog.Title>
          <Dialog.Description>Names go in the first row, labels in the first column</Dialog.Description>
          <div className="make">
            <div>
              <textarea className="field data" aria-label="Your data" value={text ?? ''} spellCheck={false} placeholder="Paste cells from Excel or Google Sheets" onChange={(e) => onText(e.target.value)} />
              <p className="hint" role="status">{!settled.trim() ? 'Or drop a CSV or Excel file here' : !ready ? 'Needs a header row and a column of numbers'
                : total > LIMIT ? `Using the first ${LIMIT.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} rows` : `${total} ${total === 1 ? 'row' : 'rows'}, ${table[0].length - 1} ${table[0].length === 2 ? 'column' : 'columns'}`}</p>
            </div>
            <div className="options" role="group" aria-label="Charts that suit your data">
              {options.map((o) => (
                <button key={o.type} aria-pressed={o.type === type} onClick={() => setChoice(o.type)} onDoubleClick={() => make(o.type)}><span aria-hidden dangerouslySetInnerHTML={o.html} />{o.name}</button>
              ))}
              {!options.length && <div className="waiting"><ClipboardPaste /><p>Charts that suit your data appear here</p><button className="btn" onClick={() => onText(EXAMPLE)}>Try an example</button></div>}
            </div>
          </div>
          <input ref={file} type="file" accept=".csv,.tsv,.txt,.xlsx" hidden aria-label="Data file" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; const t = await readFile(f); if (t) onText(t) }} />
          <div className="dialog-foot">
            <button className="btn" onClick={() => file.current?.click()}>Choose a file</button>
            <button className="btn primary" disabled={!type} onClick={() => type && make(type)}>Create chart</button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
