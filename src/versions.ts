import type { Spec } from './chart/types'

/** A chart as it was at a moment. Without a name it was kept by itself, and makes room for newer ones in time. */
export interface Version { id: string; chart: string; at: number; name: string; kept: boolean; spec: Spec }

export const same = (a: Spec, b: Spec) => JSON.stringify({ ...a, id: '', shelf: '', edited: 0 }) === JSON.stringify({ ...b, id: '', shelf: '', edited: 0 })

/** The last version of every chart that is no longer here. */
export const deleted = (list: Version[], charts: Spec[]) => { const here = new Set(charts.map((c) => c.id)), seen = new Set<string>(); return list.filter((v) => !here.has(v.chart) && !seen.has(v.chart) && seen.add(v.chart)) }

const PARTS: [string, (s: Spec) => unknown][] = [
  ['data', (s) => [s.table, s.calcs, s.mark]], ['type', (s) => s.type], ['title', (s) => [s.title, s.description, s.source]], ['notes', (s) => s.notes], ['colors and fonts', (s) => [s.style, s.series, s.highlight]],
  ['size', (s) => [s.width, s.height]], ['axes', (s) => [s.values, s.labels, s.format]], ['map', (s) => s.map], ['lines and ranges', (s) => [s.lines, s.bands, s.overlays, s.fills]],
]
/** What is different between two versions, in a few words. */
export function changes(from: Spec, to: Spec): string {
  const found = PARTS.filter(([, get]) => JSON.stringify(get(from)) !== JSON.stringify(get(to))).map(([name]) => name), some = found.slice(0, 3)
  if (!found.length) return same(from, to) ? '' : 'Settings changed'
  const text = some.length > 1 ? `${some.slice(0, -1).join(', ')} and ${found.length > 3 ? `${found.length - 2} more` : some.at(-1)}` : some[0]
  return `${text[0].toUpperCase()}${text.slice(1)} changed`
}
