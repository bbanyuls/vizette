import { decimalMark, inOrder, interval, MAX_ROWS, outlier, unitsOf, readTable, readUnit, suggestTypes, wordColumns } from './data'
import { wordsOnMap } from './maps'
import { baseFrom } from './places'
import { newSpec } from './themes'
import { totalColumn } from './render'
import { isFlat, isLine, isMap, isStacked, SIZE, type ChartType, type Spec } from './types'

/** A new chart ready to look at, before it is added to the list. */
export function draft(table: string[][], type: ChartType = wordsOnMap(table) ? 'region-map' : suggestTypes(table)[0], mark: Spec['mark'] = 'auto', rows = 0): Spec {
  const spec = newSpec({ table, type, mark, cut: Math.max(0, rows - MAX_ROWS) })
  if ((type === 'bar' || type === 'bar-lollipop') && !inOrder(readTable(table).cats)) spec.marks.sort = 'desc'
  spec.map.base = baseFrom(table[0][0])
  if (isMap(type) && !readTable(table, mark).series.length) spec.marks.tint = wordColumns(spec)[0]?.name ?? ''
  // A column of totals on top of its own parts would count everything twice.
  const total = isStacked(type) ? totalColumn(readTable(table, mark)) : null
  if (total) spec.series = { [total]: { hidden: true } }
  // One line far above the others would press them flat.
  const odd = isLine(type) && !isStacked(type) ? outlier(readTable(table, mark).series) : null
  if (odd) spec.series = { [odd]: { hidden: true } }
  const all = readTable(table, mark), range = interval(all), hide = (names: string[]) => { spec.series = { ...spec.series, ...Object.fromEntries(names.map((x) => [x, { hidden: true }])) } }
  if (range && (isLine(type) || type === 'bar' || type === 'column') && !isStacked(type)) {
    // The ends of a range are not values of their own.
    if (type === 'line') { hide(all.series.map((x) => x.name).filter((x) => x !== range.value)); spec.fills = [{ id: crypto.randomUUID(), from: range.low, to: range.high, label: 'Range', color: '', below: '', strength: 20 }] }
    else { hide(all.series.map((x) => x.name).filter((x) => x !== range.value)); spec.overlays = [{ id: crypto.randomUUID(), column: range.low, to: range.high, look: 'error', label: `${range.low} to ${range.high}`, color: '' }] }
  } else if ((isLine(type) || type === 'bar' || type === 'column') && !isStacked(type) && unitsOf({ table, mark }, all.series.map((x) => x.name)).length > 1) Object.assign(spec, { panels: true, free: true })
  // Every name needs a line of its own.
  if ((isFlat(type) || type === 'heatmap') && all.cats.length * spec.style.textSize * 1.3 > spec.height - 110) spec.height = Math.min(SIZE.height[1], Math.ceil((all.cats.length * spec.style.textSize * 1.6 + 130) / 10) * 10)
  Object.assign(spec.format, readUnit(table))
  // Show numbers the way the pasted data writes them.
  if (mark === 'auto' && decimalMark(table.slice(1).flatMap((r) => r.slice(1))) === ',') spec.format.locale = table.slice(1).some((r) => r.slice(1).some((c) => /\d[ \u00a0\u202f]\d{3}\b/.test(c))) ? 'fr-FR' : 'es-ES'
  return spec
}
