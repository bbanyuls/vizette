import { ClipboardText } from '@phosphor-icons/react'
import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { credited, decimalMark, parseText, readPaste, readTable, sampleSize, unread, wordColumns } from '../chart/data'
import { draft } from '../chart/draft'
import { aboutOf, facing } from '../chart/long'
import { findings } from '../chart/findings'
import { mapOfWords } from '../chart/maps'
import { totalColumn } from '../chart/render'
import { isMap, type Spec } from '../chart/types'
import { openWith } from '../start'
import { useMaps } from '../ui/Chart'
import { Art } from '../picture/Art'
import { colorIn, linesOf } from '../picture/lines'
import { shades } from '../picture/shades'
import { useShown } from './dark'
import { Sheet } from './Sheet'

const TABLES = [
  ['Survey', 'Table 7. Are the buses on time?\n\tAlways\tOften\tRarely\tNever\tBase\nAll\t12%\t41%\t33%\t14%\t2,014\n18–34\t9%\t36%\t38%\t17%\t512\n35–54\t11%\t42%\t33%\t14%\t701\n55+\t16%\t45%\t28%\t11%\t801\nSource: Sample data, not real figures'],
  ['Budget', 'Table 3.2: What households spend\n€ million\nItem\t2023\t2024\nHousing\t1.204,5\t1.318,2*\nFood\t892,0\t941,7\nTransport\t610,4\t588,9\nLeisure\t301,8\t344,1\nTotal\t3.008,7\t3.192,9\n* Provisional\nSource: Sample data, not real figures'],
  ['Flights', 'Where people fly from Madrid\nFrom\tTo\tPassengers\nMadrid\tNew York\t1,204,000\nMadrid\tBogotá\t980,000\nMadrid\tSão Paulo\t760,000\nMadrid\tDubai\t410,000\nMadrid\tTokyo\t240,000\nSource: Sample data, not real figures'],
] as const

/** How many rows are shown, and read aloud, as they were understood. */
const SEEN = 40
type Tag = { row: number; columns?: number[]; /** Only this one is meant, not its whole row. */ cell?: string; kind: 'said' | 'read' | 'out'; label: string }

const list = new Intl.ListFormat('en-GB')

/** The chart of a pasted table, and what was understood of its lines. */
function read(text: string, rows: string[][]): { spec: Spec; tags: Tag[] } | null {
  const p = readPaste(text)
  if (p.table.length < 2 || (!readTable(p.table).series.length && !mapOfWords(p.table))) return null
  const seen = facing(p.full), cells = p.table.slice(1).flatMap((r) => r.slice(1)), swapped = decimalMark(cells) === ',' ? cells.find((c) => /\d,\d/.test(c)) : undefined
  const base = sampleSize(seen.table), data = readTable(seen.table), sum = totalColumn(data), plain = draft(seen.table), drawn = sum ? { ...plain, series: { ...plain.series, [sum]: { hidden: true } } } : plain
  // A table without a name gets what stands out in it.
  const said = p.title || findings(drawn)[0]?.text, [by, ...heads] = seen.table[0], names = data.series.map((s) => s.name).filter((x) => x !== sum && x !== base)
  const what = names.length && !isMap(drawn.type) && drawn.type !== 'table' ? names : heads.filter((x) => x !== sum && x !== base)
  const topic = what.length > 3 ? `${what[0]} to ${what[what.length - 1]}` : list.format(what)
  const fallback = drawn.type === 'histogram' ? `How ${!what[0] || /^values?$/i.test(what[0]) ? 'the values' : what[0].toLowerCase()} spread out` : topic && by ? `${topic} by ${by.toLowerCase()}` : topic || by
  const spec: Spec = { ...drawn, title: said || fallback, description: said ? aboutOf(seen, p) : '', source: credited(p.source, p.foot) }
  const head = rows.findIndex((r) => p.table[0].filter(Boolean).every((c) => r.includes(c)))
  // A table with its years across is turned to be drawn, and then a sum is one of its lines.
  const at = (what?: string | null | false) => (what ? rows.findIndex((r) => r.join(' ').toLowerCase().includes(what.toLowerCase())) : -1), column = (name: string | null): Partial<Tag> => { const j = name ? (rows[head]?.indexOf(name) ?? -1) : -1; return j < 0 ? { row: name ? rows.findIndex((r) => r[0].trim() === name) : -1 } : { row: head, columns: [j] } }
  const none = rows[head]?.findIndex((_, j) => j > 0 && rows.slice(head + 1).filter((r) => r[j]?.trim()).every((r) => /^(n\.?\/?a\.?|[-–—.:]+)$/i.test(r[j].trim())) && rows.slice(head + 1).some((r) => r[j]?.trim())) ?? -1
  // Words that no row, color or place is named by are not in the chart.
  const words = isMap(spec.type) || spec.type === 'table' ? [] : wordColumns(spec).filter((x) => x.name !== spec.marks.tint && x.name !== spec.marks.group)
  const found: Tag[] = [
    ...unread(drawn).map((cell): Tag => ({ row: rows.findIndex((r) => r.includes(cell)), cell, kind: 'out', label: 'Not a number, left out' })),
    { row: at(p.title), kind: 'said', label: 'Title' }, { row: at(p.about), kind: 'said', label: 'Subtitle' }, { row: spec.type === 'route-map' ? head : -1, kind: 'read', label: 'Drawn as a map' },
    { row: -1, ...column(base), kind: 'out', label: 'People asked, left out' }, { row: -1, ...column(sum), kind: 'out', label: 'A sum, left out' }, { row: none > 0 ? head : -1, columns: [none], kind: 'out', label: 'No numbers, left out' }, ...words.map((x): Tag => ({ row: -1, ...column(x.name), kind: 'out', label: 'Words, left out' })), { row: at(swapped), kind: 'read', label: 'Decimal commas' },
    { row: seen.left ? rows.findIndex((r) => r[0].trim() === seen.left) : -1, kind: 'out', label: 'A sum, left out' }, ...p.left.map((x): Tag => ({ row: at(x), kind: 'out', label: 'Footnote' })), ...p.foot.map((x): Tag => ({ row: at(x), kind: 'said', label: 'Footnote' })), { row: at(p.source), kind: 'said', label: 'Source' },
  ]
  const above = found.filter((t) => t.columns && t.row >= 0), columns = [...new Set(above.flatMap((t) => t.columns!))]
  if (columns.length > 1) above[0] = { ...above[0], columns, label: `${columns.length} columns, left out` }
  const all = [...found.filter((t) => !t.columns), ...above.slice(0, 1)]
  return { spec, tags: all.filter((t, i) => t.row >= 0 && all.findIndex((x) => x.row === t.row) === i) }
}

// A visitor's table is still there when they come back from the editor.
const KEY = 'datahandle.pasted', kept = () => { try { return sessionStorage.getItem(KEY) ?? '' } catch { return '' } }

const Made = ({ spec }: { spec: Spec }) => <Sheet spec={useShown(spec)} height={(w) => Math.max(340, Math.min(440, w * 0.68))} />

export function Paste() {
  const [own, setOwn] = useState(kept), [shown, setShown] = useState(own ? TABLES.length : 0), text = TABLES[shown]?.[1] ?? own, settled = useDeferredValue(text), maps = useMaps(), [typing, setTyping] = useState(false), field = useRef<HTMLTextAreaElement>(null)
  const { rows, made } = useMemo(() => { const rows = parseText(settled); try { return { rows, made: read(settled, rows) } } catch { return { rows, made: null } } }, [settled, maps])
  /** Changing an example makes it the visitor's own table, which is kept. */
  const setText = (t: string) => { try { sessionStorage.setItem(KEY, t) } catch { /* it lasts as long as the page */ } setOwn(t); setShown(TABLES.length) }
  const take = (i: number) => { const empty = i === TABLES.length && !own; setShown(i); setTyping(empty); if (empty) field.current!.focus() }
  // The stops of the field stand as far apart as its longest cell needs.
  const stop = Math.max(6, ...rows.slice(0, 200).filter((r) => r.slice(1).some((c) => c.trim())).flatMap((r) => r.map((c) => Math.min(24, c.length)))) + 2
  const wide = Math.max(1, ...rows.map((r) => r.length)), cells = rows.filter((r) => r.slice(1).some((c) => c.trim())), counted = Array.from({ length: wide }, (_, j) => j > 0 && cells.filter((r) => /\d/.test(r[j] ?? '') && !/\p{L}{4}/u.test(r[j])).length * 2 > cells.length), out = made?.tags.find((t) => t.columns)
  // The picture keeps the last chart while there is none.
  const last = useRef(made?.spec); if (made) last.current = made.spec
  const chart = last.current, colors = useMemo(() => shades(chart ? colorIn(chart) : '#0b84a5'), [chart])
  const lines = useMemo(() => {
    if (!chart) return
    const picture = linesOf(chart)
    // Keep the bright edge behind the sheet, clear of the button below it.
    picture[0] = picture[0].map((y) => 0.3 + y * 0.7)
    return picture
  }, [chart])
  return (
    <>
      <div className="bar">
        <div className="picks" role="group" aria-label="Example table">{TABLES.map(([name], i) => <button key={name} aria-pressed={i === shown} onClick={() => take(i)}>{name}</button>)}<button className="press small" aria-pressed={shown === TABLES.length} onClick={() => take(TABLES.length)}><ClipboardText />Paste your own</button></div>
      </div>
      <div className="table" data-typing={typing || !text || undefined} style={{ '--rows': Math.max(1, Math.min(SEEN, rows.length)), '--stop': stop } as React.CSSProperties}>
        <textarea ref={field} aria-label="Your table" aria-describedby="paste-storage" spellCheck={false} wrap="off" placeholder="Paste cells from a spreadsheet" value={text} onChange={(e) => setText(e.target.value)} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} onKeyDown={() => setTyping(true)} onPaste={() => requestAnimationFrame(() => setTyping(false))} />
        {/* What was read lies over the field until it is clicked. */}
        {!typing && text && <div className="seen" tabIndex={0} role="region" aria-label="What was read, scrolls" onClick={() => field.current!.focus()}><table aria-label="What was read"><tbody>
          {rows.slice(0, SEEN).map((r, i) => { const tag = made?.tags.find((t) => t.row === i), lone = r.slice(1).every((c) => !c.trim()); return (
            <tr key={i} data-kind={tag && !tag.columns && !tag.cell ? tag.kind : undefined}>
              {lone ? <td colSpan={wide}>{r[0]}</td> : r.map((c, j) => <td key={j} className={counted[j] ? 'number' : undefined} data-kind={tag?.cell === c ? tag.kind : out?.columns!.includes(j) && !made!.tags.some((t) => t.row === i && !t.columns && !t.cell) ? out.kind : undefined}>{c}</td>)}
              <td className="tag" data-kind={tag?.kind} data-above={tag?.columns && ''}>{tag?.label.split(/(?=left out)/).map((x, k, all) => <span key={k} className={k < all.length - 1 ? 'long' : undefined}>{x}</span>)}</td>
            </tr>) })}
          {rows.length > SEEN && <tr className="rest"><td colSpan={wide + 1}>{`And ${rows.length - SEEN} more rows`}</td></tr>}
        </tbody></table></div>}
      </div>
      <div className="made tile">
        {lines && <Art lines={lines} colors={colors} seed={6.6} />}
        {made ? <Made spec={made.spec} /> : <p className="empty">{text.trim() ? 'No column of numbers yet. Keep names in the first row and labels in the first column.' : 'Your chart appears here.'}</p>}
        {made && <button className="press small editor" onClick={() => openWith(made.spec)}>Open this chart in the editor</button>}
      </div>
    </>
  )
}
