import { ArrowLeftRight, Plus, X } from 'lucide-react'
import { useMemo, useRef } from 'react'
import { parseText, readTable, square, transpose } from '../chart/data'
import { colorOf, entities } from '../chart/render'
import type { Spec } from '../chart/types'
import { edit, useChart } from '../store'

const MAX_ROWS = 300
const setTable = (table: string[][], key?: string) => edit((s) => ({ ...s, table }), key)

/** Colours and emphasis are stored by name, so renaming a header carries them along. */
function setCell(s: Spec, r: number, c: number, value: string): Spec {
  const old = s.table[r][c].trim(), name = value.trim()
  const table = s.table.map((row, i) => (i === r ? row.map((v, j) => (j === c ? value : v)) : row))
  if ((r !== 0 && c !== 0) || !old || !name || (!s.series[old] && !s.highlight.includes(old))) return { ...s, table }
  const { [old]: own, ...rest } = s.series
  return { ...s, table, series: own ? { ...rest, [name]: own } : rest, highlight: s.highlight.map((h) => (h === old ? name : h)) }
}

export function DataGrid() {
  const spec = useChart()
  const root = useRef<HTMLDivElement>(null)
  const { table } = spec
  const d = useMemo(() => readTable(table), [table])
  const byCol = new Map(d.series.map((x) => [x.col, x.name]))
  const byRow = entities(spec, d).byRow

  const focus = (r: number, c: number) => root.current?.querySelector<HTMLInputElement>(`[data-cell="${r}-${c}"]`)?.focus()
  function key(e: React.KeyboardEvent<HTMLInputElement>, r: number, c: number) {
    const move = { ArrowUp: -1, ArrowDown: 1, Enter: e.shiftKey ? -1 : 1 }[e.key]
    if (!move) return
    e.preventDefault()
    if (e.key === 'Enter' && r + move === table.length) { setTable([...table, table[0].map(() => '')]); requestAnimationFrame(() => focus(r + 1, c)); return }
    focus(r + move, c)
  }
  function paste(e: React.ClipboardEvent, r: number, c: number) {
    const text = e.clipboardData.getData('text/plain')
    if (!/[\t\n]/.test(text.trim())) return
    e.preventDefault()
    const block = parseText(text)
    if (r === 0 && c === 0) return setTable(block)
    const next = square([...table, ...Array.from({ length: Math.max(0, r + block.length - table.length) }, () => [])]
      .map((row, i) => { const src = block[i - r]; if (!src) return row; const out = [...row]; src.forEach((v, j) => { out[c + j] = v }); return Array.from(out, (v) => v ?? '') }))
    setTable(next)
  }

  return (
    <div className="grid" ref={root}>
      <table>
        <thead><tr>
          <th className="index" aria-hidden />
          {table[0].map((h, c) => (
            <th key={c} scope="col" data-num={byCol.has(c) || undefined}>
              <div>
                {byCol.has(c) && !byRow && <i style={{ background: colorOf(spec, d, byCol.get(c)!) }} />}
                <input data-cell={`0-${c}`} aria-label={`Header, column ${c + 1}`} value={h} placeholder={c ? `Column ${c + 1}` : 'Labels'} onKeyDown={(e) => key(e, 0, c)} onPaste={(e) => paste(e, 0, c)} onChange={(e) => edit((s) => setCell(s, 0, c, e.target.value), `cell0-${c}`)} />
                {table[0].length > 2 && c > 0 && <button className="del" aria-label={`Delete column ${h || c + 1}`} onClick={() => setTable(table.map((row) => row.filter((_, j) => j !== c)))}><X /></button>}
              </div>
            </th>
          ))}
          <th className="add"><button className="icon" aria-label="Add a column" title="Add a column" onClick={() => setTable(table.map((row) => [...row, '']))}><Plus /></button></th>
        </tr></thead>
        <tbody>
          {table.slice(1, MAX_ROWS + 1).map((row, i) => (
            <tr key={i}>
              <td className="index" aria-hidden>{i + 1}</td>
              {row.map((v, c) => (
                <td key={c} data-num={byCol.has(c) || undefined} data-bad={(byCol.has(c) && v.trim() !== '' && d.series.find((x) => x.col === c)?.values[d.cats.length === table.length - 1 ? i : -1] === null) || undefined}>
                  <input data-cell={`${i + 1}-${c}`} aria-label={`${row[0] || `Row ${i + 1}`}, ${table[0][c] || `column ${c + 1}`}`} value={v} onKeyDown={(e) => key(e, i + 1, c)} onPaste={(e) => paste(e, i + 1, c)} onChange={(e) => edit((s) => setCell(s, i + 1, c, e.target.value), `cell${i + 1}-${c}`)} />
                </td>
              ))}
              <td className="add">{table.length > 2 && <button className="del" aria-label={`Delete row ${row[0] || i + 1}`} onClick={() => setTable(table.filter((_, j) => j !== i + 1))}><X /></button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {table.length - 1 > MAX_ROWS
        ? <p className="hint">All {table.length - 1} rows are in the chart. The first {MAX_ROWS} can be edited here.</p>
        : <button className="add-row" onClick={() => { setTable([...table, table[0].map(() => '')]); requestAnimationFrame(() => focus(table.length, 0)) }}><Plus />Add a row</button>}
    </div>
  )
}

export const SwapButton = () => {
  const { table } = useChart()
  return <button className="btn quiet" onClick={() => setTable(transpose(table))}><ArrowLeftRight />Swap rows and columns</button>
}
