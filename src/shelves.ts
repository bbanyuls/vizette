import type { Spec } from './chart/types'

/** A row of charts in the library. The one without a name holds charts that were never put on a shelf. */
export interface Shelf { name: string; charts: Spec[] }

/** Shelves in the order their first charts come, after the ones that are still empty. */
export function shelvesOf(charts: Spec[], empty: string[] = []): Shelf[] {
  const all = new Map<string, Spec[]>()
  for (const c of charts) all.set(c.shelf, [...(all.get(c.shelf) ?? []), c])
  return [...empty.filter((n) => !all.has(n)).map((name) => ({ name, charts: [] })), ...[...all].map(([name, list]) => ({ name, charts: list }))]
}

/** Add a chart in front of its shelf, so the shelves keep their order. */
export function place(charts: Spec[], chart: Spec): Spec[] {
  const at = Math.max(0, charts.findIndex((c) => c.shelf === chart.shelf))
  return charts.toSpliced(at, 0, chart)
}

/** Put a chart on a shelf, in front of another chart or at the end. */
export function moveChart(charts: Spec[], id: string, shelf: string, before: string | null): Spec[] {
  const chart = charts.find((c) => c.id === id)
  if (!chart || before === id) return charts
  const rest = charts.filter((c) => c.id !== id)
  const next = rest.findIndex((c) => c.id === before)
  const at = next >= 0 ? next : rest.findLastIndex((c) => c.shelf === shelf) + 1
  return rest.toSpliced(at, 0, chart.shelf === shelf ? chart : { ...chart, shelf })
}

/** Change places with the shelf above or below. */
export function moveShelf(charts: Spec[], name: string, by: -1 | 1): Spec[] {
  const list = shelvesOf(charts), at = list.findIndex((s) => s.name === name), to = at + by
  if (at < 0 || !list[to]) return charts
  return list.with(at, list[to]).with(to, list[at]).flatMap((s) => s.charts)
}

/** Charts of a shelf renamed to one that exists join it. */
export const renameShelf = (charts: Spec[], from: string, to: string) => charts.map((c) => (c.shelf === from ? { ...c, shelf: to } : c))

const units: [Intl.RelativeTimeFormatUnit, number][] = [['day', 864e5], ['hour', 36e5], ['minute', 6e4]]
/** How long ago, in words, and the date once that is easier to place. */
export function ago(then: number, now = Date.now()): string {
  const gone = now - then
  if (gone < 6e4) return 'just now'
  if (gone >= 7 * 864e5) return new Date(then).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(gone > 300 * 864e5 && { year: 'numeric' }) })
  const [unit, size] = units.find(([, s]) => gone >= s)!
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(-Math.floor(gone / size), unit)
}
