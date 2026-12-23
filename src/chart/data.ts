import Papa from 'papaparse'
import type { ChartType } from './types'

export interface Data {
  cats: string[]
  /** `col` is the column in the source table, so the UI can map back. */
  series: { name: string; col: number; values: (number | null)[] }[]
}

const strip = (s: string) => {
  const c = s.replace(/[\s\u00a0\u202f%€$£¥'’]/g, '').replace('−', '-')
  // Accounting tables write negatives in brackets.
  return /^\([\d.,]+\)$/.test(c) ? '-' + c.slice(1, -1) : c
}
const numeric = (s: string) => /^[-+]?[\d.,]*\d[\d.,]*$/.test(s)

/** Work out whether "1.234,5" or "1,234.5" is in use from all cells together. */
export function decimalMark(cells: string[]): '.' | ',' {
  for (const raw of cells) {
    const c = strip(raw)
    if (!numeric(c)) continue
    const dot = c.lastIndexOf('.'), comma = c.lastIndexOf(',')
    if (dot >= 0 && comma >= 0) return dot > comma ? '.' : ','
    const mark = dot >= 0 ? '.' : comma >= 0 ? ',' : null
    if (!mark) continue
    const parts = c.split(mark)
    if (parts.length > 2) return mark === '.' ? ',' : '.'
    if (parts[1].length !== 3) return mark
  }
  return '.'
}

export function toNumber(raw: string, mark: '.' | ','): number | null {
  const c = strip(raw)
  if (!numeric(c)) return null
  const n = Number(mark === '.' ? c.replaceAll(',', '') : c.replaceAll('.', '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

export function readTable(table: string[][]): Data {
  const [head = [], ...rows] = table
  const body = rows.filter((r) => r.some((c) => c.trim()))
  const mark = decimalMark(body.flatMap((r) => r.slice(1)))
  const seen = new Set<string>()
  const series: Data['series'] = []
  for (let col = 1; col < head.length; col++) {
    const cells = body.map((r) => r[col] ?? '')
    const values = cells.map((c) => toNumber(c, mark))
    const filled = cells.filter((c) => c.trim()).length
    if (!filled || values.filter((v) => v !== null).length < filled / 2) continue
    let name = head[col].trim() || `Column ${col + 1}`
    while (seen.has(name)) name += ' (2)'
    seen.add(name)
    series.push({ name, col, values })
  }
  return { cats: body.map((r) => (r[0] ?? '').trim()), series }
}

export function parseText(text: string): string[][] {
  const { data } = Papa.parse<string[]>(text.replace(/^\ufeff/, '').trim(), {
    delimiter: text.includes('\t') ? '\t' : '', skipEmptyLines: 'greedy',
  })
  return square(data)
}

/** Rows kept from pasted or imported data. */
export const MAX_ROWS = 2000

/** Pasted or imported text as a table with a header row, no longer than a chart can use. */
export function readPaste(text: string): { table: string[][]; total: number; named: boolean } {
  const all = parseText(text)
  const mark = decimalMark(all.flatMap((r) => r.slice(1)))
  const head = (all[0] ?? []).slice(1)
  const year = (c: string) => /^(1\d|20|21)\d\d$/.test(c.trim())
  // Numbers over numbers are data, not names. Years are the exception: they often head columns.
  const bare = head.length > 0 && head.every((c) => toNumber(c, mark) !== null) && !head.every(year)
  const table = bare ? [['', ...head.map((_, i) => (head.length === 1 ? 'Value' : `Series ${i + 1}`))], ...all] : all
  return { table: table.slice(0, MAX_ROWS + 1), total: Math.max(0, table.length - 1), named: bare }
}

/** The symbol every number in the table carries, such as € or %. */
export function readUnit(table: string[][]): { prefix: string; suffix: string } {
  const none = { prefix: '', suffix: '' }
  const cols = readTable(table).series.map((x) => x.col)
  const cells = table.slice(1).flatMap((r) => cols.map((c) => r[c].trim())).filter((c) => /\d/.test(c))
  const units = new Set(cells.map((c) => {
    const [, before, after] = /^[-−+(]?\s*([€$£¥]?)[^€$£¥%]*?(\s?[€$£¥%])?\)?$/.exec(c) ?? []
    return JSON.stringify({ prefix: before ?? '', suffix: (after ?? '').replace(/\s/, '\u00a0') })
  }))
  return units.size === 1 ? JSON.parse([...units][0]) : none
}

export function square(rows: string[][]): string[][] {
  const w = Math.max(0, ...rows.map((r) => r.length))
  return rows.map((r) => Array.from({ length: w }, (_, i) => r[i] ?? ''))
}

export const transpose = (t: string[][]) => (t[0] ?? []).map((_, c) => t.map((r) => r[c] ?? ''))

const MONTHS = [
  ['january', 'enero'], ['february', 'febrero'], ['march', 'marzo'], ['april', 'abril'], ['may', 'mayo'], ['june', 'junio'],
  ['july', 'julio'], ['august', 'agosto'], ['september', 'septiembre'], ['october', 'octubre'], ['november', 'noviembre'], ['december', 'diciembre'],
]
const month = (w: string) => (w.length < 3 ? -1 : MONTHS.findIndex((names) => names.some((n) => n.startsWith(w))))
/** Stands in for a year that is not written. */
const NO_YEAR = 2001

/** A label as a moment, or null when it is not a date. `dayFirst` settles 3/4/2025. */
function moment(label: string, dayFirst: boolean): number | null {
  const c = label.trim().toLowerCase()
  const year = (y?: string) => (!y ? NO_YEAR : y.length === 2 ? 2000 + +y - (+y > 60 ? 100 : 0) : +y)
  const at = (y: number, m: number, d = 1) => {
    const t = new Date(Date.UTC(y, m, d))
    return m >= 0 && t.getUTCMonth() === m && t.getUTCDate() === d ? t.getTime() : null
  }
  let m: RegExpExecArray | null
  if ((m = /^[12]\d{3}$/.exec(c))) return at(+m[0], 0)
  if ((m = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/.exec(c))) return at(+m[1], +m[2] - 1, m[3] ? +m[3] : 1)
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(c))) return dayFirst ? at(year(m[3]), +m[2] - 1, +m[1]) : at(year(m[3]), +m[1] - 1, +m[2])
  if ((m = /^q([1-4])(?:[\s/-]*'?(\d{4}|\d{2}))?$/.exec(c))) return at(year(m[2]), (+m[1] - 1) * 3)
  if ((m = /^(\d{4})[\s/-]*q([1-4])$/.exec(c))) return at(+m[1], (+m[2] - 1) * 3)
  if ((m = /^([a-z]+)\.?(?:[\s/-]*'?(\d{4}|\d{2}))?$/.exec(c))) return at(year(m[2]), month(m[1]))
  if ((m = /^([a-z]+)\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/.exec(c))) return at(year(m[3]), month(m[1]), +m[2])
  if ((m = /^(\d{1,2})[\s-]+([a-z]+)\.?(?:[\s-]+(\d{4}|\d{2}))?$/.exec(c))) return at(year(m[3]), month(m[2]), +m[1])
  return null
}

function moments(cats: string[]): number[] | null {
  const dayFirst = !cats.some((c) => +(/^\d{1,2}[-/.](\d{1,2})[-/.]/.exec(c.trim())?.[1] ?? 0) > 12)
  const out = cats.map((c) => moment(c, dayFirst))
  return out.length > 1 && out.every((t) => t !== null) ? out as number[] : null
}
export const isTime = (cats: string[]) => moments(cats) !== null

/** When each label happened, for placing points by date. Null when the dates cannot be put in order. */
export function timesOf(cats: string[]): number[] | null {
  const ts = moments(cats)
  if (!ts) return null
  // Months without a year run on into the next one.
  if (ts.every((t) => new Date(t).getUTCFullYear() === NO_YEAR)) {
    let turns = 0
    for (let i = 1; i < ts.length; i++) {
      ts[i] = Date.UTC(NO_YEAR + turns, new Date(ts[i]).getUTCMonth(), new Date(ts[i]).getUTCDate())
      if (ts[i] <= ts[i - 1]) { turns++; ts[i] = Date.UTC(NO_YEAR + turns, new Date(ts[i]).getUTCMonth(), new Date(ts[i]).getUTCDate()) }
    }
    if (turns > Math.max(1, ts.length / 4)) return null
  }
  return new Set(ts).size === ts.length ? ts : null
}

/** Chart types that suit this data, best first. */
export function suggestTypes(table: string[][]): ChartType[] {
  const { cats, series } = readTable(table)
  const n = series.length, rows = cats.length
  const positive = series.every((x) => x.values.every((v) => v === null || v >= 0))
  if (isTime(cats)) {
    if (rows === 2) return n > 1 ? ['slope', 'dots', 'column', 'bar'] : ['column', 'bar']
    return n === 1 ? ['line', 'column', 'area', 'bar'] : positive ? ['line', 'area-stacked', 'column-stacked', 'column'] : ['line', 'column', 'bar']
  }
  if (n === 1) return positive && rows <= 6 ? ['bar', 'column', 'donut'] : ['bar', 'column']
  if (n === 2) return rows >= 8 ? ['scatter', 'dots', 'bar', 'column'] : ['dots', 'bar', 'column', 'scatter']
  return positive ? ['bar-stacked', 'bar-share', 'column', 'dots'] : ['bar', 'column', 'dots']
}
