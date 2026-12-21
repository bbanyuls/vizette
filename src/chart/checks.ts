import { contrast } from './color'
import { readTable } from './data'
import { colorOf, entities } from './render'
import type { Part } from './settings'
import { isBar, isStacked, type Spec } from './types'

export interface Check { id: string; text: string; part: Part; fix?: { label: string; apply: (s: Spec) => Spec } }

/** Advice about the finished chart. Empty means nothing stands out. */
export function runChecks(s: Spec): Check[] {
  const out: Check[] = []
  const d = readTable(s.table)
  if (!d.series.length) return out
  const { names } = entities(s, d)

  if (isBar(s.type) && parseFloat(s.values.min) > 0)
    out.push({ id: 'zero', part: 'values', text: 'Bars that do not start at zero exaggerate differences.', fix: { label: 'Start at zero', apply: (c) => ({ ...c, values: { ...c.values, min: '' } }) } })

  if (s.type.startsWith('column') && d.cats.some((c) => c.length > 14) && d.cats.length > 5)
    out.push({ id: 'long', part: 'labels', text: 'These labels are long. They read better beside horizontal bars.', fix: { label: 'Use bars', apply: (c) => ({ ...c, type: c.type.replace('column', 'bar') as Spec['type'] }) } })

  if (s.type === 'donut' && d.cats.length > 6)
    out.push({ id: 'slices', part: 'marks', text: `${d.cats.length} slices are hard to compare. Sorted bars show the ranking.`, fix: { label: 'Use sorted bars', apply: (c) => ({ ...c, type: 'bar', marks: { ...c.marks, sort: 'desc' } }) } })

  if (s.type === 'line' && d.series.length > 6 && !s.highlight.length)
    out.push({ id: 'spaghetti', part: 'series', text: `${d.series.length} lines compete for attention.`, fix: { label: `Emphasize ${d.series[0].name}`, apply: (c) => ({ ...c, highlight: [d.series[0].name] }) } })

  if ((isStacked(s.type) || s.type === 'donut') && d.series.some((x) => x.values.some((v) => v !== null && v < 0)))
    out.push({ id: 'negative', part: 'marks', text: 'Negative values do not add up in a parts-of-a-whole chart.', fix: { label: 'Use columns', apply: (c) => ({ ...c, type: 'column' }) } })

  if (contrast(s.style.text, s.style.background) < 4.5 || contrast(s.style.muted, s.style.background) < 4.5)
    out.push({ id: 'text', part: 'chart', text: 'Some text is hard to read on this background.' })

  const faint = names.filter((n) => (!s.highlight.length || s.highlight.includes(n)) && !s.series[n]?.hidden && contrast(colorOf(s, d, n), s.style.background) < 1.8)
  if (faint.length) out.push({ id: 'faint', part: 'series', text: `${faint[0]} is hard to see on this background.` })

  if (!s.title) out.push({ id: 'title', part: 'title', text: 'Add a title that says what the chart shows.' })
  if (!s.source) out.push({ id: 'source', part: 'source', text: 'Add a source so readers can trust the numbers.' })
  if (!s.alt) out.push({ id: 'alt', part: 'source', text: 'Add alt text for screen reader users.' })
  return out
}
