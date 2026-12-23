import { bare, dataOf, decimalMark, headingUnit, isBlank, isRate, readUnit, timesOf, unclear, type Data } from './data'
import { holder, parentRow, totalColumn, totalRow } from './render'
import { hasAxis, isMap, isParts, type Calc, type Spec } from './types'

/** Rent 2024 against Rent 2015 is Rent, % change 2015 to 2024. */
const between = (a: string, b: string) => {
  const year = /\s*\b(?:19|20)\d\d\b/, [x, y] = [a, b].map((n) => year.exec(n)?.[0].trim()), base = a.replace(year, '').trim()
  return x && y && x !== y && base === b.replace(year, '').trim() ? `${base ? base + ', ' : ''}% change ${y} to ${x}` : `${a}, % change from ${b}`
}
/** What can be worked out from a column, alone or with another one. */
export const CALCS: { kind: Calc['kind']; label: string; two?: true; name: (a: string, b: string, per: number) => string; unit: 'same' | 'percent' | 'none' }[] = [
  { kind: 'change', label: 'Change from the row before', name: (a) => `${a}, change`, unit: 'same' },
  { kind: 'growth', label: '% change from the row before', name: (a) => `${a}, % change`, unit: 'percent' },
  { kind: 'index', label: 'Index, first value = 100', name: (a) => `${a}, index`, unit: 'none' },
  { kind: 'running', label: 'Running total', name: (a) => `${a}, running total`, unit: 'same' },
  { kind: 'share', label: 'Share of its own total, down the column', name: (a) => `${a}, % of its total`, unit: 'percent' },
  { kind: 'part', label: 'Share of all columns, row by row', name: (a) => `${a}, % of all together`, unit: 'percent' },
  { kind: 'rank', label: 'Rank, largest first', name: (a) => `${a}, rank`, unit: 'none' },
  { kind: 'minus', label: 'One column minus another', two: true, name: (a, b) => `${a} minus ${b}`, unit: 'same' },
  { kind: 'versus', label: '% difference from another column', two: true, name: between, unit: 'percent' },
  { kind: 'of', label: 'One column as % of another', two: true, name: (a, b) => `${a} as % of ${b}`, unit: 'percent' },
  { kind: 'per', label: 'One column per another', two: true, name: (a, b, per) => `${a} per ${per === 1 ? '' : per.toLocaleString('en-US') + ' '}${b}`, unit: 'none' },
]
export const calcOf = (kind: Calc['kind']) => CALCS.find((c) => c.kind === kind)!
/** The rows in the order of time, when their labels are dates. */
const inTime = (cats: string[]) => { const at = cats.map((_, i) => i), ts = timesOf(cats); return ts ? at.sort((a, b) => ts[a] - ts[b]) : at }

export function work(c: Calc, cats: string[], a: (number | null)[], b: (number | null)[] = []): (number | null)[] {
  const has = a.filter((v): v is number => v !== null), sum = has.reduce((x, y) => x + y, 0), order = inTime(cats), out = a.map((): number | null => null)
  const each = (f: (v: number, i: number) => number | null) => a.map((v, i) => (v === null ? null : f(v, i)))
  const both = (f: (v: number, w: number) => number | null) => each((v, i) => (b[i] == null ? null : f(v, b[i]!)))
  switch (c.kind) {
    case 'change': case 'growth': order.forEach((i, k) => { const v = a[i], was = k ? a[order[k - 1]] : null; if (v !== null && was !== null) out[i] = c.kind === 'change' ? v - was : was > 0 ? (v / was - 1) * 100 : null }); return out
    case 'index': { const first = order.map((i) => a[i]).find((v) => v !== null) ?? 0; return each((v) => (first > 0 ? (v / first) * 100 : null)) }
    case 'running': { let at = 0; for (const i of order) if (a[i] !== null) out[i] = at += a[i]!; return out }
    // Shares of a total with parts below zero mean nothing.
    case 'share': return each((v) => (sum > 0 && !has.some((x) => x < 0) ? (v / sum) * 100 : null))
    case 'rank': return each((v) => 1 + has.filter((x) => x > v).length)
    case 'minus': return both((v, w) => v - w)
    case 'versus': return both((v, w) => (w > 0 ? (v / w - 1) * 100 : null))
    case 'part': return both((v, w) => (w > 0 ? (v / w) * 100 : null))
    case 'of': return both((v, w) => (w ? (v / w) * 100 : null))
    case 'per': return both((v, w) => (w ? (v / w) * c.per : null))
  }
}

/** What the columns in the unit of `a` add up to in each row. A row with a gap or a loss has no whole. */
function together(s: Spec, d: Data, a: Data['series'][number]): (number | null)[] {
  const plain = d.series.filter((x) => !s.calcs.some((q) => q.name === x.name)), total = totalColumn({ ...d, series: plain })
  const all = isRate(s, a) ? [] : plain.filter((x) => x.name !== total && headingUnit(x.name) === headingUnit(a.name))
  return d.cats.map((_, i) => (all.length < 2 || all.some((x) => x.values[i] === null || x.values[i]! < 0) ? null : all.reduce((n, x) => n + x.values[i]!, 0)))
}

/** Fills the calculated columns of a chart. One whose source is gone is no longer kept up, and its numbers stay. */
export function calculated(s: Spec): Spec {
  if (!s.calcs.length) return s
  const calcs: Calc[] = [], holds = holder(s)
  let table = s.table
  for (const c of s.calcs) {
    const d = dataOf({ table, mark: s.mark }), a = d.series.find((x) => x.name === c.of), b = d.series.find((x) => x.name === c.by), about = calcOf(c.kind)
    if (!a || (about.two && !b)) continue
    calcs.push(c)
    const [head, ...rows] = table, body = rows.filter((r) => r.some((x) => x.trim())), mark = s.mark === 'auto' ? decimalMark(body.flatMap((r) => r.slice(1))) : s.mark
    const own = readUnit([[head[0], head[a.col]], ...body.map((r) => [r[0], r[a.col]])]), short = !headingUnit(a.name) && about.unit === 'same'
    const before = short ? own.prefix : '', after = about.unit === 'percent' ? '%' : short ? own.suffix : ''
    const write = (v: number | null) => {
      if (v === null) return ''
      // Three decimals could be taken for thousands.
      const text = String(+(Math.abs(v) < 1 ? v.toPrecision(3) : v.toFixed(2)))
      return (text.startsWith('-') ? '-' : '') + before + (/e/.test(text) ? '0' : text.replace('-', '').replace('.', mark)) + after
    }
    const done = work(c, d.cats, a.values, c.kind === 'part' ? together(s, d, a) : b?.values)
    // A row that holds the others is the whole, and not one of its parts.
    const one = { cats: d.cats, series: [a] }, top = c.kind === 'share' ? totalRow(one) ?? parentRow(one)?.row ?? d.cats.findIndex((x) => bare(x) === holds) : -1, whole = top < 0 ? null : a.values[top]
    if (whole && a.values.every((v) => v === null || (v >= 0 && v <= whole))) a.values.forEach((v, i) => { done[i] = v === null ? null : (v / whole) * 100 })
    const values = new Map(body.map((r, i) => [r, write(done[i])]))
    const at = head.findIndex((h, i) => i > 0 && h.trim() === c.name)
    table = [at < 0 ? [...head, c.name] : head, ...rows.map((r) => { const v = values.get(r) ?? ''; return at < 0 ? [...r, v] : r.map((x, i) => (i === at ? v : x)) })]
  }
  // An unchanged table stays the same object, so nothing is drawn again for it.
  const same = table.length === s.table.length && table.every((r, i) => r.length === s.table[i].length && r.every((c, j) => c === s.table[i][j]))
  return { ...s, table: same ? s.table : table, calcs }
}

/** A scatter needs its two columns, and parts of a whole are drawn from the first one. There a new column only joins the table. */
export const canStandAlone = (s: Pick<Spec, 'type'>) => s.type !== 'scatter' && !isParts(s.type)
/** A chart with one more column. When its unit is not that of the others, it is drawn on its own. */
export function addCalc(s: Spec, c: Calc, alone: boolean): Spec {
  const heads = new Set(s.table[0].map((h) => h.trim()))
  let name = c.name.trim() || calcOf(c.kind).name(c.of, c.by, c.per)
  for (let i = 2, base = name; heads.has(name); i++) name = `${base} ${i}`
  // The new numbers must not change how the pasted ones are read. A question about those stays open.
  const open = s.mark === 'auto', mark = open ? decimalMark(s.table.slice(1).flatMap((r) => r.slice(1))) : s.mark
  const next = calculated({ ...s, mark, ...(open && unclear(s.table) && { unsure: true as const }), calcs: [...s.calcs, { ...c, name }] })
  if (!alone || !canStandAlone(s)) return next
  const others = dataOf(next).series.map((x) => x.name).filter((x) => x !== name), unit = readUnit(next.table.map((r) => [r[0], r.at(-1)!]))
  // Alone it is no part of a stack any more, and a share of itself is always 100%.
  const type = s.type.replace(/^area-stacked$/, 'line').replace(/-(stacked|share)$/, '') as Spec['type']
  // What stood above the chart was about the column that is hidden now.
  const description = !s.description || s.table[0].some((h) => h.trim() === s.description.trim()) ? name : s.description, marks = c.kind === 'rank' && s.marks.sort === 'desc' ? { ...s.marks, sort: 'asc' as const } : s.marks
  return { ...next, type, description, marks, format: { ...s.format, prefix: unit.prefix, suffix: unit.suffix, compact: false }, map: isMap(s.type) ? { ...s.map, value: name } : s.map, values: hasAxis(s.type) && !isMap(s.type) ? { ...s.values, title: s.values.title || (description === name ? '' : name) } : s.values, series: { ...next.series, ...Object.fromEntries(others.map((x) => [x, { ...next.series[x], hidden: true }])), [name]: {} } }
}
export const emptyIn = (s: Spec, name: string) => { const x = dataOf(s).series.find((q) => q.name === name); return !x || x.values.every((v) => v === null) || s.table.slice(1).every((r) => isBlank(r[x.col] ?? '')) }
