import { bare, isTime, isYears, unitOf, type Data } from './data'
import { formatter } from './render'
import type { Spec } from './types'

/** Column names between braces in the author's own words. */
export const named = (text: string) => [...text.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1].trim())
/** Whether a chart says what it always says when the pointer rests on it. */
export const isPlain = ({ tip }: Spec) => tip.show !== 'own' && !tip.with.length && !tip.trend

/**
 * What a mark says, in the author's words and with the columns they chose. `usual` is what it says
 * otherwise: the row on the first line, and the column with its value on the next.
 */
export function teller(s: Spec, all: Data) {
  if (isPlain(s)) return (usual: string) => ({ text: usual, spark: '' })
  const [head, ...rows] = s.table, body = rows.filter((r) => r.some((c) => c.trim())), at = new Map(all.cats.map((c, i) => [c, i]))
  const write = new Map(all.series.map((x) => {
    const real = x.values.filter((v) => v !== null), unit = s.format.prefix || s.format.suffix ? null : unitOf(s, x.name)
    return [x.name, isYears(x.name, real) ? String : formatter(unit ? { format: { ...s.format, prefix: unit.prefix, suffix: unit.suffix } } : s, real)]
  }))
  const cell = (name: string, i: number): string => {
    const x = all.series.find((q) => q.name === name), v = x?.values[i]
    if (x) return v == null ? '–' : write.get(name)!(v)
    const col = head.findIndex((h, k) => k > 0 && h.trim() === name)
    return col < 0 ? '' : (body[i]?.[col] ?? '').trim() || '–'
  }
  const line = s.tip.trend && canTrend(all)
  return (usual: string, row?: string) => {
    const [first, ...more] = usual.split('\n'), cut = first.lastIndexOf(': ')
    const name = [row, first, first.replace(/, forecast$/, ''), cut > 0 ? first.slice(0, cut) : undefined].find((n) => n !== undefined && at.has(n))
    if (name === undefined) return { text: usual, spark: '' }
    const i = at.get(name)!, said = first === name || cut < 0 || row !== undefined ? more[0] ?? '' : first, split = said.lastIndexOf(': ')
    const own = { name, series: split > 0 ? said.slice(0, split) : '', value: split > 0 ? said.slice(split + 2) : said } as Record<string, string>
    const text = s.tip.show === 'own' && s.tip.text.trim() ? s.tip.text.replace(/\{([^{}]+)\}/g, (_, key: string) => (at.has(key) ? '' : own[key.trim()] ?? cell(key.trim(), i))) : usual
    const extra = s.tip.with.filter((c) => !text.includes(`\n${c}: `)).flatMap((c) => { const v = cell(c, i); return v ? [`${bare(c)}: ${v}`] : [] })
    return { text: [text, ...extra].join('\n'), spark: line ? all.series.map((x) => x.values[i] ?? '').join(',') : '' }
  }
}
/** Columns that follow each other in time, so the numbers of one row make a small line. */
export const canTrend = (d: Data) => d.series.length > 2 && isTime(d.series.map((x) => x.name))

/** The points of a small line, `w` by `h`. Gaps are passed over. Written without helpers, because embeds carry it as text. */
export function sparkline(numbers: string, w: number, h: number): string {
  const all = numbers.split(','), v = all.flatMap((t, i) => (t === '' ? [] : [[i, +t]])), n = v.map((p) => p[1]), lo = Math.min(...n), hi = Math.max(...n)
  return v.map((p) => (3 + ((w - 6) * p[0]) / (all.length - 1)).toFixed(1) + ',' + (hi > lo ? h - 3 - ((h - 6) * (p[1] - lo)) / (hi - lo) : h / 2).toFixed(1)).join(' ')
}
