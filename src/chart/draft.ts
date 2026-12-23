import { changeOf, decimalMark, inOrder, interval, isAcross, isTime, MAX_ROWS, outlier, unitsOf, readTable, readUnit, sampleSize, suggestTypes, transpose, unlike, wordColumns } from './data'
import { mapOfWords } from './maps'
import { baseFrom } from './places'
import { newSpec } from './themes'
import { totalColumn } from './render'
import { isFlat, isLine, isMap, isStacked, SIZE, type ChartType, type Spec } from './types'

/** A new chart ready to look at, before it is added to the list. */
export function draft(table: string[][], type: ChartType = mapOfWords(table) ?? suggestTypes(table)[0], mark: Spec['mark'] = 'auto', rows = 0): Spec {
  const base = type === 'table' || isMap(type) ? null : sampleSize(table)
  if (base !== null) {
    const at = readTable(table, mark).series.find((x) => x.name === base)!.col, rest = draft(table.map((r) => r.filter((_, i) => i !== at)), type, mark, rows)
    return { ...rest, table, series: { ...rest.series, [base]: { hidden: true } } }
  }
  // A slope and a ranking run from one year to another, so the years stand down the side.
  if ((type === 'slope' || type === 'bump') && isAcross(table)) { const change = changeOf(readTable(table, mark)); return draft(transpose(change ? table.map((r) => r.filter((_, i) => table[0][i].trim() !== change)) : table), type, mark, rows) }
  const spec = newSpec({ table, type, mark, cut: Math.max(0, rows - MAX_ROWS) })
  if ((type === 'bar' || type === 'bar-lollipop') && !inOrder(readTable(table).cats)) spec.marks.sort = 'desc'
  spec.map.base = baseFrom(table[0][0])
  // A column that says something else about every place does not sort them.
  if (type === 'locator-map') spec.marks.tint = wordColumns(spec).find((x) => x.distinct.length <= 8 && x.distinct.length < x.values.length)?.name ?? ''
  else if (type !== 'route-map' && isMap(type) && !readTable(table, mark).series.length) spec.marks.tint = wordColumns(spec)[0]?.name ?? ''
  if (type === 'locator-map') spec.map.globe = 'left'
  // A column of totals on top of its own parts would count everything twice, and beside them it makes them small.
  const total = isStacked(type) || (type !== 'table' && !isMap(type) && !isLine(type)) ? totalColumn(readTable(table, mark)) : null
  if (total) spec.series = { [total]: { hidden: true } }
  // Beside its two moments a change is seen, and has a unit of its own.
  const change = type === 'dots' || type === 'slope' ? changeOf(readTable(table, mark)) : null
  if (change) spec.series = { ...spec.series, [change]: { hidden: true } }
  const all = readTable(table, mark), range = interval(all), hide = (names: string[]) => { spec.series = { ...spec.series, ...Object.fromEntries(names.map((x) => [x, { hidden: true }])) } }
  if (range && (isLine(type) || type === 'bar' || type === 'column') && !isStacked(type)) {
    // The ends of a range are not values of their own.
    if (type === 'line') { hide(all.series.map((x) => x.name).filter((x) => x !== range.value)); spec.fills = [{ id: crypto.randomUUID(), from: range.low, to: range.high, label: 'Range', color: '', below: '', strength: 20 }] }
    else { hide(all.series.map((x) => x.name).filter((x) => x !== range.value)); spec.overlays = [{ id: crypto.randomUUID(), column: range.low, to: range.high, look: 'error', label: `${range.low} to ${range.high}`, color: '' }] }
  } else if ((isLine(type) || type === 'bar' || type === 'column') && !isStacked(type) && unitsOf({ table, mark }, all.series.map((x) => x.name)).length > 1) Object.assign(spec, { panels: true, free: true })
  else if (isLine(type) && !isStacked(type)) {
    // Only suppress an outlier when it would flatten the other lines on a shared axis.
    const odd = outlier(all.series)
    if (odd && all.series.length > 2) hide([odd])
    // More lines than anyone can follow get a small chart each.
    else if (type === 'line' && all.series.length > 8 && all.series.length <= 20) spec.panels = true
    // Of two, both are wanted: a price and how much was sold.
    else if (all.series.length === 2 && unlike(all)) Object.assign(spec, { panels: true, free: true })
  }
  // Bars of people and bars of children for each woman do not share an axis, or only the first can be seen.
  else if ((type === 'bar' || type === 'column') && !isTime(all.series.map((x) => x.name)) && unlike(all)) Object.assign(spec, { panels: true, free: true })
  // Dollars and years do not share one scale of shades.
  if (type === 'heatmap' && (unitsOf({ table, mark }, all.series.map((x) => x.name)).length > 1 || (!isTime(all.series.map((x) => x.name)) && unlike(all)))) spec.marks.each = true
  // Every name needs a line of its own.
  if ((isFlat(type) || type === 'heatmap') && all.cats.length * spec.style.textSize * 1.3 > spec.height - 110) spec.height = Math.min(SIZE.height[1], Math.ceil((all.cats.length * spec.style.textSize * 1.6 + 130) / 10) * 10)
  Object.assign(spec.format, readUnit(table))
  // Beyond ten billion the zeros hide the number.
  if (all.series.some((x) => x.values.some((v) => v !== null && Math.abs(v) >= 1e10))) spec.format.compact = true
  // Show numbers the way the pasted data writes them.
  if ((mark === 'auto' ? decimalMark(table.slice(1).flatMap((r) => r.slice(1))) : mark) === ',') spec.format.locale = table.slice(1).some((r) => r.slice(1).some((c) => /\d[ \u00a0\u202f]\d{3}\b/.test(c))) ? 'fr-FR' : 'es-ES'
  return spec
}
