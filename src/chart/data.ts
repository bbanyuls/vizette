import Papa from 'papaparse'
import type { ChartType } from './types'

export interface Data {
  cats: string[]
  /** `col` is the column in the source table, so the UI can map back. */
  series: { name: string; col: number; values: (number | null)[] }[]
}

export type Mark = '.' | ','

const FACTORS: Record<string, number> = { k: 1e3, K: 1e3, M: 1e6, mn: 1e6, mln: 1e6, bn: 1e9, B: 1e9, tn: 1e12 }
interface Parts { digits: string; power: number; unit: string; money: string }

/** A cell taken apart: digits, a power of ten, and the unit around it. Null when it is not a number. */
function parts(raw: string): Parts | null {
  const money = /[€$£¥]/.exec(raw)?.[0] ?? ''
  let c = raw.replace(/[\s\u00a0\u202f€$£¥'’]/g, '').replace('−', '-')
  // Accounting tables write negatives in brackets.
  if (/^\([\d.,]+%?\)$/.test(c)) c = '-' + c.slice(1, -1)
  const m = /^([-+]?[\d.,]*\d[\d.,]*?)(?:e([-+]?\d+))?(%|[a-zµ°²³/]{0,8})$/i.exec(c)
  if (!m || month(m[3].toLowerCase()) >= 0) return null
  const [, digits, e, word] = m
  const factor = FACTORS[word] ?? (money && word === 'm' ? 1e6 : 0)
  return { digits, power: (e ? +e : 0) + (factor ? Math.log10(factor) : 0), unit: factor ? '' : word, money }
}

/** Work out whether "1.234,5" or "1,234.5" is in use from all cells together. */
export function decimalMark(cells: string[]): Mark {
  let dotted = 0, whole = 0
  for (const raw of cells) {
    const c = parts(raw)?.digits
    if (!c) continue
    const dot = c.lastIndexOf('.'), comma = c.lastIndexOf(',')
    if (dot >= 0 && comma >= 0) return dot > comma ? '.' : ','
    const mark = dot >= 0 ? '.' : comma >= 0 ? ',' : null
    if (!mark) { whole++; continue }
    const groups = c.split(mark)
    if (groups.length > 2) return mark === '.' ? ',' : '.'
    if (groups[1].length !== 3 || /^[-+]?0?$/.test(groups[0]) || groups[0].replace(/^[-+]/, '').length > 3) return mark
    if (mark === '.') dotted++
  }
  // 1.234 beside 950 is a thousand. When every number has three digits after the dot, they are decimals.
  return dotted && whole ? ',' : '.'
}

/** A number such as 1.234 that could be read either way, when nothing in the table settles it. */
export function unclear(table: string[][]): string | null {
  const cells = table.slice(1).flatMap((r) => r.slice(1)).filter((c) => /[.,]/.test(parts(c)?.digits ?? ''))
  return cells.length > 0 && cells.every((c) => /^[-+]?[1-9]\d{0,2}\.\d{3}$/.test(parts(c)!.digits)) ? cells[0].trim() : null
}

export function toNumber(raw: string, mark: Mark): number | null {
  const p = parts(raw)
  if (!p) return null
  const plain = mark === '.' ? p.digits.replaceAll(',', '') : p.digits.replaceAll('.', '').replace(',', '.')
  const n = Number(p.power ? `${plain}e${p.power}` : plain)
  return Number.isFinite(n) ? n : null
}

export function readTable(table: string[][], told: Mark | 'auto' = 'auto'): Data {
  const [head = [], ...rows] = table
  const body = rows.filter((r) => r.some((c) => c.trim()))
  const mark = told === 'auto' ? decimalMark(body.flatMap((r) => r.slice(1))) : told
  const seen = new Set<string>()
  const series: Data['series'] = []
  for (let col = 1; col < head.length; col++) {
    const cells = body.map((r) => r[col] ?? '')
    const values = cells.map((c) => toNumber(c, mark))
    const filled = cells.filter((c) => !isBlank(c)).length
    if (!filled || values.filter((v) => v !== null).length < filled / 2) continue
    let name = head[col].trim() || `Column ${col + 1}`
    while (seen.has(name)) name += ' (2)'
    seen.add(name)
    series.push({ name, col, values })
  }
  return { cats: body.map((r) => (r[0] ?? '').trim()), series }
}
/** The numbers of a chart, read the way its table is written. */
export const dataOf = (s: { table: string[][]; mark: Mark | 'auto' }) => readTable(s.table, s.mark)

/** What to call a chart in a list. Without a title its columns tell it apart. */
export const nameOf = (s: { title: string; table: string[][]; mark: Mark | 'auto' }) => {
  if (s.title) return s.title
  const names = dataOf(s).series.map((x) => x.name)
  return names.length ? `Untitled, ${names.slice(0, 2).join(' and ')}${names.length > 2 ? ` and ${names.length - 2} more` : ''}` : 'Untitled chart'
}

/** Empty, or one of the usual ways to write "no value". */
export const isBlank = (c: string) => /^([-–—.…]*|n\/?a|null|nan|none|#n\/a)$/i.test(c.trim())

/** Cells that look like they should count but cannot be read, such as "about 12". */
export function unread(s: { table: string[][]; mark: Mark | 'auto' }): string[] {
  const cols = dataOf(s).series.map((x) => x.col)
  return s.table.slice(1).flatMap((r) => cols.map((c) => r[c] ?? '')).filter((c) => !isBlank(c) && toNumber(c, '.') === null)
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
  const rows = parseText(text)
  // Skip titles and empty rows above the table: only their first cell is filled.
  const lone = (row: string[]) => row.slice(1).every((c) => !c.trim())
  const top = rows[0]?.length > 1 ? rows.findIndex((row) => !lone(row)) : 0
  const all = square(rows.slice(Math.max(0, top)))
  const mark = decimalMark(all.flatMap((r) => r.slice(1)))
  const head = (all[0] ?? []).slice(1)
  const year = (c: string) => /^(1\d|20|21)\d\d$/.test(c.trim())
  // Numbers over numbers are data, not names. Years are the exception: they often head columns.
  const bare = head.length > 0 && head.every((c) => toNumber(c, mark) !== null && !/[a-z]/i.test(c)) && !head.every(year)
  const table = bare ? [['', ...head.map((_, i) => (head.length === 1 ? 'Value' : `Series ${i + 1}`))], ...all] : all
  return { table: table.slice(0, MAX_ROWS + 1), total: Math.max(0, table.length - 1), named: bare }
}

/** The unit every number in the table carries, such as €, % or kg, and whether they come shortened. */
export function readUnit(table: string[][]): { prefix: string; suffix: string; compact: boolean } {
  const cols = readTable(table).series.map((x) => x.col)
  const cells = table.slice(1).flatMap((r) => cols.map((c) => r[c])).filter((c) => !isBlank(c))
  const read = cells.map((c) => {
    const p = parts(c)
    const after = p?.money ? c.search(/[€$£¥]/) > c.search(/\d/) : false
    return p && { prefix: after ? '' : p.money, suffix: p.unit === '%' ? '%' : after || p.unit ? '\u00a0' + (after ? p.money : p.unit) : '', short: /\d\s*(k|m|mn|mln|bn|b|tn)\s*[€$£¥]?$/i.test(c) && !p.unit }
  }).filter((x) => x !== null)
  const same = new Set(read.map((x) => x.prefix + '|' + x.suffix)).size === 1
  return { prefix: same ? read[0].prefix : '', suffix: same ? read[0].suffix : '', compact: read.length > 0 && read.every((x) => x.short) }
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
/** A date label written another way, or null when it has no date in it. */
export function writeDates(cats: string[], as: 'year' | 'month' | 'day' | 'full', locale: string): string[] | null {
  const ts = moments(cats)
  if (!ts) return null
  const parts: Record<string, Intl.DateTimeFormatOptions> = {
    year: { year: 'numeric' }, month: { month: 'short', year: 'numeric' }, day: { day: 'numeric', month: 'short' }, full: { day: 'numeric', month: 'short', year: 'numeric' },
  }
  // A year that was never written must not appear.
  const { year, ...rest } = parts[as]
  const undated = ts.every((t) => new Date(t).getUTCFullYear() === NO_YEAR) && !cats.some((c) => c.includes(String(NO_YEAR)))
  if (undated && !Object.keys(rest).length) return null
  const f = new Intl.DateTimeFormat(locale === 'en-US' ? 'en-GB' : locale, { ...(undated ? rest : { ...rest, ...(year && { year }) }), timeZone: 'UTC' })
  return ts.map((t) => f.format(t))
}
const DAY = 864e5
/** Steps a time axis can take, from daily to a century: `[days, 0]` or `[0, months]`. */
const STEPS: [number, number][] = [[1, 0], [7, 0], [14, 0], [0, 1], [0, 2], [0, 3], [0, 6], ...[1, 2, 5, 10, 20, 50, 100].map((y): [number, number] => [0, y * 12])]

/**
 * Ticks at the start of days, weeks, months or years, finest step first. The year is written
 * where it changes, so it is always known without being repeated.
 */
export function calendar(cats: string[], ts: number[], as: 'typed' | 'year' | 'month' | 'day' | 'full', locale: string): { t: number; text: string }[][] {
  const from = Math.min(...ts), to = Math.max(...ts), undated = !writeDates(cats, 'year', locale), quarters = cats.every((c) => /q[1-4]/i.test(c))
  const write = (t: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === 'en-US' ? 'en-GB' : locale, { ...o, timeZone: 'UTC' }).format(t)
  // Rows a month apart have no days to show, and rows a year apart no months.
  const near = Math.min(...[...ts].sort((a, b) => a - b).slice(1).map((t, i, all) => t - (i ? all[i - 1] : from)))
  return STEPS.filter(([d, m]) => (d ? d * DAY : m * 30.5 * DAY) >= near * 0.99 && !(as === 'month' && d) && !(as === 'year' && m < 12) && !(undated && m >= 12)).map(([d, m]) => {
    const at: number[] = []
    // 1 January 1970 was a Thursday, so weeks start four days later, on a Monday.
    if (d) for (let t = d === 1 ? from : Math.ceil((from - 4 * DAY) / (d * DAY)) * d * DAY + 4 * DAY; t <= to; t += d * DAY) at.push(t)
    else {
      const a = new Date(from), start = a.getUTCFullYear() * 12 + a.getUTCMonth() + (a.getUTCDate() > 1 ? 1 : 0)
      const month = (k: number) => Date.UTC(Math.floor(k / 12), k % 12)
      for (let k = Math.ceil(start / m) * m; month(k) <= to; k += m) at.push(month(k))
    }
    let year = -1
    return at.map((t) => {
      const y = new Date(t).getUTCFullYear(), fresh = y !== year && !undated
      year = y
      if (as !== 'typed') return { t, text: write(t, { ...(as !== 'year' && { month: 'short' }), ...((as === 'day' || as === 'full') && { day: 'numeric' }), ...(as !== 'day' && !undated && { year: 'numeric' }) }) }
      if (m >= 12) return { t, text: String(y) }
      if (quarters && !d) return { t, text: `Q${Math.floor(new Date(t).getUTCMonth() / 3) + 1}${fresh ? ' ' + y : ''}` }
      return { t, text: write(t, { month: 'short', ...(d && { day: 'numeric' }), ...(fresh && { year: 'numeric' }) }) }
    })
  })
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

/** Two columns so far apart in size that one axis cannot show both, such as income and age. */
export function unlike({ series }: Pick<Data, 'series'>): [string, string] | null {
  const mid = (x: Data['series'][number]) => { const v = x.values.filter((n) => n !== null && n !== 0).map((n) => Math.abs(n!)).sort((a, b) => a - b); return v[v.length >> 1] ?? 0 }
  const sized = series.map((x) => ({ name: x.name, mid: mid(x) })).filter((x) => x.mid > 0).sort((a, b) => b.mid - a.mid)
  const small = sized.at(-1)
  return small && sized[0].mid > small.mid * 50 ? [sized[0].name, small.name] : null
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
  if (n > 1 && rows > 2 && unlike({ series })) return ['scatter', 'bar', 'column', 'dots']
  if (n === 1) return positive && rows <= 6 ? ['bar', 'column', 'donut'] : ['bar', 'column']
  if (n === 2) return rows >= 8 ? ['scatter', 'dots', 'bar', 'column'] : ['dots', 'bar', 'column', 'scatter']
  return positive ? ['bar-stacked', 'bar-share', 'column', 'dots'] : ['bar', 'column', 'dots']
}
