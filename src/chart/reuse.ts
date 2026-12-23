import { dataOf, decimalMark, MAX_ROWS, readTable, readUnit, transpose, unitsOf, wordColumns } from './data'
import { calculated } from './calc'
import { findings } from './findings'
import { facing } from './long'
import { formatter, reach, domain, drawn } from './render'
import { hasAxis, isParts, isShare, type Spec } from './types'

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/** Give a row or column another name everywhere a design refers to it. */
export function renamed(s: Spec, old: string, name: string): Spec {
  if (old === name) return s
  const to = (x: string) => (x === old ? name : x), { [old]: own, ...rest } = s.series
  return {
    ...s, series: own ? { ...rest, [name]: own } : s.series, highlight: s.highlight.map(to),
    marks: { ...s.marks, size: to(s.marks.size), tint: to(s.marks.tint), group: to(s.marks.group), forecast: to(s.marks.forecast) }, map: { ...s.map, value: to(s.map.value), to: to(s.map.to) },
    lines: s.lines.map((x) => (x.of ? { ...x, of: to(x.of) } : x)),
    overlays: s.overlays.map((x) => ({ ...x, column: to(x.column), to: to(x.to) })), fills: s.fills.map((x) => ({ ...x, from: to(x.from), to: to(x.to) })),
    bands: s.bands.map((x) => ({ ...x, from: to(x.from), to: to(x.to) })), points: s.points.map((x) => ({ ...x, row: to(x.row), col: to(x.col) })),
    tip: { ...s.tip, with: s.tip.with.map(to), text: s.tip.text.replaceAll(`{${old}}`, `{${name}}`) },
    calcs: s.calcs.map((c) => ({ ...c, name: to(c.name), of: to(c.of), by: to(c.by) })),
    notes: s.notes.map((n) => (n.on ? { ...n, on: { row: to(n.on.row), col: to(n.on.col) } } : n)),
  }
}

/** Every row, column and word a design has something to say about. */
function mentioned(s: Spec): string[] {
  return [...new Set([
    ...Object.keys(s.series), ...s.highlight, s.marks.size, s.marks.tint, s.marks.group, s.marks.forecast, s.map.value, s.map.to, ...s.tip.with,
    ...s.lines.flatMap((x) => (x.of ? [x.of] : [])), ...s.overlays.flatMap((x) => [x.column, x.to]), ...s.fills.flatMap((x) => [x.from, x.to]), ...s.bands.flatMap((x) => (x.to ? [x.from, x.to] : [])),
    ...s.points.flatMap((x) => [x.row, x.col]), ...s.notes.flatMap((n) => (n.on ? [n.on.row, n.on.col] : [])),
  ])].filter(Boolean)
}
function namesIn(s: Pick<Spec, 'table' | 'mark'>): Set<string> {
  const d = dataOf(s), words = wordColumns(s)
  return new Set([...d.cats, ...d.series.map((x) => x.name), ...words.flatMap((w) => [w.name, ...w.distinct])])
}

/**
 * Put new data into a finished chart. Names written a little differently keep their look, and so does a
 * column that took the place of another. `lost` are names the design uses that the new data does not have.
 */
export function refit(s: Spec, pasted: string[][], mark: Spec['mark'] = 'auto', about = s.description, keepRows = false): { spec: Spec; lost: string[] } {
  const before = namesIn(s), olds = dataOf(s).series.map((x) => x.name)
  // Turned the way this chart reads its data, when only one way knows the names it uses.
  const turned = facing(pasted, about), known = (t: string[][]) => { const now = namesIn({ table: t, mark }); return [...before].filter((n) => now.has(n)).length }
  // Two dates across the top are not enough to tell on their own, but names that were columns before are.
  const rows = readTable(pasted, mark).cats, across = s.type !== 'table' && rows.length > 1 && rows.filter((c) => olds.includes(c)).length > rows.length / 2
  const whole = keepRows || s.type === 'table' ? pasted : !turned.turned ? across ? transpose(pasted) : turned.table : known(turned.table) >= known(pasted) ? turned.table : across ? transpose(pasted) : pasted
  const table = whole.slice(0, MAX_ROWS + 1)
  let next: Spec = { ...s, feed: undefined, unsure: undefined, table, mark, cut: whole.length - table.length }
  const now = namesIn(next), news = dataOf(next).series.map((x) => x.name), near = new Map([...now].map((n) => [fold(n), n]))
  const gone = mentioned(s).filter((n) => before.has(n) && !now.has(n)), lost: string[] = []
  for (const old of gone) {
    const at = olds.indexOf(old), twin = near.get(fold(old)) ?? (at >= 0 && olds.length === news.length && !before.has(news[at]) ? news[at] : undefined)
    if (twin) next = renamed(next, old, twin)
    else lost.push(old)
  }
  // A description that was only the heading of the numbers follows the new heading.
  if (olds.length === 1 && news.length === 1 && s.description === olds[0]) next = { ...next, description: news[0] }
  // The unit belongs to the data. A chart whose old data had none keeps what was typed for it.
  const was = readUnit(s.table), unit = readUnit(table), { prefix, suffix } = s.format
  if ((prefix + suffix === '' || (was.prefix === prefix && was.suffix === suffix)) && (unit.prefix || unit.suffix || was.prefix || was.suffix)) next = { ...next, format: { ...next.format, prefix: unit.prefix, suffix: unit.suffix } }
  next = { ...next, tip: { ...next.tip, with: next.tip.with.filter((x) => !lost.includes(x)) } }
  const full = calculated(next), again = new Set(full.calcs.map((c) => c.name))
  return { spec: full, lost: lost.filter((x) => !again.has(x)) }
}

/** A finished chart as a start for others: its look and settings, without what was said about its own data. New data comes from somewhere of its own. */
export const template = (s: Spec): Spec => ({ ...s, feed: undefined, shelf: '', title: '', description: '', source: '', alt: '', notes: [], points: [], bands: [], words: [], marks: { ...s.marks, forecast: '' }, tip: { ...s.tip, show: s.tip.show === 'none' ? 'none' : 'auto', text: '', with: [] }, format: { ...s.format, prefix: '', suffix: '' } })

/** What a set can have one chart for: each column, each row, or each word in a column of words. */
export interface Split { id: string; name: string; count: number }
export function splitsOf(s: Spec): Split[] {
  const d = dataOf(s), rows = new Set(d.cats.filter(Boolean)).size
  return [
    ...wordColumns(s).filter((w) => w.distinct.length > 1 && w.distinct.length < d.cats.length).map((w) => ({ id: 'word:' + w.name, name: w.name, count: w.distinct.length })),
    ...(d.series.length > 1 ? [{ id: 'column', name: 'Column', count: d.series.length }] : []),
    ...(d.series.length > 1 && rows > 1 ? [{ id: 'row', name: 'Row', count: rows }] : []),
  ]
}
export const MOST = 100

/** One chart for each part of the data, all with the look of this one. In the title, {name} and {value} stand for the part and its last number. */
export function makeSet(s: Spec, by: string, title: string, together: boolean): Spec[] {
  const d = dataOf(s), [head, ...all] = s.table, body = all.filter((r) => r.some((c) => c.trim()))
  let parts: { name: string; table: string[][] }[]
  if (by === 'column') parts = d.series.map((c) => ({ name: c.name, table: [[head[0], c.name], ...body.map((r) => [r[0], r[c.col] ?? ''])] }))
  else if (by === 'row') parts = body.map((r) => ({ name: r[0].trim(), table: [['', r[0].trim()], ...d.series.map((c) => [c.name, r[c.col] ?? ''])] }))
  else {
    const col = wordColumns(s).find((w) => 'word:' + w.name === by)
    parts = (col?.distinct ?? []).map((name) => ({ name, table: [head, ...body.filter((r) => (r[col!.col] ?? '').trim() === name)].map((r) => r.filter((_, i) => i !== col!.col)) }))
  }
  // The whole table settles how numbers are written, because a part may not say.
  const mark = s.mark === 'auto' ? decimalMark(d.series.flatMap((c) => body.map((r) => r[c.col] ?? ''))) : s.mark, names = new Set(parts.map((p) => p.name))
  // What was hidden, calculated or claimed was so for the whole.
  const one = by === 'column', plain: Spec = { ...s, claim: undefined, ...(one && { calcs: [], series: Object.fromEntries(Object.entries(s.series).map(([k, v]) => [k, { ...v, hidden: undefined }])) }) }, mixed = one && unitsOf(s, d.series.map((x) => x.name)).length > 1
  const made = parts.filter((p) => p.name && readTable(p.table, mark).series.length).slice(0, MOST).map((p): Spec => {
    const { spec } = refit(plain, p.table, mark), seen = namesIn(spec), first = readTable(p.table, mark).series[0], last = first.values.findLast((v) => v !== null)
    const value = last === undefined || last === null ? '' : formatter(spec, first.values.filter((v) => v !== null))(last)
    const unit = mixed ? { ...s.format, ...readUnit(p.table), compact: s.format.compact } : s.format, sentence = title.includes('{headline}') ? findings({ ...spec, format: unit })[0]?.text ?? p.name : ''
    const say = (t: string) => t.replaceAll('{name}', p.name).replaceAll('{value}', value).replaceAll('{headline}', sentence)
    return {
      ...spec, id: crypto.randomUUID(), edited: 0, format: unit, title: say(title), ...(title === '{headline}' && sentence !== p.name && { claim: { text: sentence, type: s.type } }), values: { ...spec.values, title: one && names.has(s.values.title) ? p.name : spec.values.title }, alt: '', description: say(s.description),
      // What was tied to other parts has nothing to stand on here.
      highlight: spec.highlight.filter((h) => seen.has(h)), notes: spec.notes.filter((n) => !n.on || (seen.has(n.on.row) && seen.has(n.on.col))),
      // A word that named one part now names this one.
      words: spec.words.map((w) => (names.has(w.text) ? { ...w, text: p.name } : w)).filter((w, i, list) => list.findIndex((x) => x.text === w.text) === i),
      points: spec.points.filter((q) => seen.has(q.row) && seen.has(q.col)), panels: false,
    }
  })
  if (mixed || !together || !made.length || !hasAxis(s.type) || isParts(s.type) || isShare(s.type)) return made
  const free = made.map((c) => ({ ...c, values: { ...c.values, min: '', max: '' } }))
  const [lo, hi] = domain(free[0], free.flatMap((c) => reach(c, drawn(c))))
  return free.map((c) => ({ ...c, values: { ...c.values, min: s.values.min || String(lo), max: s.values.max || String(hi) } }))
}
