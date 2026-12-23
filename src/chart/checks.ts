import { isUsed } from './words'
import { siteOf, siteState, toColumn } from './maps'
import { doubtful, labelOf, positions } from './places'
import { contrast } from './color'
import { findings } from './findings'
import { spread } from './long'
import { isFootnote, mixedUnit, bare, dataOf, dayOrder, outlier, plainDates, skipped, headingUnit, readUnit, unitOf, unitsOf, wordColumns, inOrder, interval, isAcross, isRate, isTime, daysOf, transpose, unclear, unlike, unread } from './data'
import { axisEnds, colorOf, drawn, entities, reach, render, spotsOf, spotOf, closes, holder, parentRow, TOTAL, totalColumn, totalRow } from './render'
import type { Part } from './settings'
import { canSplit, isMap, isBar, isFlat, isLine, isParts, isShare, isSingle, isStacked, SIZE, type Spec } from './types'

/** What a table writes under itself when columns are left out. */
const MORE = /(\d+) more columns?</

export interface Check {
  id: string
  text: string
  part: Part
  /** The chart could mislead a reader, so the editor points it out next to the sheet. */
  serious?: boolean
  /** Setting or table cell to open when there is no one-step fix. */
  go?: { label: string; setting: string; cell?: never } | { label: string; cell: true }
  fix?: { label: string; apply: (s: Spec) => Spec }
  /** Second answer, when the editor asks instead of advising. */
  dismiss?: { label: string; apply: (s: Spec) => Spec }
}

const as = (type: Spec['type'], marks: Partial<Spec['marks']> = {}) => (c: Spec): Spec => ({ ...c, type, marks: { ...c.marks, ...marks } })

/** Advice about the finished chart. Empty means nothing stands out. */
export function runChecks(s: Spec): Check[] {
  const out: Check[] = []
  const d = drawn(s)
  if (!d.series.length) return out
  for (const column of d.series) {
    if (column.col < 0) continue
    const mixed = mixedUnit(s.table, column.col)
    if (mixed) out.push({ id: 'mixed-unit', part: 'format', serious: true, text: `${column.name} mixes ${mixed}. Convert the values to one unit before comparing them.` })
  }
  if (isMap(s.type) && siteState(s, dataOf(s)) === 'here') {
    const spots = s.type !== 'region-map' && s.type !== 'route-map' && positions(dataOf(s).series)
    const { missing, base, spots: placed } = siteOf(s, dataOf(s)), label = labelOf(base), none = s.type === 'route-map' ? !placed?.length : missing.length === d.cats.length
    if (spots) {
      const bad = d.cats.filter((_, i) => { const lat = spots.lat.values[i], lon = spots.lon.values[i]; return lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180 })
      if (bad.length) out.push({ id: 'locations', part: 'marks', serious: true, text: `${bad[0]}${bad.length > 1 ? ` and ${bad.length - 1} more have` : ' has'} no usable latitude and longitude.` })
    } else if (none) out.push({ id: 'locations', part: 'marks', serious: true, text: 'No row names a place on this map. Use countries, regions of a country, cities, Spanish municipalities, or columns named Latitude and Longitude.', fix: { label: 'Use bars', apply: as('bar') } })
    else if (missing.length) out.push({ id: 'locations', part: 'marks', serious: true, text: `${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ` and ${missing.length - 3} more are` : missing.length > 1 ? ' are' : ' is'} ${placed ? 'not a place we know. Write the country after the name, as in “Valencia, Spain”, or add columns named Latitude and Longitude.' : `unknown or repeated on the map of ${label}.`}` })
    const odd = placed && !spots ? doubtful([...new Set(s.type === 'route-map' ? placed.map((p) => p.name) : d.cats.map(bare))]).filter((c) => !s.map.sure.split('|').includes(c.name)) : []
    if (odd.length) out.push({ id: 'which', part: 'marks', serious: true, text: `${odd.slice(0, 3).map((c) => `${c.name} is placed in ${c.where}`).join(', ')}${odd.length > 3 ? `, and ${odd.length - 3} more could be elsewhere` : ''}. ${odd[0].other ? `Another ${odd[0].name} is in ${odd[0].other}. To choose it, write “${odd[0].name}, ${odd[0].other}”` : 'If you mean another one, add columns named Latitude and Longitude'}.`, dismiss: { label: 'That is right', apply: (c) => ({ ...c, map: { ...c.map, sure: [c.map.sure, ...odd.map((x) => x.name)].filter(Boolean).join('|') } }) } })
    if (s.type === 'symbol-map' && d.series[0].values.some(v => v !== null && v < 0))
      out.push({ id: 'negative-area', part: 'marks', serious: true, text: 'Negative values have no circle area. Use a region map to include them.', fix: { label: 'Use region map', apply: as('region-map') } })
  }
  const { names } = entities(s, d)
  const values = d.series.flatMap((x) => x.values)
  const ordered = inOrder(d.cats)

  const vague = s.mark === 'auto' || s.unsure ? unclear(s.table, s.calcs.map((c) => c.name)) : null
  if (vague) {
    // The same digits with the other mark, and which of the two is in thousands.
    const dot = vague.includes('.'), other = dot ? vague.replace('.', ',') : vague.replace(',', '.'), whole = dot ? ',' : '.', part = dot ? '.' : ','
    const as = (mark: '.' | ',') => (c: Spec): Spec => ({ ...c, unsure: undefined, mark, ...(mark === whole && { format: { ...c.format, locale: dot ? 'es-ES' : 'en-US' } }) })
    out.push(s.mark === whole
      ? { id: 'mark', part: 'marks', serious: true, text: `${vague} is read as ${other}, in thousands. Is it a decimal?`, fix: { label: 'Read as a decimal', apply: as(part) }, dismiss: { label: 'Thousands is right', apply: as(whole) } }
      : { id: 'mark', part: 'marks', serious: true, text: `${vague} is read as a decimal. Is it ${other}, in thousands?`, fix: { label: 'Read as thousands', apply: as(whole) }, dismiss: { label: 'Decimal is right', apply: as(part) } })
  }

  if (s.claim && s.claim.text === s.title && s.title) {
    const now = findings({ ...s, type: s.claim.type })
    if (!now.some((f) => f.text === s.title)) out.push({ id: 'claim', part: 'title', serious: true, text: 'The title was taken from the data, and the data no longer says so.', fix: now.length ? { label: `Use “${now[0].text}”`, apply: (c) => ({ ...c, title: now[0].text, claim: { text: now[0].text, type: s.claim!.type } }) } : { label: 'Remove the title', apply: (c) => ({ ...c, title: '' }) }, dismiss: { label: 'Keep it', apply: (c) => ({ ...c, claim: undefined }) } })
  }

  if (s.cut > 0) {
    const n = (v: number) => v.toLocaleString('en-US'), kept = s.table.length - 1
    out.push({ id: 'cut', part: 'marks', serious: true, text: `Only the first ${n(kept)} of ${n(kept + s.cut)} rows are in this chart.`, dismiss: { label: 'That is fine', apply: (c) => ({ ...c, cut: 0 }) } })
  }

  const odd = unread(s)
  if (odd.length)
    out.push({ id: 'unread', part: 'marks', serious: true, text: `“${odd[0].trim()}” ${odd.length > 1 ? `and ${odd.length - 1} more ${odd.length === 2 ? 'cell' : 'cells'} are` : 'is'} not a number, so the chart leaves ${odd.length > 1 ? 'them' : 'it'} out.`, go: { label: 'Go to the cell', cell: true } })

  const lostColumn = skipped(s)
  if (lostColumn)
    out.push({ id: 'skipped', part: 'marks', serious: true, text: `${lostColumn.name} is left out. “${lostColumn.cell}” is not a number.`, go: { label: 'Open the data', cell: true } })

  const slashed = s.table.slice(1).map((r) => r[0] ?? '').filter((c) => c.trim())
  if (isTime(slashed) && !dayOrder(slashed).sure) {
    const { dayFirst } = dayOrder(slashed), example = slashed.find((c) => { const [a, b] = c.split(/[-/]/); return +a !== +b })!, say = (first: boolean) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(plainDates([example], first)[0]))
    const as = (first: boolean) => (c: Spec): Spec => ({ ...c, table: [c.table[0], ...c.table.slice(1).map((r) => [plainDates([r[0]], first)[0], ...r.slice(1)])] })
    out.push({ id: 'dates', part: 'marks', serious: true, text: `“${example}” is read as ${say(dayFirst)}. Is it ${say(!dayFirst)}?`, fix: { label: `Read as ${say(!dayFirst)}`, apply: as(!dayFirst) }, dismiss: { label: `${say(dayFirst)} is right`, apply: as(dayFirst) } })
  }

  if (isLine(s.type) && d.cats.length === 1)
    out.push({ id: 'single', part: 'marks', serious: true, text: 'One row is a single moment, which a line cannot show.', fix: { label: 'Use columns', apply: as('column') } })

  const lost = s.type === 'scatter' && d.series.length > 1 ? d.cats.filter((_, k) => d.series[0].values[k] === null || d.series[1].values[k] === null).length : 0
  if (lost)
    out.push({ id: 'lost', part: 'marks', serious: true, text: `${lost} of ${d.cats.length} rows ${lost === 1 ? 'is' : 'are'} not drawn. A dot needs both ${d.series[0].name} and ${d.series[1].name}.` })

  const spots = { made: null as ReturnType<typeof spotsOf> | null }, places = () => (spots.made ??= spotsOf(s))
  const both = isBar(s.type) || isLine(s.type) || s.type === 'dots' || s.type === 'butterfly' || (s.type === 'strip' && !s.marks.group) || (s.type === 'heatmap' && !s.marks.each)
  const apart = both && !(s.panels && s.free && canSplit(s.type)) && s.values.scale !== 'log' ? unlike(d) : null
  // The one that stands apart from all the others is the one to leave out.
  const far = outlier(d.series) ?? apart?.[0] ?? ''
  if (apart)
    out.push({ id: 'unlike', part: 'marks', serious: isStacked(s.type), text: `${apart[0]} is so much larger than ${apart[1]} that one axis cannot show both.`, ...(s.type === 'heatmap' ? { fix: { label: 'Shade each column on its own', apply: as('heatmap', { each: true }) } } : s.panels ? { fix: { label: 'Give each panel its scale', apply: (c: Spec) => ({ ...c, free: true }) } } : d.cats.length > 2 && !isTime(d.cats) ? { fix: { label: 'Use a scatter', apply: as('scatter') } } : d.series.length > 1 && { fix: { label: `Hide ${far}`, apply: (c: Spec) => ({ ...c, series: { ...c.series, [far]: { ...c.series[far], hidden: true } } }) } }) })

  const none = (list: (number | null)[]) => list.some((v) => v !== null && v <= 0)
  if (s.type === 'line' ? s.values.scale === 'log' && none(values)
    : s.type === 'scatter' && ((s.values.scale === 'log' && none((d.series[1] ?? d.series[0]).values)) || (s.labels.scale === 'log' && none(d.series[0].values))))
    out.push({ id: 'log', part: 'values', serious: true, text: 'Zero and negative values have no place on a scale of powers of ten, so an even scale is used.', fix: { label: 'Use an even scale', apply: (c) => ({ ...c, values: { ...c.values, scale: 'linear' }, labels: { ...c.labels, scale: 'linear' } }) } })

  if (isBar(s.type) && !isStacked(s.type) && !s.panels && d.series.length > 7)
    out.push({ id: 'thin', part: 'marks', text: `${d.series.length} bars beside each other are too thin to compare.`, fix: { label: 'Give each its own panel', apply: (c) => ({ ...c, panels: true }) } })

  if (isBar(s.type) && (axisEnds(s, reach(s, d)).min ?? 0) > 0)
    out.push({ id: 'zero', part: 'values', serious: true, text: 'Bars that do not start at zero exaggerate differences.', fix: { label: 'Start at zero', apply: (c) => ({ ...c, values: { ...c.values, min: '' } }) } })

  if (isShare(s.type) && d.series.length === 1)
    out.push({ id: 'full', part: 'marks', serious: true, text: 'With one column, every bar is 100%.', fix: { label: s.type === 'bar-share' ? 'Use bars' : 'Use columns', apply: as(s.type === 'bar-share' ? 'bar' : 'column') } })

  const sums = isStacked(s.type) ? totalColumn({ ...d, series: d.series }) : null
  if (sums)
    out.push({ id: 'sums', part: 'series', serious: true, text: `${sums} is the sum of the other columns, so everything counts twice.`, fix: { label: `Hide ${sums}`, apply: (c) => ({ ...c, series: { ...c.series, [sums]: { ...c.series[sums], hidden: true } } }) } })
  if (s.type === 'column-waterfall' && s.marks.sums) {
    const stands = closes(d.series[0]?.values ?? []).flatMap((x, i) => (x && !TOTAL.test(d.cats[i]) ? [bare(d.cats[i])] : []))
    if (stands.length) out.push({ id: 'closing', part: 'marks', text: `${stands.slice(0, 2).join(' and ')}${stands.length > 2 ? ` and ${stands.length - 2} more` : ''} ${stands.length > 1 ? 'are' : 'is'} what the rows above add up to, so ${stands.length > 1 ? 'they are drawn as totals' : 'it is drawn as a total'}.`, fix: { label: stands.length > 1 ? 'They are more steps' : 'It is one more step', apply: (c) => ({ ...c, marks: { ...c.marks, sums: false } }) } })
  }
  if ((isBar(s.type) && s.type !== 'column-waterfall') || s.type === 'dots' || s.type === 'histogram' || s.type === 'strip' || s.type === 'scatter' || isMap(s.type))
    if (totalRow(dataOf(s)) !== null) out.push({ id: 'last', part: 'marks', text: `${dataOf(s).cats[totalRow(dataOf(s))!]} is the sum of the other rows and dwarfs them.`, fix: { label: 'Remove that row', apply: (c) => { const name = dataOf(c).cats[totalRow(dataOf(c)) ?? -1], rows = c.table.findIndex((r, i) => i > 0 && (r[0] ?? '').trim() === name); return { ...c, table: c.table.filter((_, i) => i !== rows) } } } })

  // Lines through the same date twice jump up and down between things that are not the same.
  const twice = isLine(s.type) && new Set(d.cats.map(bare)).size < d.cats.length, long = twice ? spread(s.table) : null
  if (twice)
    out.push({ id: 'twice', part: 'marks', serious: true, text: 'Some labels come up more than once, so the line jumps between them.', ...(long && { fix: { label: `Draw a line for each ${long.by}`, apply: (c: Spec) => ({ ...c, table: long.table }) } }) })

  // Lengths, weights and prices cannot share an axis.
  const units = isMap(s.type) || isSingle(s.type) || s.type === 'scatter' || s.type === 'table' || (s.panels && s.free && canSplit(s.type)) || (s.type === 'heatmap' && s.marks.each) ? [] : unitsOf(s, d.series.filter(x => x.col > 0).map((x) => x.name))
  if (units.length > 1)
    out.push({ id: 'units', part: 'marks', serious: true, text: `${units[0].name} is in ${units[0].unit} and ${units[1].name} in ${units[1].unit}, so one axis cannot compare them.`, fix: canSplit(s.type) && !isStacked(s.type) ? { label: 'Give each panel its scale', apply: (c) => ({ ...c, panels: true, free: true }) } : s.type === 'heatmap' ? { label: 'Shade each column on its own', apply: as('heatmap', { each: true }) } : isStacked(s.type) ? { label: 'Use panels', apply: (c) => ({ ...c, type: s.type.startsWith('bar') ? 'bar' : s.type.startsWith('area') ? 'line' : 'column', panels: true, free: true }) } : { label: 'Use a table', apply: as('table') } })
  // Answers of which people could give several are no parts of a hundred.
  const percents = isStacked(s.type) && d.series.length > 1 && d.series.every((x) => /%|percent/i.test(headingUnit(x.name) || unitOf(s, x.name)?.suffix || readUnit(s.table).suffix || s.format.suffix))
  const off = percents ? d.cats.map((c, i) => ({ c, sum: d.series.reduce((a, x) => a + Math.abs(x.values[i] ?? 0), 0) })).find(({ sum }) => sum > 103 || (isShare(s.type) && sum > 0 && sum < 97)) : undefined
  if (off)
    out.push({ id: 'hundred', part: 'marks', serious: true, text: `The percentages of ${bare(off.c)} add up to ${Math.round(off.sum)}%, not 100%, so ${isShare(s.type) ? 'the bars show other numbers than your table' : 'they are not parts of one whole'}.`, fix: { label: 'Put them side by side', apply: (c) => ({ ...c, type: c.type === 'area-stacked' ? 'line' : (c.type.replace(/-(stacked|share)$/, '') as Spec['type']) }) } })
  const above = isParts(s.type) ? parentRow(d) : null
  if (above) {
    const name = (i: number) => bare(d.cats[i]), parts = above.parts.map(name)
    out.push({ id: 'parent', part: 'marks', serious: true, text: `${name(above.row)} is as large as ${parts.slice(0, 3).join(', ')}${parts.length > 3 ? ` and ${parts.length - 3} more` : ''} together. If it is their total, they count twice.`, fix: { label: 'Keep only those parts', apply: (c) => { const all = dataOf(c).cats, keep = new Set(above.parts.map((i) => d.cats[i])); let row = -1; return { ...c, table: c.table.filter((r, i) => !i || !r.some((x) => x.trim()) || keep.has(all[++row])) } } } })
  }
  const over = isParts(s.type) && !above ? holder(s) : null
  if (over !== null && d.cats.some((c) => bare(c) === over))
    out.push({ id: 'parent', part: 'marks', serious: true, text: `${over} seems to hold other rows, so its parts count twice in the whole.`, fix: { label: 'Use bars', apply: as('bar', { sort: 'desc' }) }, dismiss: { label: `Leave out ${over}`, apply: (c) => ({ ...c, table: c.table.filter((r, i) => !i || (r[0] ?? '').trim() !== over) }) } })
  const low = isStacked(s.type) ? interval(d) : null
  if (low)
    out.push({ id: 'range', part: 'marks', serious: true, text: `${low.low} and ${low.high} are the ends of a range, not parts to add up.`, fix: { label: 'Use bars', apply: as('bar') } })
  if (isParts(s.type) && isRate(s, d.series[0]))
    out.push({ id: 'rates', part: 'marks', serious: true, text: `${d.series[0].name} does not add up to a whole, so shares of it mean nothing.`, fix: { label: 'Use bars', apply: as('bar', { sort: 'desc' }) } })
  // A note about a value that is gone is not drawn.
  const adrift = s.notes.find((n) => n.on && n.text.trim() && !spotOf(places(), n.on))
  if (adrift)
    out.push({ id: 'adrift', part: 'notes', serious: true, text: `The note “${adrift.text.slice(0, 40)}” points at ${adrift.on!.row}, which the chart does not show. The note is hidden.`, fix: { label: 'Remove the note', apply: (c) => ({ ...c, notes: c.notes.filter((n) => n.id !== adrift.id) }) }, dismiss: { label: 'Show it without a tie', apply: (c) => ({ ...c, notes: c.notes.map((n) => (n.id === adrift.id ? { ...n, on: null } : n)) }) } })

  const slices = isParts(s.type), under = slices ? d.cats.filter((_, i) => (d.series[0].values[i] ?? 0) < 0).map(bare) : []
  if (slices || s.type === 'butterfly' ? (slices ? d.series[0].values : values).some((v) => (v ?? 0) < 0) : isShare(s.type) && values.some((v) => (v ?? 0) < 0))
    out.push({ id: 'negative', part: 'marks', serious: true, text: slices ? `${under.length > 1 ? `${under.length} rows are` : `${under[0]} is`} below zero and left out, so the rest looks like the whole.` : s.type === 'butterfly' ? 'Negative values are left out, this chart cannot show them.' : 'Negative values do not add up in a parts-of-a-whole chart.', fix: { label: 'Use columns', apply: as('column') } })

  const turns = s.type === 'area-stacked' ? d.series.find((x) => x.values.some((v) => (v ?? 0) > 0) && x.values.some((v) => (v ?? 0) < 0)) : undefined
  if (turns)
    out.push({ id: 'turns', part: 'marks', serious: true, text: `${turns.name} goes above and below zero, so its layer is wrong between the dates.`, fix: { label: 'Use stacked columns', apply: as('column-stacked') } })

  if ((isStacked(s.type) && values.includes(null)) || (slices && d.series[0].values.includes(null)))
    out.push({ id: 'missing', part: 'marks', serious: true, text: isShare(s.type) ? 'Some values are missing, so the shares of the others look larger than they are.' : s.type === 'area-stacked' ? 'Some values are missing, so the stack stops there or looks smaller than it is.' : 'Some values are missing, so the total looks smaller than it is.' })

  const total = dataOf(s).series.length
  if (isSingle(s.type) && !isMap(s.type) && total > 1)
    out.push({ id: 'first', part: 'marks', serious: true, text: `Only ${d.series[0].name} is shown. This chart has room for one column.`, fix: slices ? { label: 'Use share bars', apply: as('bar-share') } : { label: 'Use columns', apply: as('column') } })
  if (s.type === 'butterfly' && total !== 2)
    out.push({ id: 'two', part: 'marks', serious: true, text: total > 2 ? `Only ${d.series.map((x) => x.name).join(' and ')} are shown. This chart has two sides.` : 'This chart compares two columns, and the table has one.', fix: { label: 'Use bars', apply: as('bar') } })

  const sum = d.series[0].values.reduce<number>((a, v) => a + Math.max(0, v ?? 0), 0), specks = s.type === 'treemap' ? d.cats.filter((_, k) => { const v = d.series[0].values[k] ?? 0; return v > 0 && v < sum * 0.0005 }) : []
  if (specks.length)
    out.push({ id: 'specks', part: 'marks', text: `${specks.length > 1 ? `${specks[0]} and ${specks.length - 1} more are` : `${specks[0]} is`} too small to see.`, fix: { label: 'Use sorted bars', apply: as('bar', { sort: 'desc' }) } })

  if (s.type === 'slope' && isAcross(s.table))
    out.push({ id: 'ends', part: 'marks', serious: true, text: `Each line is a year and runs from ${bare(d.cats[0])} to ${bare(d.cats.at(-1)!)}.`, fix: { label: 'Turn the table', apply: (c) => ({ ...c, table: transpose(c.table) }) } })
  else if (s.type === 'slope' && dataOf(s).cats.length > 2)
    out.push({ id: 'ends', part: 'marks', text: `Only ${d.cats[0]} and ${d.cats.at(-1)} are shown.`, fix: { label: 'Use lines', apply: as('line') } })

  if (s.type === 'scatter' && total !== 2 && !(total === 3 && s.marks.size))
    out.push({ id: 'pair', part: 'marks', serious: true, ...(total < 2 ? { text: `A scatter compares two columns of numbers, and the table has one.`, fix: { label: 'Use bars', apply: as('bar') } }
      : { text: `Only ${d.series[0].name} and ${d.series[1].name}${s.marks.size ? `, with ${s.marks.size} as size,` : ''} are shown. A scatter has room for two columns${s.marks.size ? ' and a size' : ''}.`, ...(!s.marks.size && { fix: { label: `Show ${d.series[2].name} as size`, apply: as('scatter', { size: d.series[2].name }) } }) }) })

  if (s.type === 'calendar') {
    const when = daysOf(d.cats), days = when && new Set(when).size
    if (!when) out.push({ id: 'dates', part: 'marks', serious: true, text: 'A calendar needs a day with its year in every row, such as 2025-03-09.', fix: { label: 'Use columns', apply: as('column') } })
    else if (days! < when.length) out.push({ id: 'twice', part: 'marks', serious: true, text: `${when.length - days!} ${when.length - days! > 1 ? 'rows share' : 'row shares'} a day with another row. Only the last one of each day is shown.`, fix: { label: 'Use lines', apply: as('line') } })
    else if (days! * 5 < Math.max(...when) - Math.min(...when)) out.push({ id: 'sparse', part: 'marks', serious: true, text: 'Most days have no number. A calendar suits numbers for every day.', fix: { label: 'Use lines', apply: as('line') } })
  }
  if (s.type === 'strip' && s.marks.group && total > 1)
    out.push({ id: 'first', part: 'marks', serious: true, text: `Only ${d.series[0].name} is shown, with a row for each ${s.marks.group}.`, fix: { label: 'Show every column', apply: as('strip', { group: '' }) } })

  // A column of words with a few kinds says something the chart does not show yet.
  const kinds = wordColumns(s).find((x) => !(s.type === 'route-map' && x.name === toColumn(s)?.name) && x.distinct.length > 1 && x.distinct.length <= 8 && x.distinct.length <= d.cats.length / 2)
  if (kinds && !s.marks.group && !s.marks.tint && (s.type === 'scatter' || isMap(s.type) || (s.type === 'strip' && total === 1) || (isFlat(s.type) && !s.panels)))
    out.push({ id: 'kinds', part: 'marks', text: `${kinds.name} sorts the rows into ${kinds.distinct.length} kinds, which the chart does not show.`, fix: s.type === 'scatter' || isMap(s.type) ? { label: `Color by ${kinds.name}`, apply: as(s.type, { tint: kinds.name }) } : { label: `Group by ${kinds.name}`, apply: (c) => ({ ...c, marks: { ...c.marks, group: kinds.name } }) } })

  if (s.type.startsWith('column') && d.cats.some((c) => c.length > 14) && d.cats.length > 5)
    out.push({ id: 'long', part: 'labels', text: 'These labels are long. They read better beside horizontal bars.', fix: { label: 'Use bars', apply: (c) => ({ ...c, type: c.type.replace('column', 'bar') as Spec['type'] }) } })

  const higher = Math.ceil((s.height + d.cats.length * s.style.textSize * 1.6 - (s.height - 130)) / 10) * 10
  if ((s.type === 'donut' || s.type === 'waffle') && d.cats.length > 6)
    out.push({ id: 'slices', part: 'marks', text: `${d.cats.length} parts are hard to compare. Sorted bars show the ranking.`, fix: { label: 'Use sorted bars', apply: as('bar', { sort: 'desc' }) } })
  else if (s.type === 'table' && d.cats.length * s.style.textSize * 1.6 > s.height - 130) {
    const tall = Math.ceil((d.cats.length * s.style.textSize * 1.8 + 190) / 10) * 10
    out.push({ id: 'rows', part: 'marks', text: `${d.cats.length} rows are more than fit.`, fix: tall <= SIZE.height[1] ? { label: 'Make the sheet taller', apply: (c) => ({ ...c, height: tall }) } : { label: 'Show the 15 largest', apply: (c) => ({ ...c, marks: { ...c.marks, sort: 'desc', limit: 15 } }) } })
  }
  else if ((isFlat(s.type) || s.type === 'butterfly' || s.type === 'heatmap') && d.cats.length * s.style.textSize * 1.3 > s.height - 100)
    out.push({ id: 'rows', part: 'marks', text: `${d.cats.length} rows are more than fit, so some names are left out.`, fix: higher <= SIZE.height[1] ? { label: 'Make the sheet taller', apply: (c) => ({ ...c, height: higher }) } : { label: 'Show the 15 largest', apply: (c) => ({ ...c, marks: { ...c.marks, sort: 'desc', limit: 15 } }) } })
  else if (isBar(s.type) && s.type !== 'column-waterfall' && s.marks.sort === 'none' && !ordered && d.series.length === 1 && d.cats.length > 4)
    out.push({ id: 'order', part: 'marks', text: 'Sorted by size, the ranking is easier to see.', fix: { label: 'Largest first', apply: (c) => ({ ...c, marks: { ...c.marks, sort: 'desc' } }) } })

  const beyond = s.type === 'table' ? MORE.exec(render(s))?.[1] : undefined
  if (beyond) {
    const width = Array.from({ length: Math.max(0, Math.floor((SIZE.width[1] - s.width) / 80)) }, (_, i) => s.width + 80 * (i + 1)).find((width) => !MORE.test(render({ ...s, width })))
    out.push({ id: 'columns', part: 'marks', serious: true, text: `${beyond} ${beyond === '1' ? 'column does' : 'columns do'} not fit.`, fix: width ? { label: 'Make the sheet wider', apply: (c) => ({ ...c, width }) } : { label: 'Use a heatmap', apply: as('heatmap') } })
  }

  if ((s.type === 'line' || s.type.startsWith('area')) && !ordered && d.cats.length > 2)
    out.push({ id: 'sequence', part: 'marks', text: 'Lines suggest one label leads to the next. Bars suit separate things.', fix: { label: 'Use bars', apply: as('bar') } })

  if ((s.type === 'line' || s.type === 'area') && d.series.length > 6 && !s.highlight.length && !s.panels)
    out.push({ id: 'spaghetti', part: 'series', text: `${d.series.length} lines compete for attention.`, fix: d.series.length <= 12
      ? { label: 'Give each its own panel', apply: (c) => ({ ...c, panels: true }) }
      : { label: `Emphasize ${d.series[0].name}`, apply: (c) => ({ ...c, highlight: [d.series[0].name] }) } })

  if (!s.format.compact && !isShare(s.type) && s.type !== 'calendar' && values.some((v) => Math.abs(v ?? 0) >= 1e7))
    out.push({ id: 'long-numbers', part: 'format', text: 'Numbers this long are hard to compare.', fix: { label: 'Shorten them', apply: (c) => ({ ...c, format: { ...c.format, compact: true } }) } })
  if (contrast(s.style.text, s.style.background) < 4.5 || contrast(s.style.muted, s.style.background) < 4.5)
    out.push({ id: 'text', part: 'chart', text: 'Some text is hard to read on this background.' })

  // A donut draws the largest eleven by name, and the rest as one grey slice.
  const seen = s.type === 'donut' && names.length > 12 ? [...names].sort((a, b) => (d.series[0].values[names.indexOf(b)] ?? 0) - (d.series[0].values[names.indexOf(a)] ?? 0)).slice(0, 11) : names
  const faint = isMap(s.type) ? [] : seen.filter((n) => (!s.highlight.length || s.highlight.includes(n)) && !s.series[n]?.hidden && contrast(colorOf(s, d, n), s.style.background) < 1.8)
  if (faint.length) out.push({ id: 'faint', part: 'series', text: `${faint[0]} is hard to see on this background.` })

  const texts = [s.title, s.description, ...s.notes.map((n) => n.text)].join('\n'), pale = s.words.find((x) => x.color && !x.mark && contrast(x.color, s.style.background) < 3 && isUsed(texts, x))
  if (pale) out.push({ id: 'words', part: 'title', text: `“${pale.text}” is hard to read in its color.`, fix: { label: 'Highlight it instead', apply: (c) => ({ ...c, words: c.words.map((x) => (x.text === pale.text ? { ...x, mark: true } : x)) }) } })
  if (!s.title) out.push({ id: 'title', part: 'title', text: 'Add a title that says what the chart shows.', go: { label: 'Write a title', setting: 'title.title' } })
  if (!s.source || isFootnote(s.source)) out.push({ id: 'source', part: 'source', text: 'Add a source so readers can trust the numbers.', go: { label: 'Add a source', setting: 'source.source' } })
  if (!s.alt) out.push({ id: 'alt', part: 'source', text: 'Add alt text for screen reader users.', go: { label: 'Write alt text', setting: 'source.alt' } })
  return out
}
