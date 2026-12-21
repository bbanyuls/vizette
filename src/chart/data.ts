import Papa from 'papaparse'
import type { ChartType } from './types'

export interface Data {
  cats: string[]
  /** `col` is the column in the source table, so the UI can map back. */
  series: { name: string; col: number; values: (number | null)[] }[]
}

const strip = (s: string) => s.replace(/[\s\u00a0\u202f%€$£¥']/g, '').replace('−', '-')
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

export function square(rows: string[][]): string[][] {
  const w = Math.max(0, ...rows.map((r) => r.length))
  return rows.map((r) => Array.from({ length: w }, (_, i) => r[i] ?? ''))
}

export const transpose = (t: string[][]) => (t[0] ?? []).map((_, c) => t.map((r) => r[c] ?? ''))

const TIME = /^(\d{4}([-/.]\d{1,2}){0,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|q[1-4]\b.*|\d{4}\s?q[1-4]|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|ene|abr|ago|dic)[a-z]*\.?(\s?\d{2,4})?)$/i
export const isTime = (cats: string[]) => cats.length > 1 && cats.every((c) => TIME.test(c))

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
