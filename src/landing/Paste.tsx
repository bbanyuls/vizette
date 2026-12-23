import { useDeferredValue, useMemo, useState } from 'react'
import { decimalMark, readPaste, readTable, sampleSize } from '../chart/data'
import { draft } from '../chart/draft'
import { aboutOf, facing } from '../chart/long'
import { mapOfWords } from '../chart/maps'
import type { Spec } from '../chart/types'
import { openWith } from '../start'
import { useMaps } from '../ui/Chart'
import { Sheet } from './Sheet'

const TABLES = [
  ['Budget', 'Table 3.2: What households spend\n€ million\nItem\t2023\t2024\nHousing\t1.204,5\t1.318,2*\nFood\t892,0\t941,7\nTransport\t610,4\t588,9\nLeisure\t301,8\t344,1\nTotal\t3.008,7\t3.192,9\n* Provisional\nSource: Sample data, not real figures'],
  ['Survey', 'Table 7. Are the buses on time?\n\tVery often\tOften\tRarely\tNever\tBase (n)\nAll\t12%\t41%\t33%\t14%\t2,014\n18–34\t9%\t36%\t38%\t17%\t512\n35–54\t11%\t42%\t33%\t14%\t701\n55 and over\t16%\t45%\t28%\t11%\t801\nSource: Sample data, not real figures'],
  ['Flights', 'Where people fly\nFrom\tTo\tPassengers\nMadrid\tNew York\t1,204,000\nMadrid\tBogotá\t980,000\nBarcelona\tDubai\t410,000\nLisbon\tSão Paulo\t760,000\nLondon\tMadrid\t1,900,000\nSource: Sample data, not real figures'],
] as const

/** The chart of a pasted table, and what was understood of the lines around it. */
function read(text: string): { spec: Spec; notes: string[] } | null {
  const p = readPaste(text)
  if (p.table.length < 2 || (!readTable(p.table).series.length && !mapOfWords(p.table))) return null
  const seen = facing(p.full), spec: Spec = { ...draft(seen.table), title: p.title, description: aboutOf(seen, p), source: p.source }
  const cells = p.table.slice(1).flatMap((r) => r.slice(1)), swapped = decimalMark(cells) === ',' ? cells.find((c) => /^\d+\.\d{3},\d+$/.test(c.trim())) : undefined, base = sampleSize(seen.table)
  return { spec, notes: [
    p.title && `“${p.title}” is the title`,
    p.about && `“${p.about}” says what the numbers are, so it goes under the title`,
    swapped && `${swapped} is ${swapped.replace(',', ' ').replace('.', ',').replace(' ', '.')}`,
    seen.left && `${seen.left} adds up the other rows, so it is not drawn beside them`,
    base && `${base} is how many people were asked, so it is not an answer`,
    seen.turned && 'The table is turned, so that time runs from left to right',
    spec.type === 'route-map' && 'Each row goes from one city to another, so it is a map',
    p.left.length > 0 && `“${p.left[0]}”${p.left.length > 1 ? ` and ${p.left.length - 1} more` : ''} is a footnote`,
    p.source && 'The last line is the source',
  ].filter((n): n is string => !!n) }
}

export function Paste() {
  const [text, setText] = useState<string>(TABLES[0][1]), settled = useDeferredValue(text), maps = useMaps()
  const made = useMemo(() => { try { return read(settled) } catch { return null } }, [settled, maps])
  return (
    <div className="desk">
      <div className="table">
        <div className="tabs" role="group" aria-label="Example table">{TABLES.map(([name, t]) => <button key={name} aria-pressed={text === t} onClick={() => setText(t)}>{name}</button>)}<button aria-pressed={text === ''} onClick={(e) => { setText(''); (e.currentTarget.closest('.table')!.querySelector('textarea')!).focus() }}>Your own</button></div>
        <textarea aria-label="Your table" spellCheck={false} wrap="off" placeholder="Copy cells from a spreadsheet and paste them here" value={text} onChange={(e) => setText(e.target.value)}
          // Between cells there is a tab, so Tab still leaves the field.
        />
      </div>
      <div className="made">
        {made ? <Sheet spec={made.spec} height={(w) => Math.max(340, Math.min(440, w * 0.62))} /> : <p className="empty">{text.trim() ? 'No column of numbers yet. Keep names in the first row and labels in the first column.' : 'Your chart appears here.'}</p>}
        {made && <button className="press editor" onClick={() => openWith(made.spec)}>Open this chart in the editor</button>}
      </div>
      <ul aria-label="What was read" aria-live="polite">{made?.notes.map((n) => <li key={n}>{n}</li>)}</ul>
    </div>
  )
}
