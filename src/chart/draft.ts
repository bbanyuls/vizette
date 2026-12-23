import { decimalMark, inOrder, MAX_ROWS, readTable, readUnit, suggestTypes, wordColumns } from './data'
import { wordsOnMap } from './maps'
import { baseFrom } from './places'
import { newSpec } from './themes'
import { isMap, type ChartType, type Spec } from './types'

/** A new chart ready to look at, before it is added to the list. */
export function draft(table: string[][], type: ChartType = wordsOnMap(table) ? 'region-map' : suggestTypes(table)[0], mark: Spec['mark'] = 'auto', total = 0): Spec {
  const spec = newSpec({ table, type, mark, cut: Math.max(0, total - MAX_ROWS) })
  if ((type === 'bar' || type === 'bar-lollipop') && !inOrder(readTable(table).cats)) spec.marks.sort = 'desc'
  spec.map.base = baseFrom(table[0][0])
  if (isMap(type) && !readTable(table, mark).series.length) spec.marks.tint = wordColumns(spec)[0]?.name ?? ''
  Object.assign(spec.format, readUnit(table))
  // Show numbers the way the pasted data writes them.
  if (mark === 'auto' && decimalMark(table.slice(1).flatMap((r) => r.slice(1))) === ',') spec.format.locale = 'es-ES'
  return spec
}
