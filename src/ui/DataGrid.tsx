import { ArrowsLeftRight, Calculator, Plus, X } from '@phosphor-icons/react'
import { useMemo, useRef, useState } from 'react'
import { isBlank, MAX_ROWS as LIMIT, parseText, readPaste, readTable, square, toNumber, transpose } from '../chart/data'
import { calcOf } from '../chart/calc'
import { colorOf, entities } from '../chart/render'
import { renamed } from '../chart/reuse'
import type { Spec } from '../chart/types'
import { Pick } from './controls'
import { edit, mark, rewind, useChart } from '../store'

const MAX_ROWS = 300
const setTable = (table: string[][], key?: string) => edit((s) => ({ ...s, table }), key)

/** Colours and emphasis are stored by name, so renaming a header carries them along. */
function setCell(s: Spec, r: number, c: number, value: string): Spec {
  const old = s.table[r][c].trim(), name = value.trim()
  const table = s.table.map((row, i) => (i === r ? row.map((v, j) => (j === c ? value : v)) : row))
  return { ...((r === 0 || c === 0) && old && name ? renamed(s, old, name) : s), table }
}

export function DataGrid() {
  const spec = useChart()
  const root = useRef<HTMLDivElement>(null)
  const { table } = spec
  /** Calculated columns, by their place. Their cells follow the others and cannot be typed in. */
  const calcs = new Map(spec.calcs.map((c) => [table[0].findIndex((h, i) => i > 0 && h.trim() === c.name), c]))
  const d = useMemo(() => readTable(table, spec.mark), [table, spec.mark])
  const byCol = new Map(d.series.map((x) => [x.col, x.name]))
  const byRow = entities(spec, d).byRow

  // The grid is one stop for Tab. Arrow keys move inside it.
  const [at, setAt] = useState({ r: 0, c: 0 })
  const cell = { r: Math.min(at.r, table.length - 1, MAX_ROWS), c: Math.min(at.c, table[0].length - 1) }
  // Once something was typed, Tab means "next cell" until the keyboard leaves the grid.
  const entering = useRef(false)
  const start = useRef<{ mark: ReturnType<typeof mark>; value: string }>(null)
  const focus = (r: number, c: number) => {
    const el = root.current?.querySelector<HTMLInputElement>(`[data-cell="${r}-${c}"]`)
    el?.focus(); el?.select()
    return !!el
  }
  const props = (r: number, c: number, value: string) => ({
    'data-cell': `${r}-${c}`, value, tabIndex: cell.r === r && cell.c === c ? 0 : -1,
    onFocus: () => { setAt({ r, c }); start.current = { mark: mark(), value } },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => key(e, r, c),
    // The first click picks the whole cell, so typing replaces it as in a spreadsheet. The next one places the caret.
    onMouseDown: (e: React.MouseEvent<HTMLInputElement>) => { if (document.activeElement !== e.currentTarget) { e.preventDefault(); e.currentTarget.focus(); e.currentTarget.select() } },
    onPaste: (e: React.ClipboardEvent) => paste(e, r, c),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => { entering.current = true; edit((s) => setCell(s, r, c, e.target.value), `cell${r}-${c}`) },
  })
  function key(e: React.KeyboardEvent<HTMLInputElement>, r: number, c: number) {
    const el = e.currentTarget, typed = start.current && el.value !== start.current.value
    if (e.key === 'Escape') { if (typed) rewind(start.current!.mark); return }
    // After typing, Tab goes to the next cell as in a spreadsheet. Otherwise it leaves the grid.
    if (e.key === 'Tab') { if (entering.current && (e.shiftKey ? focus(r, c - 1) || focus(r - 1, table[0].length - 1) : focus(r, c + 1) || focus(r + 1, 0))) e.preventDefault(); return }
    const all = el.selectionStart === 0 && el.selectionEnd === el.value.length
    if (e.key === 'ArrowLeft' && !e.shiftKey && (all || el.selectionEnd === 0)) { if (focus(r, c - 1)) e.preventDefault(); return }
    if (e.key === 'ArrowRight' && !e.shiftKey && (all || el.selectionStart === el.value.length)) { if (focus(r, c + 1)) e.preventDefault(); return }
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
    if (r === 0 && c === 0) { const { table, total } = readPaste(text); return edit((s) => ({ ...s, table, cut: Math.max(0, total - LIMIT) })) }
    const next = square([...table, ...Array.from({ length: Math.max(0, r + block.length - table.length) }, () => [])]
      .map((row, i) => { const src = block[i - r]; if (!src) return row; const out = [...row]; src.forEach((v, j) => { out[c + j] = v }); return Array.from(out, (v) => v ?? '') }))
    setTable(next.slice(0, LIMIT + 1))
  }

  return (
    <div className="grid" ref={root} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) entering.current = false }}>
      <table>
        <thead><tr>
          <th className="index" aria-hidden />
          {table[0].map((h, c) => (
            <th key={c} scope="col" data-num={byCol.has(c) || undefined}>
              <div>
                {calcs.has(c) && <Calculator aria-label="Calculated"><title>{calcOf(calcs.get(c)!.kind).label}</title></Calculator>}
                {byCol.has(c) && !byRow && <i style={{ background: colorOf(spec, d, byCol.get(c)!) }} />}
                <input {...props(0, c, h)} aria-label={`Header, column ${c + 1}`} title={h} placeholder={c ? `Column ${c + 1}` : 'Labels'} />
                {table[0].length > 2 && c > 0 && <button className="del" tabIndex={cell.r === 0 && cell.c === c ? 0 : -1} aria-label={`Delete column ${h || c + 1}`} onClick={() => edit((s) => ({ ...s, table: table.map((row) => row.filter((_, j) => j !== c)), calcs: s.calcs.filter((x) => x.name !== h.trim()) }))}><X /></button>}
              </div>
            </th>
          ))}
          <th className="add"><button className="icon" aria-label="Add a column" title="Add a column" onClick={() => { setTable(table.map((row) => [...row, ''])); requestAnimationFrame(() => focus(0, table[0].length)) }}><Plus /></button></th>
        </tr></thead>
        <tbody>
          {table.slice(1, MAX_ROWS + 1).map((row, i) => (
            <tr key={i}>
              <td className="index" aria-hidden>{i + 1}</td>
              {row.map((v, c) => (
                <td key={c} data-num={byCol.has(c) || undefined} data-calc={calcs.has(c) || undefined} data-bad={(byCol.has(c) && !isBlank(v) && d.series.find((x) => x.col === c)?.values[d.cats.length === table.length - 1 ? i : -1] === null) || undefined}>
                  <input {...props(i + 1, c, v)} readOnly={calcs.has(c)} {...(byCol.has(c) && !isBlank(v) && toNumber(v, '.') === null && { 'aria-invalid': true, title: 'Not a number, so the chart leaves it out' })} aria-label={`${row[0] || `Row ${i + 1}`}, ${table[0][c] || `column ${c + 1}`}`} />
                </td>
              ))}
              <td className="add">{table.length > 2 && <button className="del" tabIndex={cell.r === i + 1 ? 0 : -1} aria-label={`Delete row ${row[0] || i + 1}`} onClick={() => setTable(table.filter((_, j) => j !== i + 1))}><X /></button>}</td>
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

/** How numbers in the table are written, for the few that read two ways. */
export function MarkPicker() {
  const { mark } = useChart()
  return <Pick label="How numbers are written" value={mark} onChange={(v) => edit((s) => ({ ...s, mark: v }))}
    options={[{ value: 'auto', label: 'Numbers: detect' }, { value: '.', label: 'Numbers: 1,234.5' }, { value: ',', label: 'Numbers: 1.234,5' }]} />
}

export const SwapButton = () => {
  const { table } = useChart()
  return <button className="btn quiet" onClick={() => edit((s) => ({ ...s, table: transpose(table), calcs: [] }))}><ArrowsLeftRight />Swap rows and columns</button>
}
