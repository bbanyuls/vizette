import { scaleLinear, scaleLog } from 'd3-scale'
import { arc, area, curveLinear, curveMonotoneX, curveStep, line } from 'd3-shape'
import { mix, onColor } from './color'
import { bare, calendar, isFootnote, closesMonths, decimalMark, dataOf, isTime, timesOf, wordColumns, momentIn, isYears, sayCats, writeDates, toNumber, type Data, unitOf, headingUnit, unlike } from './data'
import { bump, butterfly, heatmap, histogram, percent, published, treemap, waffle, type Kit } from './more'
import { isPlain, teller } from './told'
import { baseOf, geographic, regionColor, emptyColor, hasGaps, marker, markerOf, sidesOf } from './maps'
import { isPosition, placeName } from './places'
import { days, strip, table } from './rows'
import { flag, hasFlag } from './flags'
import { runs } from './words'
import { isMap, canSort, canSplit, hasBands, hasFills, hasLines, hasOverlays, hasPoints, hasTint, isBar, isFlat, isLine, isParts, isShare, isSingle, isStacked, type Note, type Spec, type Style } from './types'

interface Options {
  /** Marks only, for the chart type picker. */
  thumb?: boolean
  /** Leaves the background out, for pictures that go on top of something. */
  bare?: boolean
  /** Adds invisible hit areas and part markers for the editor. */
  edit?: boolean
  /** Lists notes under the chart, for sheets too narrow to point with them. */
  listed?: boolean
  /** Adds the values readers see when they hover, for published pages. */
  tips?: boolean
  width?: number
  height?: number
  /** Filled with where every value is drawn, by `spotKey`. */
  spots?: Spots
  /** Filled with the targets that can be moved: which way, where they are, and the value at another place. */
  holds?: Map<string, Hold>
}
export interface Hold { side: 'x' | 'y'; at: number; value: (at: number) => number }
export type Spots = Map<string, [number, number]>
export type Box = [left: number, top: number, right: number, bottom: number]
/** From the side of the words that faces the point, to the point: where an arrow starts and what it bends around. Null when the words cover the point. */
export function arrowWay([l, t, r, b]: Box, [x, y]: [number, number], bend: boolean) {
  if (x > l && x < r && y > t && y < b) return null
  const side = x > r ? x - r : x < l ? l - x : 0, over = y > b ? y - b : y < t ? t - y : 0
  const [x0, y0] = side >= over ? [x > r ? r : l, (t + b) / 2] : [(l + r) / 2, y > b ? b : t], k = bend ? 0.22 * (x < x0 === y < y0 ? 1 : -1) : 0
  return { x0, y0, cx: (x0 + x) / 2 - (y - y0) * k, cy: (y0 + y) / 2 + (x - x0) * k }
}
export const spotKey = (row: string, col: string) => row + '\0' + col
/** Where a value is drawn. A place without a column stands for its whole row, and never for another column. */
export function spotOf(spots: Spots, on: { row: string; col: string }): [number, number] | undefined {
  return spots.get(spotKey(on.row, on.col)) ?? spots.get(spotKey(on.row, '')) ?? (on.col ? undefined : [...spots].find(([key]) => key.startsWith(on.row + '\0'))?.[1])
}
/** Where every value of a chart is drawn. */
export function spotsOf(s: Spec): Spots { const spots: Spots = new Map(); render(s, { spots }); return spots }
/** A tied note with its places brought up to date, ready to be moved by hand. */
export function settled(n: Note, spots: Spots, s: Pick<Spec, 'width' | 'height'>): Note {
  const spot = n.on && spotOf(spots, n.on)
  if (!spot || !n.to) return n
  const x = spot[0] / s.width, y = spot[1] / s.height
  return { ...n, x: n.x + x - n.to.x, y: n.y + y - n.to.y, to: { ...n.to, x, y } }
}

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

let ctx: CanvasRenderingContext2D | null | undefined
function measure(text: string, size: number, weight: number, font: string) {
  if (ctx === undefined) ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
  if (!ctx) return text.length * size * 0.55
  ctx.font = `${weight} ${size}px "${font}", sans-serif`
  return ctx.measureText(text).width
}

/** `years` are written without a comma. */
type Format = Spec['format'] & { years?: boolean }
const numbers = (f: Format, o: Intl.NumberFormatOptions) => {
  const n = new Intl.NumberFormat(f.locale, { useGrouping: (f.years ? false : 'always') as never, ...o })
  // What rounds to nothing is not below nothing.
  // Three hundred zeros have no room beside any bar.
  const vast = new Intl.NumberFormat(f.locale, { notation: 'scientific', maximumFractionDigits: 2 })
  return (v: number) => { const t = (Math.abs(v) < 1e18 ? n : vast).format(Math.abs(v)); return (v < 0 && /[1-9١-٩۱-۹]/.test(t) ? '−' : '') + f.prefix + t + f.suffix }
}

export function formatter({ format: f }: { format: Format }, given: number[]) {
  // Only thousands and more are shortened. What is below them keeps the decimals that tell its values apart.
  const short = f.compact && f.decimals === 'auto', values = short ? given.filter((v) => Math.abs(v) < 1000) : given
  const top = Math.max(0, ...values.map(Math.abs))
  // Enough decimals for three figures of the largest value, and never fewer than two.
  const cap = top > 0 && top < 1 ? Math.min(12, 2 - Math.floor(Math.log10(top))) : 2
  const found = Math.max(0, ...values.map((v) => (v.toFixed(cap).replace(/\.?0+$/, '').split('.')[1] ?? '').length))
  const auto = f.decimals === 'auto', cents = found === 1 && /[€$£¥]/.test(f.prefix + f.suffix)
  // Beside tens of thousands a decimal is noise.
  const digits = auto ? (top >= (cents ? 1e5 : 1e4) ? 0 : cents ? 2 : found) : Number(f.decimals)
  const full = numbers(f, { minimumFractionDigits: digits, maximumFractionDigits: digits }), brief = f.compact ? numbers(f, { notation: 'compact', maximumFractionDigits: auto ? 1 : digits }) : full
  const usual = (v: number) => (short && Math.abs(v) < 1000 ? full : brief)(v)
  const tiny = numbers(f, { maximumSignificantDigits: 3 })
  // A small value keeps three figures when rounding would change it by more than 3%, unless that rounding was asked for.
  const off = (v: number) => (f.compact && Math.abs(v) >= 1000 ? 0 : Math.abs(+v.toFixed(Math.min(digits, 20)) - v) / Math.abs(v))
  return (v: number) => (auto && (v === 0 ? digits > 2 : off(v) > 0.03) ? tiny : usual)(v)
}

/** Axis numbers take their decimals from the step, so no two ticks read the same and none says another number than where it stands. */
function tickFormatter(f: Format, ticks: number[]) {
  const span = Math.max(...ticks) - Math.min(...ticks) || Math.abs(ticks[0]) || 1
  const exact = (k: number) => f.decimals !== 'auto' || ticks.every((v) => { const unit = f.compact ? 10 ** (3 * Math.max(0, Math.floor(Math.log10(Math.abs(v) || 1) / 3))) : 1; return Math.abs(+(v / unit).toFixed(k) * unit - v) <= span * 0.005 })
  for (let k = f.decimals === 'auto' ? 0 : Number(f.decimals); ; k++) {
    const say = numbers(f, { ...(f.compact ? { notation: 'compact' } : { minimumFractionDigits: k }), maximumFractionDigits: k })
    if (k >= 12 || exact(k) && new Set(ticks.map(say)).size === ticks.length) return say
  }
}

/** Columns drawn as marks on the bars, not as bars. One column always stays. */
function plain<T extends { name: string }>(s: Spec, series: T[]): T[] {
  if (!hasOverlays(s.type) || !s.overlays.length) return series
  const used = new Set(s.overlays.flatMap((x) => [x.column, x.to])), left = series.filter((x) => !used.has(x.name))
  return left.length ? left : series
}

/** The column of words that colors rows, with its words in order of appearance. */
export function tinted(s: Spec): { name: string; of: Map<string, string>; words: string[] } | null {
  if (!hasTint(s.type) || (!s.marks.tint && (!isMap(s.type) || dataOf(s).series.length))) return null
  const words = wordColumns(s), col = words.find((x) => x.name === s.marks.tint) ?? (s.marks.tint || s.type === 'locator-map' || s.type === 'route-map' ? undefined : words[0])
  if (!col) return null
  // Maps side by side share the colors of all their words.
  const beside = s.panels ? sidesOf(s) : null
  return { name: col.name, of: col.of, words: beside?.words ? [...new Set([col, ...words.filter((x) => beside.names.includes(x.name))].flatMap((x) => x.distinct))] : col.distinct }
}
/** The color of one of those words. */
export const tintOf = (s: Spec, words: string[], word: string) => s.series[word]?.color ?? (word ? nth(s.style, words.indexOf(word)) : s.style.muted)
/** The column of words that puts rows under headings. */
const grouped = (s: Spec) => (s.marks.group && isFlat(s.type) && !s.panels ? wordColumns(s).find((x) => x.name === s.marks.group) ?? null : null)

/** Rows are the coloured things in single-series bars, scatters and donuts; columns elsewhere. */
export function entities(s: Spec, table: Data): { names: string[]; byRow: boolean } {
  const d = { cats: table.cats, series: plain(s, table.series) }
  const byRow = isParts(s.type) || isMap(s.type) || s.type === 'column-waterfall' || s.type === 'scatter' || s.type === 'strip' || (isBar(s.type) && !isStacked(s.type) && d.series.length === 1)
  return { names: byRow ? d.cats : d.series.map((x) => x.name), byRow }
}

/** Colours past the end of the palette are deeper, then paler, versions of it. */
function nth(st: Style, i: number) {
  if (i < 0) return st.muted
  const base = st.palette[i % st.palette.length], round = Math.floor(i / st.palette.length)
  return round === 0 ? base : mix(base, round % 2 ? st.text : st.background, Math.min(0.7, 0.4 + 0.1 * (round - 1)))
}

/** Waterfalls colour a fall apart from a rise. Other bars do so when asked. */
function sided(s: Spec, d: Data, name: string) {
  const at = d.cats.indexOf(name), falls = s.type === 'column-waterfall' || (s.marks.split && isBar(s.type))
  if (s.type === 'column-waterfall' && (at < 0 || (s.marks.sums && closes(d.series[0]?.values ?? [])[at]))) return mix(s.style.muted, s.style.background, 0.2)
  return s.style.palette[falls && (d.series[0]?.values[at] ?? 0) < 0 ? 1 : 0] ?? s.style.palette[0]
}

const NO_ANSWER = /^(don.?t know|no (answer|opinion|response)|not sure|unsure|n\/?a|ns\/?nc|no sabe.*|no contesta)$/i
const STRONG = /^(very|strongly|totally|completely|extremely|much|a lot|excellent|terrible|not at all|never|always|muy|totalmente|mucho|excelente|nada|nunca|siempre|très|tout à fait|pas du tout|jamais|toujours|sehr|stark|gar nicht|nie|immer|molto|muito)\b/i
/** Answers to a question run from one end to the other, so their colors do too, with grey in the middle. No answer stands beside the scale. */
function answerColor(st: Style, names: string[], name: string): string | null {
  if (NO_ANSWER.test(name)) return mix(st.muted, st.background, 0.05)
  const scale = names.filter((n) => !NO_ANSWER.test(n)), n = scale.length, i = scale.indexOf(name)
  if (n < 3 || n > 7 || st.palette.length < 2 || !STRONG.test(scale[0]) || !STRONG.test(scale[n - 1])) return null
  const mid = (n - 1) / 2, far = Math.abs(i - mid) / mid
  return far ? mix(st.palette[i < mid ? 0 : 1], st.background, 0.6 * (1 - far)) : mix(st.muted, st.background, 0.5)
}
export const isMuted = (s: Spec, names: string[], name: string) =>
  s.type !== 'region-map' && s.type !== 'symbol-map' && !s.highlight.includes(name) &&
  s.highlight.some(h => names.includes(h) && !s.series[h]?.hidden)

export function colorOf(s: Spec, d: Data, name: string): string {
  // An average has the color of what it is the average of.
  const derived = s.series[name]?.color ? undefined : d.series.find((x) => x.name === name && x.col < -1), source = derived && d.series.find((x) => x.col === -1 - derived.col)
  if (source) return colorOf(s, d, source.name)
  const { names, byRow } = entities(s, d)
  const tint = byRow ? tinted(s) : null
  const base = s.series[name]?.color ?? (tint ? tintOf(s, tint.words, tint.of.get(name) ?? '') : null)
    ?? (isMap(s.type) ? regionColor(s, d, name) : null)
    ?? (byRow || !isStacked(s.type) ? null : answerColor(s.style, names, name))
    ?? (byRow && !(isParts(s.type) && !(s.type === 'treemap' && names.length > 8)) ? sided(s, d, name) : nth(s.style, s.type === 'table' ? 0 : names.indexOf(name)))
  // Headings already tell the columns of a table apart, so they share one color.
  // Emphasis on names this chart type does not colour is kept, but has no effect.
  return !isMap(s.type) && isMuted(s, names, name) ? mix(s.style.muted, s.style.background, 0.55) : base
}

export const typedNumber = (raw: string) => toNumber(raw, decimalMark([raw]))

const limited = (s: Spec) => s.marks.limit > 0 && canSort(s.type)

/** The table without hidden series. Scatters and donuts colour rows, so nothing is hidden there. */
const visible = (s: Spec, table: Data): Data => {
  // A waterfall adds up its own total, and parts of a whole are the whole, so a total at the end of the table would count twice.
  const sum = totalRow(table), own = s.type === 'column-waterfall' && (!s.marks.sums || sum === table.cats.length - 1), d = (s.type === 'column-waterfall' || isParts(s.type)) && sum !== null && !own ? { cats: table.cats.filter((_, i) => i !== sum), series: table.series.map((x) => ({ ...x, values: x.values.filter((_, i) => i !== sum) })) } : table
  if (isMap(s.type)) {
    const sides = s.panels ? sidesOf(s) : null, every = sides && !sides.words ? d.series.filter((c) => sides.names.includes(c.name)) : []
    if (every.length > 1) return { cats: d.cats, series: every }
    const column = d.series.find((c) => c.name === s.map.value) ?? d.series.find((c) => !isPosition(c.name)) ?? d.series[0]
    // A map can show words alone, such as who won in each state.
    return { cats: d.cats, series: column ? [column] : wordColumns(s).length || s.type === 'locator-map' || s.type === 'route-map' ? [{ name: '', col: -1, values: d.cats.map(() => null) }] : [] }
  }
  return { cats: d.cats, series: plain(s, d.series).filter((x) => s.type === 'scatter' || isParts(s.type) || !s.series[x.name]?.hidden).slice(0, s.type === 'butterfly' ? 2 : isSingle(s.type) && s.type !== 'donut' ? 1 : undefined) }
}

export const TOTAL = /\b(total|totale|totaal|sum|summe|gesamt|suma|net|netto|result|resultado|saldo|balance)\b/i
/** All regions is one too, when it is the sum. */
const SUM = new RegExp(`${TOTAL.source}|^(all|overall|combined|todos|todas|alle)\\b`, 'i')
/** How far a total may be from the sum of its parts when each of them was rounded on its own, as in most published tables. Small counts are exact, so it stays under 5%. */
const rounding = (all: (number | null)[], parts: number) => Math.min((parts + 1) / 2, 1 + 0.6 * Math.sqrt(parts)) / 10 ** Math.max(0, ...all.map((v) => (/\.(\d+)$/.exec(String(v))?.[1] ?? '').length)) + 1e-9
/** A column called a total that is the sum of the ones before it, by name. */
export function totalColumn({ series }: Data): string | null {
  const last = series.at(-1), before = series.slice(0, -1)
  if (!last || before.length < 2 || !SUM.test(last.name)) return null
  const near = rounding(series.flatMap((x) => x.values), before.length), adds = last.values.map((v, i) => { const sum = before.reduce((a, x) => a + (x.values[i] ?? 0), 0); return Math.abs(sum - (v ?? 0)) <= Math.max(Math.min(near, Math.abs(sum) * 0.05), Math.abs(sum) * 1e-3) })
  // Where a part is missing or cannot be read, the total is larger than the rest, and the other rows decide. A row with a gap that adds up without it is as good as a full one.
  return adds.every((ok, i) => ok || before.some((x) => x.values[i] === null)) && adds.filter((ok, i) => ok && before.filter((x) => x.values[i] !== null).length > 1).length >= Math.min(2, adds.filter(Boolean).length) && adds.some(Boolean) ? last.name : null
}
/** The row that is called a total and is the sum of all others. */
export function totalRow({ cats, series: [first] }: Data): number | null {
  if (!first || cats.length < 3) return null
  const near = rounding(first.values, first.values.filter((v) => v !== null).length - 1), sum = first.values.reduce<number>((a, v) => a + (v ?? 0), 0), at = cats.findIndex((c, i) => SUM.test(c) && first.values[i] !== null && Math.abs(sum - 2 * first.values[i]!) <= Math.max(Math.min(near, Math.abs(sum) * 0.025), Math.abs(sum) * 2e-3))
  return at < 0 ? null : at
}

/**
 * A row that is as large as several others together, such as a country above its regions. Only numbers
 * exact enough to make chance unlikely count, because any few round numbers add up to another one.
 */
export function parentRow({ cats, series: [first] }: Data): { row: number; parts: number[] } | null {
  const rows = (first?.values ?? []).flatMap((v, i) => (v !== null && v > 0 ? [{ v, i }] : []))
  if (rows.length < 4 || rows.length > 400 || isTime(cats)) return null
  const deep = Math.max(...rows.map(({ v }) => (/\.(\d+)/.exec(String(v))?.[1] ?? '').length)), n = rows.map(({ v }) => Math.round(v * 10 ** Math.min(deep, 6)))
  let step = 1
  while (n.every((x) => x % (step * 10) === 0)) step *= 10
  const top = n.indexOf(Math.max(...n)), exact = n[top] / step, out = (parts: number[], row: number) => ({ row: rows[row].i, parts: parts.map((k) => rows[k].i) })
  // The rows right below it.
  for (let i = 0; i < n.length && n.length * 20 < exact; i++) for (let j = i + 1, sum = 0; j < n.length && sum <= n[i]; j++) { sum += n[j]; if (sum === n[i] && j > i + 1) return out(n.flatMap((_, k) => (k > i && k <= j ? [k] : [])), i) }
  // Or any of the others, for the largest row.
  const rest = n.map((_, k) => k).filter((k) => k !== top)
  if (rest.length > 14 || 2 ** rest.length * 10 > exact) return null
  for (let set = 3; set < 2 ** rest.length; set++) { const parts = rest.filter((_, k) => set & (1 << k)); if (parts.length > 1 && parts.reduce((a, k) => a + n[k], 0) === n[top]) return out(parts, top) }
  return null
}

const HOLDER = /^(world|global|all\b.*|.*\b(sub)?total|overall|everyone|european union.*|eu ?-?\d*|euro area.*|oecd.*|mundo|todos|resto|gesamt|insgesamt|ensemble)$/i, UK = /^(united kingdom|uk|great britain|gb)$/i, NATIONS = /^(england|scotland|wales|northern ireland|london)$/i
/** A row that by its name holds others of the table, such as World, a country beside its parts, or one followed by "of which". */
export function holder(s: Pick<Spec, 'table' | 'mark'>): string | null {
  const rows = s.table.slice(1).filter((r) => r.some((c) => c.trim())).map((r) => r[0] ?? ''), names = rows.map((r) => r.trim())
  if (rows.length < 3) return null
  const deep = rows.findIndex((r, i) => i > 0 && (/^(of which|including|thereof|davon|darunter|dont|de los cuales|de las cuales|di cui)\b/i.test(names[i]) || /^(\s{2,}|[-–•]\s)/.test(r)) && !/^(\s{2,}|[-–•]\s)/.test(rows[i - 1]))
  return names.find((n) => HOLDER.test(n)) ?? (names.some((n) => NATIONS.test(n)) ? names.find((n) => UK.test(n)) : undefined) ?? (deep > 0 ? names[deep - 1] : null)
}

/** Rows in the order they are drawn, without the ones that are left out. */
function rowOrder(s: Spec, d: Data): number[] {
  const order = d.cats.map((_, i) => i)
  // Lines run through time, so rows out of order are put in order.
  const when = isLine(s.type) || s.type === 'bump' ? timesOf(d.cats) : null
  if (when) order.sort((a, b) => when[a] - when[b])
  if (s.type === 'slope') return [...new Set([order[0], order[order.length - 1]])]
  if (s.marks.sort !== 'none' && (canSort(s.type) || s.type === 'donut') && d.series.length) {
    const key = (i: number) => isStacked(s.type) ? d.series.reduce((a, x) => a + (x.values[i] ?? 0), 0) : d.series[0].values[i] ?? -Infinity
    order.sort((a, b) => (s.marks.sort === 'desc' ? key(b) - key(a) : key(a) - key(b)))
  }
  const kept = limited(s) ? order.slice(0, s.marks.limit) : order, group = grouped(s)
  if (!group) return kept
  const heads = [...new Set(group.values)]
  return heads.flatMap((h) => kept.filter((i) => group.values[i] === h))
}

/** Calculated lines keep the source table intact. Negative indices identify derived fields. */
export function plotData(s: Spec): Data {
  const d = dataOf(s)
  if (s.type !== 'line' || s.panels || !d.series.some(x => s.series[x.name]?.moving)) return d
  const order = rowOrder(s, d)
  const names = new Set([...s.table[0], ...d.series.map(x => x.name)])
  const extra = d.series.flatMap(x => {
    const size = s.series[x.name]?.moving
    if (!size || s.series[x.name]?.hidden) return []
    const base = `${size}-point average` + (d.series.length > 1 ? ' · ' + x.name : '')
    let name = base
    for (let i = 2; names.has(name); i++) name = base + ' ' + i
    names.add(name)
    const values = x.values.map((): number | null => null)
    const window: number[] = []
    for (const i of order) {
      const v = x.values[i]
      if (v === null) { window.length = 0; continue }
      window.push(v)
      if (window.length > size) window.shift()
      if (window.length === size) values[i] = window.reduce((a, b) => a + b, 0) / size
    }
    return [{ name, col: -1 - x.col, values }]
  })
  return { ...d, series: [...d.series, ...extra] }
}

/** What the chart draws, for advice and settings that must agree with it. */
export function drawn(s: Spec): Data {
  const d = visible(s, plotData(s)), order = rowOrder(s, d)
  return { cats: order.map((i) => d.cats[i]), series: d.series.map((x) => ({ ...x, values: order.map((i) => x.values[i]) })) }
}

/** Where each bar of a waterfall starts and ends: every value picks up where the last one stopped. */
function walk(values: (number | null)[], sums: boolean): [number, number][] {
  let at = 0
  const closing = sums ? closes(values) : []
  return values.map((v, i) => { const from = closing[i] ? 0 : at; at = +(from + (v ?? 0)).toPrecision(14); return [from, at] })
}
/** The rows of a waterfall that say where it stands, such as a gross profit or a closing balance. They are what the rows above them add up to, whatever they are called. */
export function closes(values: (number | null)[]): boolean[] {
  let at = 0, steps = 0
  return values.map((v) => {
    if (v && steps > 1 && Math.abs(v - at) <= Math.abs(v) * 2e-3) { at = v; return true }
    if (v !== null) { at += v; steps++ }
    return false
  })
}

/** The average of some series over every row, also the rows that are left out. Stacks average their totals. */
function average(s: Spec, d: Data, names = d.series.map((x) => x.name)): number {
  const used = d.series.filter((x) => names.includes(x.name))
  const nums = isStacked(s.type) ? d.cats.flatMap((_, k) => { const row = used.flatMap((x) => x.values[k] ?? []); return row.length ? row.reduce((a, v) => a + v, 0) : [] })
    : used.flatMap((x) => x.values.filter((v): v is number => v !== null))
  return nums.reduce((a, v) => a + v, 0) / (nums.length || 1)
}

/** Every number the value axis has to reach: marks, stacks and target lines. `d` is what is drawn. */
export function reach(s: Spec, d: Data): number[] {
  const targets = targetsOf(s)
  if (s.type === 'line' && d.series.some((c) => s.series[c.name]?.columns)) targets.push(0)
  const more = hasOverlays(s.type) ? s.overlays.flatMap((x) => [x.column, x.to]) : hasFills(s.type) ? s.fills.flatMap((x) => [x.from, x.to]) : []
  if (more.length) targets.push(...dataOf(s).series.filter((x) => more.includes(x.name)).flatMap((x) => x.values.filter((v) => v !== null)))
  // The average counts rows that are not drawn, so it can lie beyond the ones that are.
  if (limited(s) && hasLines(s.type) && s.lines.some((x) => x.value === 'average')) {
    const all = visible(s, plotData(s))
    targets.push(average(s, all), ...(isStacked(s.type) ? [] : all.series.map((x) => average(s, all, [x.name]))))
  }
  if (s.type === 'column-waterfall') return [0, ...walk(d.series[0]?.values ?? [], s.marks.sums).flat()]
  if (s.type === 'scatter') return [...(d.series[1] ?? d.series[0])?.values ?? [], ...targets].filter((v) => v !== null)
  if (!isStacked(s.type)) return [...d.series.flatMap((x) => x.values), ...targets].filter((v) => v !== null)
  const sums = d.cats.flatMap((_, k) => [1, -1].map((sg) => d.series.reduce((a, x) => a + Math.max(0, (x.values[k] ?? 0) * sg), 0) * sg))
  return [...sums, ...targets]
}

const targetsOf = (s: Spec) => (hasLines(s.type) ? s.lines : []).flatMap((x) => typedNumber(x.value) ?? [])

/** Whether an axis can and should be drawn in powers of ten. It has no place for zero or less. */
export const canLog = (t: Spec['type']) => t === 'scatter' || t === 'line'
const logs = (s: Spec, values: number[]) => canLog(s.type) && s.values.scale === 'log' && values.length > 0 && Math.min(...values) > 0
/** A scatter's horizontal axis, seen as if it were the vertical one, so both follow the same rules. */
export const sideways = (s: Spec): Spec => ({ ...s, lines: [], values: { ...s.values, min: s.labels.min, max: s.labels.max, scale: s.labels.scale, ticks: 6 } })
/** Round numbers for an axis in powers of ten: 1, 2, 5, 10 where there is room, else only every power. */
function logTicks([lo, hi]: number[], most: number): number[] {
  const p = (steps: number[], every = 1) => Array.from({ length: Math.ceil(Math.log10(hi)) - Math.floor(Math.log10(lo)) + 1 }, (_, i) => Math.floor(Math.log10(lo)) + i)
    .filter((e) => e % every === 0).flatMap((e) => steps.map((n) => +(n * 10 ** e).toPrecision(12))).filter((t) => t >= lo * 0.999 && t <= hi * 1.001)
  return [p([1, 2, 5]), p([1, 3]), p([1]), p([1], 2), p([1], 3)].find((t) => t.length <= Math.max(2, most)) ?? [lo, hi]
}

/** The typed axis ends that can be used, and why the others cannot. An end may widen the axis but never hides data. */
export function axisEnds(s: Spec, values: number[]): { min?: number; max?: number; minError?: string; maxError?: string } {
  const lo = Math.min(...values), hi = Math.max(...values)
  const say = formatter(s, values)
  const read = (raw: string, bad: (n: number) => string | false) => {
    if (!raw.trim()) return {}
    const n = typedNumber(raw)
    if (n === null) return { error: 'Type a number' }
    const error = bad(n) || (logs(s, values) && n <= 0 && 'Not used, this scale has no zero')
    return error ? { error } : { n }
  }
  const a = read(s.values.min, (n) => n > lo && `Not used, it would hide ${say(lo)}`)
  const b = read(s.values.max, (n) => n < hi && `Not used, it would hide ${say(hi)}`)
  return { min: a.n, max: b.n, minError: a.error, maxError: b.error }
}

export function domain(s: Spec, values: number[]): [number, number] {
  let lo = Math.min(...values), hi = Math.max(...values)
  if (!Number.isFinite(lo)) return [0, 1]
  const ends = axisEnds(s, values)
  if (logs(s, values)) {
    const near = (n: number, way: 1 | -1) => { const p = 10 ** Math.floor(Math.log10(n)), steps = [1, 2, 5, 10].map((k) => +(k * p).toPrecision(12)); return way > 0 ? steps.find((x) => x >= n * 0.999) ?? n : steps.findLast((x) => x <= n * 1.001) ?? n }
    ;[lo, hi] = [ends.min ?? near(lo, -1), ends.max ?? near(hi, 1)]
    return hi > lo ? [lo, hi] : [lo, lo * 10]
  }
  if (isBar(s.type) || s.type.startsWith('area') || (s.type !== 'strip' && lo > 0 && lo < hi * 0.5)) { lo = Math.min(0, lo); hi = Math.max(0, hi) }
  if (lo === hi) { if (lo > 0) lo = 0; else hi = lo < 0 ? 0 : 1 }
  ;[lo, hi] = scaleLinear().domain([lo, hi]).nice(s.values.ticks).domain()
  // A sliver on the far side of zero gets the room it needs, not a whole step.
  const low = Math.min(...values), high = Math.max(...values), tight = s.type !== 'scatter'
  if (tight && low < 0 && high > 0 && -low < high * 0.1) lo = low
  if (tight && high > 0 && low < 0 && high < -low * 0.1) hi = high
  lo = ends.min ?? lo
  hi = ends.max ?? hi
  return hi > lo ? [lo, hi] : [lo, lo + 1]
}

/** Which labels to draw so that none touch. The first and last always stay. */
function thin(spans: [number, number][], even: boolean, gap = 10): boolean[] {
  const n = spans.length
  const clear = (a: number, b: number) => spans[a][1] + gap <= spans[b][0]
  if (even) for (let every = 1; every < n; every++) {
    const on = spans.map((_, k) => k).filter((k) => k % every === 0)
    if (on.at(-1) !== n - 1) { if (!clear(on.at(-1)!, n - 1) || (n - 1) % every < every * 0.6) on.pop(); on.push(n - 1) }
    if (on.length > 1 && on.every((k, i) => !i || clear(on[i - 1], k))) return spans.map((_, k) => on.includes(k))
  }
  let last = -1
  return spans.map((_, k) => {
    const on = k === 0 || k === n - 1 || (clear(last, k) && clear(k, n - 1))
    if (on) last = k
    return on
  })
}

/** Gradients need a name of their own in a page with many charts. */
let fades = 0
export function render(input: Spec, o: Options = {}): string {
  const all = plotData(input)
  const known = new Set(entities(input, all).names)
  const s: Spec = { ...input, highlight: input.highlight.filter((h) => known.has(h)) }
  const W = o.width ?? s.width, H = o.height ?? s.height
  const thumb = !!o.thumb
  const { style: st, marks: mk } = s
  const fs = st.textSize
  /** Gaps grow with the text, so a slide keeps the proportions of an article. */
  const unit = thumb ? 1 : Math.max(1, fs / 13)
  /** How wide one bar may get. The usual thickness stays slim, and the full one fills the band. */
  const widest = (band: number) => { const slim = 64 * unit, t = s.marks.thickness; return thumb ? 99 : t <= 68 ? (slim * t) / 68 : slim + ((t - 68) / 32) * Math.max(0, band - slim) }
  const d = visible(s, all)
  if (thumb && isBar(s.type)) d.series = d.series.slice(0, 3)
  const { byRow } = entities(s, d)
  const out: string[] = []
  const spots: Spots = o.spots ?? new Map()
  /** Bar values, held back so target lines pass behind them. */
  const late: string[] = []
  /** Boxes of words already placed inside the plot: left, right, top, bottom. */
  const taken: number[][] = []
  /** The lines of the chart as short straight pieces, which names of targets keep clear of. */
  let strands: number[][] = []

  // ---- text helpers
  const w = (t: string, size = fs, weight = 400) => measure(t, size, weight, st.font)
  /** Names written from right to left keep to themselves, or the number beside them would change its place. */
  const written = (t: string) => { const said = bare(t); return /[\u0590-\u08ff\ufb1d-\ufefc]/.test(said) ? `\u2068${said}\u2069` : said }
  /** `tail` is a number after a name, set apart by weight so the two never read as one. */
  const text = (x: number, y: number, t: string, a: { turn?: boolean; size?: number; weight?: number; fill?: string; anchor?: string; halo?: boolean | string; tail?: string } = {}) =>
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${a.size ?? fs}" font-weight="${a.weight ?? 400}" fill="${esc(a.fill ?? st.muted)}" text-anchor="${a.anchor ?? 'start'}"${a.turn ? ` transform="rotate(-90 ${x.toFixed(1)} ${y.toFixed(1)})"` : ''}${a.halo ? ` stroke="${esc(typeof a.halo === 'string' ? a.halo : st.background)}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"` : ''}>${esc(written(t))}${a.tail ? `<tspan${t ? ` dx="${(fs * 0.4).toFixed(1)}"` : ''} font-weight="700">${esc(a.tail)}</tspan>` : ''}</text>`
  /** Lines of a text with the looks its words were given. */
  const styled = (at: number, y: (i: number) => number, lines: string[], a: { size?: number; weight?: number; fill: string; anchor: string; halo?: boolean | string }) => runs(lines, s.words).map((list, i) => {
    if (!list.some((r) => r.word)) return text(at, y(i), lines[i], a)
    const size = a.size ?? fs, bold = Math.max(700, (a.weight ?? 400) + 100), wide = list.map((r) => w(r.text, size, r.word?.bold ? bold : a.weight))
    let x = at - wide.reduce((p, n) => p + n, 0) * { start: 0, middle: 0.5, end: 1 }[a.anchor as 'start'], back = ''
    const body = list.map((r, j) => {
      const { word } = r, from = x
      x += wide[j]
      if (!word) return esc(r.text)
      const color = word.color || (word.mark ? st.palette[0] : a.fill)
      if (word.mark) back += `<rect x="${(from - size * 0.08).toFixed(1)}" y="${(y(i) - size * 0.86).toFixed(1)}" width="${(wide[j] + size * 0.16).toFixed(1)}" height="${(size * 1.12).toFixed(1)}" rx="${(size * 0.12).toFixed(1)}" fill="${esc(color)}"/>`
      return `<tspan fill="${esc(word.mark ? onColor(color) : color)}"${word.mark && a.halo ? ' stroke="none"' : ''}${word.bold ? ` font-weight="${bold}"` : ''}>${esc(r.text)}</tspan>`
    }).join('')
    return back + text(at, y(i), '', a).replace('></text>', `>${body}</text>`)
  }).join('')
  /** Bold words are wider, so lines that hold them break a little sooner. */
  const slack = s.words.some((x) => x.bold) ? 0.95 : 1
  const wrap = (t: string, max: number, size = fs, weight = 400, whole = true) => {
    const lines: string[] = []
    // In titles and notes a word wider than the space is cut, or it would run off the sheet.
    const cut = (word: string) => {
      if (whole || w(word, size, weight) <= max) return [word]
      const out: string[] = []
      for (const ch of word) { if (out.length && w(out.at(-1) + ch, size, weight) <= max) out[out.length - 1] += ch; else out.push(ch) }
      return out
    }
    for (const para of t.split('\n')) {
      let cur = ''
      // Not at a no-break space, which holds a number and its unit together.
      for (const word of para.split(/[ \t]+/).flatMap(cut)) {
        const next = cur ? cur + ' ' + word : word
        if (cur && w(next, size, weight) > max) { lines.push(cur); cur = word } else cur = next
      }
      lines.push(cur)
    }
    return lines
  }
  /** A last line of one word takes a second one along, when there is room and nobody broke the line by hand. */
  const together = (lines: string[], max: number, size: number, weight: number) => {
    const [before, last] = lines.slice(-2), cut = before?.lastIndexOf(' ') ?? -1, next = before?.slice(cut + 1) + ' ' + last
    return lines.length > 1 && !last.includes(' ') && before.split(' ').length > 2 && w(next, size, weight) <= max ? [...lines.slice(0, -2), before.slice(0, cut), next] : lines
  }
  const every = [...all.cats.map(bare), ...all.series.map((x) => x.name)]
  /** Cut to fit. Names that start alike keep their end, or the cut would make them the same. `lead` is what stands on the lines above. */
  const clip = (said: string, max: number, weight = 400, lead = '') => {
    const t = bare(said)
    if (w(t, fs, weight) <= max) return t
    let cut = t
    while (cut.length > 1 && w(cut + '…', fs, weight) > max) cut = cut.slice(0, -1)
    if (every.some((n) => n !== lead + t && n.startsWith(lead + cut)))
      for (let keep = t.length - 1; keep > 3; keep--) {
        const end = Math.min(12, Math.ceil(keep * 0.5)), short = t.slice(0, keep - end).trimEnd() + '…' + t.slice(-end).trimStart()
        if (w(short, fs, weight) <= max) return short
      }
    return cut.trimEnd() + '…'
  }
  /** Wrapped text of at most `n` lines, with an ellipsis where something is left out. */
  const fitted = (t: string, max: number, n: number) => {
    const lines = wrap(t, max)
    return (lines.length > n ? [...lines.slice(0, n - 1), lines.slice(n - 1).join(' ')] : lines).map((l, i, own) => clip(l, max, 400, own.slice(0, i).map((x) => x + ' ').join('')))
  }
  const part = (id: string, body: string) => (o.edit ? `<g data-part="${esc(id)}">${body}</g>` : body)
  const hit = (x: number, y: number, ww: number, h: number, tip = '') =>
    o.edit ? `<rect x="${x}" y="${y}" width="${Math.max(0, ww)}" height="${Math.max(0, h)}" fill="transparent"${tip ? ` data-tip="${esc(tip)}"` : ''}/>` : ''
  const live = o.edit || o.tips
  const tell = live && !thumb ? teller(s, all) : null
  const tipAttr = (t: string, row?: string) => {
    if (!tell || (s.tip.show === 'none' && !o.edit)) return ''
    const { text: said, spark } = tell(t, row)
    return ` data-tip="${esc(bare(said.replace(/^[^\n]*/, sayCat)))}"${spark && ` data-spark="${esc(spark)}"`}`
  }
  const gridline = (x1: number, y1: number, x2: number, y2: number) => (s.values.line === 'dotted' ? rule(x1, y1, x2, y2, mix(st.grid, st.muted, 0.4), 1.4) : rule(x1, y1, x2, y2)).replace('/>', { solid: '/>', dashed: ' stroke-dasharray="5 4"/>', dotted: ' stroke-dasharray="0.1 4" stroke-linecap="round"/>' }[s.values.line])
  const rule = (x1: number, y1: number, x2: number, y2: number, c = st.grid, ww = 1) =>
    `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${esc(c)}" stroke-width="${ww}"/>`

  // ---- frame
  const pad = thumb ? 3 : st.padding
  let L = pad, R = W - pad, T = pad, B = H - pad
  const FOOT = B
  if (!thumb) {
    if (!o.bare) out.push(part('chart', `<rect width="${W}" height="${H}" fill="${esc(st.background)}"/>`))
    // Prompts for empty texts stand in the margin, so the sheet is laid out exactly like the exported file.
    let next = L
    const logoH = st.logo ? st.logoSize : 0, logoW = logoH * st.logoRatio, high = st.logoAt === 'top'
    if (st.logo) out.push(part('chart', `<image href="${esc(st.logo)}" x="${(R - logoW).toFixed(1)}" y="${(high ? T : B - logoH).toFixed(1)}" width="${logoW.toFixed(1)}" height="${logoH.toFixed(1)}"/>`))
    const topRoom = R - L - (high && logoW ? logoW + 16 : 0), footRoom = R - L - (!high && logoW ? logoW + 16 : 0), top = T
    const prompt = (id: string, words: string, y: number, from = next) => {
      if (!o.edit) return
      const ww = w(words)
      out.push(part(id, `<g data-prompt="">` + hit(from - 4, y - fs, ww + 8, fs * 1.4) + text(from, y, words) + '</g>'))
      if (from === next) next += ww + fs * 1.4
    }
    /** Where the last line of the title ends, for the prompt that follows it. */
    let after: [number, number] | null = null
    const block = (id: string, t: string, size: number, weight: number, fill: string, ghost: string, lh: number) => {
      if (!t) return after && after[0] + fs + w(ghost) < L + topRoom ? prompt(id, ghost, after[1], after[0] + fs) : prompt(id, ghost, Math.max(fs, pad - fs * 0.75))
      const lines = together(wrap(t, topRoom * slack, size, weight, false), topRoom * slack, size, weight), mid = st.align === 'center'
      out.push(part(id, hit(L, T, topRoom, lines.length * size * lh) + styled(mid ? L + topRoom / 2 : L, (i) => T + size * 0.86 + i * size * lh, lines, { size, weight, fill, anchor: mid ? 'middle' : 'start' })))
      const long = w(lines.at(-1)!, size, weight)
      after = [mid ? L + (topRoom + long) / 2 : L + long, T + size * 0.86 + (lines.length - 1) * size * lh]
      T += lines.length * size * lh + size * 0.2
    }
    block('title', s.title, st.titleSize, st.titleWeight, st.text, 'Add a title', 1.16)
    block('description', s.description, fs + 1, 400, st.muted, 'Add a description', 1.4)
    const rows = all.cats.length, some = limited(s) && mk.limit < rows
    // Its license asks for the name of the maker wherever the map is shown.
    const isSpain = isMap(s.type) && baseOf(s, all).match(/^(spain|municip)/)
    const credit = [s.source && (isFootnote(s.source) ? s.source : `Source: ${s.source}`), isSpain && 'Map: IGN España, CC BY 4.0', some && `Showing ${mk.limit} of ${rows}`].filter(Boolean).join('. ')
    const credits = credit ? wrap(credit, footRoom, fs - 1, 400, false) : [], creditH = credits.length ? fs * (1.4 + (credits.length - 1) * 1.25) : 0
    if (o.listed) {
      const notes = s.notes.filter((n) => n.text.trim()).map((n) => { const of = n.on ? bare(n.on.row) : ''; return wrap(of && !n.text.includes(of) ? `${of}: ${n.text}` : n.text, (R - L) * slack) }).reverse()
      const foot = creditH ? creditH + 6 : 0
      for (const lines of notes) {
        out.push(styled(L, (i) => B - foot - (lines.length - 1 - i) * fs * 1.3, lines, { fill: st.text, anchor: 'start' }))
        B -= lines.length * fs * 1.3 + 4
      }
      if (notes.length) B -= 6
    }
    if (creditH) {
      out.push(part('source', hit(L, FOOT + fs * 0.2 - creditH, footRoom, creditH) + credits.map((t, i) => text(L, FOOT - (credits.length - 1 - i) * fs * 1.25, t, { size: fs - 1 })).join('')))
      B -= creditH + 10 * unit
    }
    if (!s.source) prompt('source', 'Add a source', Math.min(H - 5, FOOT + fs * 1.4), some ? L + w('Showing 0000 of 0000') + fs : L)
    if (high) T = Math.max(T, top + logoH)
    else if (logoH) B = Math.min(B, FOOT - logoH - 14 * unit)
    T += 12 * unit
    B = Math.max(B, T + 40)
  }

  if (!d.series.length || !d.cats.length) {
    if (!thumb) out.push(text(W / 2, (T + B) / 2, 'Paste a table with at least one column of numbers', { anchor: 'middle' }))
    return close()
  }

  // ---- data in drawing order
  const sayings = sayCats(d.cats, s.labels.dates, s.format.locale), sayAll = new Map(d.cats.map((c, i) => [c, sayings[i]])), sayCat = (c: string) => sayAll.get(c) ?? c
  let order = rowOrder(s, d)
  const when = isLine(s.type) ? timesOf(d.cats) : null
  if (thumb && !isMap(s.type)) order = isLine(s.type) ? order : order.slice(0, isBar(s.type) && !isStacked(s.type) && d.series.length > 1 ? 3 : isFlat(s.type) ? 4 : s.type === 'scatter' ? 12 : s.type === 'histogram' || s.type === 'strip' || s.type === 'calendar' ? undefined : s.type === 'heatmap' ? 5 : 6)
  const cats = order.map((i) => d.cats[i])
  const totals = order.map((i) => d.series.reduce((a, x) => a + Math.abs(x.values[i] ?? 0), 0) || 1)
  if (thumb && (s.type === 'heatmap' || s.type === 'bump')) d.series = d.series.slice(0, 5)
  /** Lines that stand behind their own average. */
  const behind = (name: string) => { const own = d.series.find((x) => x.name === name); return !!own && s.type === 'line' && !s.series[name]?.columns && d.series.some((x) => x.col < -1 && x.col === -1 - own.col) }
  let cols = d.series.map((x) => ({
    name: x.name, color: behind(x.name) && d.series.length > 2 ? mix(colorOf(s, d, x.name), st.background, 0.55) : colorOf(s, d, x.name),
    raw: order.map((i) => x.values[i]),
    v: order.map((i, k) => (x.values[i] === null ? null : isShare(s.type) ? (x.values[i]! / totals[k]) * 100 : x.values[i]!)),
  }))
  const flatVals = cols.flatMap((c) => c.v.filter((v): v is number => v !== null))
  let format: Format = isShare(s.type) ? { ...s.format, prefix: '', suffix: '%', compact: false, decimals: '0' } : cols.length && cols.every((c) => isYears(c.name, c.v.filter((v) => v !== null))) ? { ...s.format, compact: false, years: true } : s.format
  let num = formatter({ format }, flatVals)
  // Drawing order and row limit are settled, so the axis only covers what is drawn.
  // The far side of zero only gets the tens it needs.
  const under = isShare(s.type) ? Math.max(0, ...cats.map((_, k) => -cols.reduce((a, c) => a + Math.min(0, c.v[k] ?? 0), 0))) : 0
  let dom = isShare(s.type) ? [-Math.ceil(under / 10) * 10 || 0, 100] as [number, number]
    : domain(s, reach(s, { cats, series: cols.map((c) => ({ name: c.name, col: 0, values: c.v })) }))
  const log = !thumb && logs(s, flatVals.length ? reach(s, { cats, series: cols.map((c) => ({ name: c.name, col: 0, values: c.v })) }) : [])
  /** Start and end of each bar in a waterfall, with a last one for the sum. */
  const steps = s.type === 'column-waterfall' && cols.length ? walk(cols[0].raw, mk.sums) : null, closing = steps && mk.sums ? closes(cols[0].raw) : []
  // A table that ends in its own total needs no second one.
  const adds = !!steps && !!mk.total.trim() && !closing.at(-1)
  if (steps && adds) {
    const sum = steps.at(-1)![1]
    cats.push(mk.total.trim()); cols[0].v.push(sum); steps.push([0, sum])
  }
  const strong = (name: string) => s.highlight.includes(name)
  if (isParts(s.type) && !cols[0].v.some((v) => v !== null && v > 0)) {
    if (!thumb) out.push(text((L + R) / 2, (T + B) / 2, `Nothing above zero in ${cols[0].name || 'this column'}`, { anchor: 'middle' }))
    return close()
  }

  // ---- small multiples
  const split = s.panels && canSplit(s.type) && !isMap(s.type) && cols.length > 1
  /** Faint lines of the other series, for comparison inside a panel. */
  /** The columns whose scale the panel being drawn shares, itself among them. */
  let mates: typeof cols = cols
  let others: typeof cols = []
  /** Room kept for row labels. Null works it out from the labels. */
  let gutter: number | null = null
  /** A panel whose dates are written under another one of its column. */
  let undated = false
  /** Shaded ranges and their color, for the outline of what is written over them. */
  const shaded: { box: [number, number, number, number]; color: string }[] = []

  /** Names over their bars leave the full width to the bars, when there is room for both. */
  const above = !thumb && s.labels.show && s.labels.place === 'above' && s.type.startsWith('bar') && !split && (B - T) / cats.length > fs * 2.5

  /** Room for a flag before each name. */
  const mast = !thumb && s.labels.flags && isFlat(s.type) && cats.some(hasFlag) ? fs * 1.9 : 0

  /** Off when a column is too narrow for its number, so the axis takes over. */
  let roomy = true

  // ---- marks and areas read from other columns
  const column = (name: string) => { const c = all.series.find((x) => x.name === name); return c ? order.map((i) => c.values[i]) : null }
  const overlays = thumb || !hasOverlays(s.type) ? [] : s.overlays.flatMap((x) => {
    const a = column(x.column), b = x.to ? column(x.to) : null
    return a && !cols.some((c) => c.name === x.column) ? [{ x, a, b, name: x.label || (b ? `${x.column} to ${x.to}` : x.column), color: x.color || st.text }] : []
  })
  const fills = thumb || !hasFills(s.type) ? [] : s.fills.flatMap((x) => {
    const a = column(x.from), b = x.to ? column(x.to) : a?.map(() => 0)
    const near = cols.find((c) => c.name === x.from) ?? cols.find((c) => c.name === x.to) ?? cols[0]
    return a && b ? [{ x, a, b, color: x.color || near?.color || st.muted }] : []
  })
  const group = grouped(s)

  // ---- legend
  // Beside a few emphasized lines the others are company, and a key of all their names would hide the point.
  const stars = s.type === 'line' && s.legend === 'auto' && cols.length > 9 ? cols.filter((c) => strong(c.name)) : [], starred = stars.length > 0 && stars.length <= 9
  const direct = !thumb && !split && isLine(s.type) && (starred || s.legend === 'direct' || (s.type === 'slope' && s.legend !== 'top') || (s.legend === 'auto' && cols.length > 1 && cols.length <= 9))
  if (!thumb && s.legend !== 'none' && !direct && !split && !byRow && !['heatmap', 'bump', 'butterfly', 'histogram', 'calendar', 'table'].includes(s.type) && (cols.length > 1 || s.legend === 'top')) {
    let x = L, y = T + fs
    // A key may not take the place of the chart. What does not fit is counted, and the emphasized names come first.
    const last = T + Math.max(fs * 1.7, (B - T) * 0.4), left = (n: number) => `and ${n} more`, wide = (c: (typeof cols)[number]) => w(clip(c.name, R - L - fs * 1.4)) + fs * 1.4
    const rowsOf = (list: typeof cols, end = 0) => { let at = L, row = T + fs; for (const ww of [...list.map(wide), ...(end ? [w(left(end))] : [])]) { if (at > L && at + ww > R) { at = L; row += fs * 1.7 } at += ww + fs * 1.2 } return row }
    let some = cols
    if (rowsOf(cols) > last) { some = [...cols].sort((p, q) => +strong(q.name) - +strong(p.name)); while (some.length > 1 && rowsOf(some, cols.length - some.length) > last) some = some.slice(0, -1) }
    const items = some.map((c) => {
      const name = clip(c.name, R - L - fs * 1.4), box = fs * 0.85, ww = w(name) + fs * 1.4
      if (x > L && x + ww > R) { x = L; y += fs * 1.7 }
      const g = part('series:' + c.name, hit(x, y - fs, ww, fs * 1.4) +
        `<rect x="${x}" y="${y - fs * 0.78}" width="${box}" height="${box}" rx="${box / 4}" fill="${esc(c.color)}"/>` + text(x + fs * 1.25, y, name, { fill: st.text }))
      x += ww + fs * 1.2
      return g
    })
    if (some.length < cols.length) { const t = left(cols.length - some.length); if (x > L && x + w(t) > R) { x = L; y += fs * 1.7 } items.push(text(x, y, t)) }
    out.push(part('legend', items.join('')))
    T = y + 16 * unit
  }

  // Colors that stand for a word, and marks that come from another column, are explained above the plot.
  if (!thumb && s.legend !== 'none') {
    const tint = byRow ? tinted(s) : null, box = fs * 0.85, isPinned = (word: string) => !['dot', 'ring', 'square', 'diamond', 'star', 'number'].includes(markerOf(s, '', word))
    const keys: { id: string; name: string; mark: (x: number, y: number) => string }[] = [
      ...(isMap(s.type) && s.map.tally !== 'off' ? [] : tint?.words ?? []).map((word) => ({ id: 'legend', name: word, mark: (x: number, y: number) => s.type === 'locator-map' ? marker(markerOf(s, '', word), x + box / 2, y + (isPinned(word) ? fs * 0.3 : -fs * 0.35), fs * (isPinned(word) ? 0.55 : 0.5), tintOf(s, tint!.words, word), st.background, 1) : s.type === 'scatter' ? symbol(x + box / 2, y - fs * 0.35, box / 2, tintOf(s, tint!.words, word)) : `<rect x="${x}" y="${y - fs * 0.78}" width="${box}" height="${box}" rx="${box / 4}" fill="${esc(tintOf(s, tint!.words, word))}"/>` })),
      ...overlays.map((q) => ({ id: 'overlay:' + q.x.id, name: q.name, mark: (x: number, y: number) => overlay(q, x, x + box, q.b ? x + box : x + box / 2, y - fs * 0.35, box, true) })),
      ...(split ? [] : fills.filter((q) => q.x.label).map((q) => ({ id: 'fill:' + q.x.id, name: q.x.label, mark: (x: number, y: number) => `<rect x="${x}" y="${y - fs * 0.78}" width="${box}" height="${box}" fill="${esc(q.color)}" fill-opacity="${Math.max(0.15, q.x.strength / 100)}"/>` }))),
    ]
    if (keys.length && tint && hasGaps(s, d, (row) => !!tint.of.get(row))) keys.push({ id: 'legend', name: s.map.missing, mark: (x, y) => `<rect x="${x}" y="${y - fs * 0.78}" width="${box}" height="${box}" rx="${box / 4}" fill="${esc(emptyColor(s))}"/>` })
    let x = L, y = T + fs
    for (const q of keys) {
      const name = clip(q.name, R - L - fs * 1.4), ww = w(name) + fs * 1.4
      if (x > L && x + ww > R) { x = L; y += fs * 1.7 }
      out.push(part(q.id, hit(x, y - fs, ww, fs * 1.4) + q.mark(x, y) + text(x + fs * 1.25, y, name, { fill: st.text })))
      x += ww + fs * 1.2
    }
    if (keys.length) T = y + 16 * unit
  }

  const own = { 'region-map': geographic, 'symbol-map': geographic, 'locator-map': geographic, 'route-map': geographic, butterfly, histogram, bump, heatmap, treemap, waffle, strip, calendar: days, table }[s.type as 'bump']
  if (own) own({ s, d, dom, numOf: (list) => formatter({ format: s.format }, list), all, words: tinted(s)?.words ?? null, wordOf: (row) => tinted(s)?.of.get(row) ?? '', title: placeName(s.format.locale), spot: (row, x, y, col = cols[0]?.name ?? '') => { spots.set(spotKey(row, col), [x, y]) }, thumb, live: !!live, web: !!o.tips && !o.edit, box: [L, T, R, B], cats, cols, w, text, say: sayCat, fitted, clip, part, num, writer: (values, unit) => formatter(unit && !s.format.prefix && !s.format.suffix ? { format: { ...s.format, prefix: unit.prefix, suffix: unit.suffix } } : s, values), gridline, thin,
    put: (...x) => { out.push(...x) }, tip: tipAttr, paint: (name) => colorOf(s, d, name),
    ticksFor: (scale, count, across, plain) => ticksFor(scale, count, across, plain ? { ...s.format, prefix: '', suffix: '', decimals: 'auto' } : format, !plain) } satisfies Kit)
  else if (split) panels()
  else if (s.type === 'donut') donut()
  else if (s.type === 'scatter') scatter()
  else if (isFlat(s.type)) flat()
  else upright()
  out.push(...late)

  if (!thumb && !o.listed) for (const raw of s.notes) {
    // What a tied note is about may be gone from the data. Anywhere else it would say something false.
    if (raw.on && spots.size && !spotOf(spots, raw.on)) continue
    const n = settled(raw, spots, { width: W, height: H })
    const weight = n.bold ? 700 : 500, fill = n.color || st.text
    const lines = wrap(n.text || 'New note', W * n.wide * slack, fs, weight, false), wide = Math.max(...lines.map((l) => w(l, fs, weight)))
    // Notes stay on the sheet, whatever their length or the size of the sheet.
    const x = Math.max(4, Math.min(n.x * W, W - 4 - wide))
    const y = Math.max(fs, Math.min(n.y * H, H - 6 - (lines.length - 1) * fs * 1.3))
    if (n.to) out.push(arrow([x - 6, y - fs, x + wide + 6, y + (lines.length - 1) * fs * 1.3 + fs * 0.4], [n.to.x * W, n.to.y * H], n.to.bend, fill))
    const at = { left: x, center: x + wide / 2, right: x + wide }[n.align], anchor = { left: 'start', center: 'middle', right: 'end' }[n.align]
    const mid = [x + wide / 2, y - fs * 0.35 + ((lines.length - 1) * fs * 1.3) / 2], behind = shaded.find(({ box: [x0, y0, x1, y1] }) => mid[0] > x0 && mid[0] < x1 && mid[1] > y0 && mid[1] < y1)
    out.push(part('note:' + n.id, styled(at, (i) => y + i * fs * 1.3, lines, { fill, weight, anchor, halo: behind ? behind.color : true })))
  }
  return close()

  function close() {
    const label = s.alt || [s.title, s.description].filter(Boolean).join('. ') || 'Chart'
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="'${esc(st.font)}', sans-serif" role="img" aria-label="${esc(label)}">${out.join('')}</svg>`
  }

  // ---- shared pieces
  function symbol(x: number, y: number, r: number, color: string, look: { shape?: Spec['marks']['symbol']; hollow?: boolean; edge?: number; opacity?: number } = {}) {
    const f = (n: number) => n.toFixed(1), shape = look.shape ?? mk.symbol, edge = look.edge ?? 0
    const paint = look.hollow ? `fill="${esc(st.background)}" stroke="${esc(color)}" stroke-width="${Math.max(1.5, r * 0.4).toFixed(1)}"` : `fill="${esc(color)}"${look.opacity ? ` fill-opacity="${look.opacity}"` : ''}${edge ? ` stroke="${esc(st.background)}" stroke-width="${edge}"` : ''}`
    // Shapes are sized to weigh the same as a circle.
    if (shape === 'square') return `<rect x="${f(x - r * 0.89)}" y="${f(y - r * 0.89)}" width="${f(r * 1.78)}" height="${f(r * 1.78)}" ${paint}/>`
    if (shape === 'diamond') return `<path d="M${f(x)},${f(y - r * 1.25)}L${f(x + r * 1.25)},${f(y)}L${f(x)},${f(y + r * 1.25)}L${f(x - r * 1.25)},${f(y)}Z" ${paint}/>`
    if (shape === 'triangle') return `<path d="M${f(x)},${f(y - r * 1.3)}L${f(x + r * 1.3)},${f(y + r * 0.95)}L${f(x - r * 1.3)},${f(y + r * 0.95)}Z" ${paint}/>`
    return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" ${paint}/>`
  }
  /** One mark over a bar that runs sideways, from `a` to `b` at height `at`. `turn` swaps the two for columns. */
  function overlay(q: (typeof overlays)[number], from: number, a: number, b: number, at: number, thick: number, flat: boolean) {
    const box = (p: number, o: number, pp: number, oo: number, more: string) => (flat ? `<rect x="${p.toFixed(1)}" y="${o.toFixed(1)}" width="${pp.toFixed(1)}" height="${oo.toFixed(1)}"${more}/>` : `<rect x="${o.toFixed(1)}" y="${p.toFixed(1)}" width="${oo.toFixed(1)}" height="${pp.toFixed(1)}"${more}/>`)
    const ink = ` fill="${esc(q.color)}"`, halo = ` stroke="${esc(st.background)}" stroke-width="1"`, thin = 1.5 * unit
    if (!q.b) return box(b - thin, at - thick / 2, thin * 2, thick, ink + halo)
    const [lo, hi] = [Math.min(a === b ? from : a, b), Math.max(a === b ? from : a, b)]
    if (q.x.look === 'shade') return box(lo, at - thick * 0.3, Math.max(1.5, hi - lo), thick * 0.6, `${ink} fill-opacity="0.38"`)
    const cap = Math.min(thick * 0.5, 12 * unit)
    return box(lo, at - thin / 2, hi - lo, thin, ink) + box(lo - thin / 2, at - cap / 2, thin, cap, ink) + box(hi - thin / 2, at - cap / 2, thin, cap, ink)
  }
  function arrow(box: Box, [x, y]: [number, number], bend: boolean, color: string) {
    const way = arrowWay(box, [x, y], bend)
    if (!way) return ''
    const { x0, y0, cx, cy } = way, len = Math.hypot(x - x0, y - y0) || 1, turn = Math.atan2(y - cy, x - cx), tip = Math.min(fs * 0.6, len / 2)
    const wing = (d: number) => `${(x - tip * Math.cos(turn + d)).toFixed(1)},${(y - tip * Math.sin(turn + d)).toFixed(1)}`
    const d = `M${x0.toFixed(1)},${y0.toFixed(1)}Q${cx.toFixed(1)},${cy.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}M${wing(0.5)}L${x.toFixed(1)},${y.toFixed(1)}L${wing(-0.5)}`
    return `<path d="${d}" fill="none" stroke="${esc(color)}" stroke-width="${(fs * 0.12).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`
  }
  function whole() { return cols.every((c) => c.v.every((v) => v === null || Number.isInteger(v))) }
  /** As many ticks as were asked for, or fewer when their labels would touch. */
  function ticksFor(scale: { ticks: (n: number) => number[]; domain: () => number[]; base?: unknown; (v: number): number }, count: number, across: boolean, fmt: Format = format, own = true) {
    const asked = own && !split ? s.values.at.split(/;|,\s+|\s+/).flatMap((x) => (x ? typedNumber(x) ?? [] : [])).filter((n) => n >= scale.domain()[0] && n <= scale.domain()[1]) : []
    if (asked.length) { const ticks = [...new Set(asked)].sort((p, q) => p - q); return { ticks, say: tickFormatter(fmt, ticks) } }
    // A panel with its own scale has to name its baseline, or readers assume the one next to it.
    if (split && s.free && !across && !scale.base) {
      const [lo, hi] = scale.domain()
      for (let n = Math.max(1, count); n > 0; n--) {
        const ticks = scale.ticks(n)
        // Half a person says nothing, so whole numbers keep whole steps.
        if (n > 1 && whole() && !ticks.every(Number.isInteger)) continue
        if (ticks[0] === lo && ticks.length > 1 && Math.abs(scale(ticks[1]) - scale(lo)) >= fs * 1.5) return { ticks, say: tickFormatter(fmt, ticks) }
      }
      if (Math.abs(scale(hi) - scale(lo)) >= fs * 1.2) return { ticks: [lo, hi], say: tickFormatter(fmt, [lo, hi]) }
    }
    /** The first and last tick of the shortest list that has two. */
    let pair: number[] = []
    for (let n = Math.max(1, count); ; n--) {
      const ticks = scale.base ? logTicks(scale.domain(), n + 1) : scale.ticks(n), say = scale.base && fmt.decimals === 'auto' && !fmt.compact ? (t: number) => tickFormatter(fmt, [t, 0])(t) : tickFormatter(fmt, ticks)
      const need = across ? Math.max(0, ...ticks.map((t) => w(say(t)))) + 12 : fs * 1.5
      if (ticks.length > 1) pair = [ticks[0], ticks[ticks.length - 1]]
      // One number is no scale, so in a low panel two of them may stand close.
      if (ticks.length < 2 && split && !across && pair.length && Math.abs(scale(pair[1]) - scale(pair[0])) >= fs * 1.1) return { ticks: pair, say: tickFormatter(fmt, pair) }
      if (ticks.length < 2 || Math.abs(scale(ticks[1]) - scale(ticks[0])) >= need) return { ticks, say }
      if (n > 1) continue
      const ends = [ticks[0], ticks[ticks.length - 1]]
      return { ticks: Math.abs(scale(ends[1]) - scale(ends[0])) >= need ? ends : ends.slice(0, 1), say }
    }
  }

  /** The one column an average is about, when somebody chose one. */
  function oneOf(x: Spec['lines'][number]) { return x.value === 'average' && !split && !isStacked(s.type) && cols.length > 1 ? cols.find((c) => c.name === x.of) : undefined }
  function refValue(x: Spec['lines'][number], mean: number) {
    const one = oneOf(x)
    return one ? average(s, d, [one.name]) : x.value === 'average' ? mean : typedNumber(x.value)
  }
  function refWords(x: Spec['lines'][number], val: number, fmt: (n: number) => string) {
    const mean = x.value === 'average'
    const lead = leading(), round = (n: number) => (Math.abs(n) < 100 ? +n.toPrecision(3) : Math.round(n))
    return [x.label || (oneOf(x) ? `${oneOf(x)!.name} average` : mean ? (lead.length && lead.length < cols.length ? (lead.length > 1 ? `Average of ${lead.length} emphasized` : `${lead[0].name} average`) : limited(s) && mk.limit < all.cats.length ? `Average of all ${all.cats.length}` : 'Average') : 'Target'), mean && Math.abs(val) >= 0.1 ? formatter(s, [round(val)])(round(val)) : fmt(val)]
  }

  function crosses(x0: number, y0: number, x1: number, y1: number) { return strands.some(([a, b, c, d]) => {
    // The part of the piece that is within the width of the box.
    const [p, q] = [Math.max(x0, a), Math.min(x1, c)], at = (x: number) => b + ((d - b) * (x - a)) / (c - a || 1)
    return p <= q && Math.max(at(p), at(q)) > y0 && Math.min(at(p), at(q)) < y1
  }) }
  /** Targets and averages, drawn over the marks and named at their start. */
  function dashOf(x: Spec['lines'][number]) { return x.value === 'average' ? '2 3' : '6 4' }
  /** Rows of names needed above the plot, so names of lines that stand close do not meet. */
  function refRows(room: number) {
    if (thumb || split || !hasLines(s.type)) return 0
    const wide = s.lines.flatMap((x) => { const n = refValue(x, averaged()); return n === null ? [] : [w(refWords(x, n, num).join('  '), fs, 700) + 16] })
    return !wide.length ? 0 : wide.reduce((a, n) => a + n, 0) > room ? wide.length : 1
  }
  function refs(v: { (n: number): number; invert(at: number): number }, box: [number, number, number, number], across: boolean, mean: number, fmt = num, gutter = 0) {
    if (thumb || !hasLines(s.type)) return
    const [l, t, r, b] = box
    let floor = t
    const found = s.lines.flatMap((x) => { const val = refValue(x, mean); return val === null ? [] : [{ x, val }] })
    // From the top down, so labels keep the order of their lines when they are pushed apart.
    const sorted = found.sort((p, q) => v(p.val) - v(q.val)), rows = across ? 0 : refRows(r - l)
    let edge = L, row = 0
    /** Room the names further right still need. */
    const ahead = (i: number) => sorted.slice(i + 1).reduce((a, q) => a + w(refWords(q.x, q.val, fmt).join('  '), fs, 700) + 16, 0)
    for (const [i, { x, val }] of sorted.entries()) {
      const at = v(val)
      if (across ? at < t - 1 || at > b + 1 : at < l - 1 || at > r + 1) continue
      const held = o.edit && !split && x.value !== 'average', line = across ? [l, at, r, at] : [at, t, at, b]
      if (held) o.holds?.set(x.id, { side: across ? 'y' : 'x', at, value: (to) => v.invert(to) })
      const grip = held ? `<line data-hold="${across ? 'y' : 'x'}" x1="${line[0]}" y1="${line[1]}" x2="${line[2]}" y2="${line[3]}" stroke="transparent" stroke-width="12"/>` : ''
      const [name, n] = refWords(x, val, fmt), label = `${name}  ${n}`
      if (gutter) {
        // Beside the columns, where nothing sits behind the words.
        const one = w(label, fs, 700) <= gutter - 8, lines = one ? [name] : [...fitted(name, gutter - 8, 2), n], tall = lines.length * fs * 1.15
        const y = Math.max(floor + tall / 2, Math.min(at, b - tall / 2))
        floor = y + tall / 2 + 3
        out.push(part('ref:' + x.id, `<line x1="${l}" y1="${at}" x2="${r}" y2="${at}" stroke="${esc(st.text)}" stroke-width="1.5" stroke-dasharray="${dashOf(x)}"/>` +
          lines.map((q, i) => text(r + 8, y + fs * 0.35 + (i - (lines.length - 1) / 2) * fs * 1.15, q, { fill: st.text, weight: !one && i === lines.length - 1 ? 700 : 500, tail: one ? n : '' })).join('') + grip))
        continue
      }
      const ww = w(label, fs, 700)
      let words = ''
      if (split) words = ''
      else if (across) {
        // Over the line at its start, or the next place that is free. Lines of the chart may not pass behind the words, where they look like a minus.
        const from = l + 6, to = Math.max(from, r - ww - 6), spots = [0, 1, 0.5, 0.25, 0.75, 0.125, 0.375, 0.625, 0.875].flatMap((q) => [[from + (to - from) * q, at - 7], [from + (to - from) * q, at + fs + 4]]).filter(([, y]) => y > t + fs * 0.5 && y < b)
        const free = spots.filter(([q, y]) => !taken.some((k) => q + ww > k[0] && q < k[1] && y > k[2] - 2 && y - fs < k[3] + 2))
        const [q, y] = free.find(([q, y]) => !crosses(q - 3, y - fs, q + ww, y + fs * 0.25)) ?? free[0] ?? spots[0] ?? [from, at - 7]
        taken.push([q, q + ww, y - fs, y])
        const color = shaded.find(({ box: [x0, y0, x1, y1] }) => q + ww / 2 > x0 && q + ww / 2 < x1 && y > y0 && y < y1)?.color ?? st.background
        words = `<rect x="${(q - 3).toFixed(1)}" y="${(y - fs * 0.9).toFixed(1)}" width="${(ww + 2).toFixed(1)}" height="${(fs * 1.15).toFixed(1)}" fill="${esc(color)}"/>` + text(q, y, name, { tail: n, fill: st.text, weight: 500 })
      } else {
        const last = rows > 1 ? R : R - ahead(i), mid = Math.max(rows > 1 ? L + ww / 2 : edge + ww / 2, Math.min(at, last - ww / 2))
        edge = mid + ww / 2 + 16
        words = text(mid, t - 7 - (rows > 1 ? row++ : 0) * fs * 1.3, name, { tail: n, fill: st.text, weight: 500, anchor: 'middle' })
      }
      out.push(part('ref:' + x.id, `<line x1="${line[0]}" y1="${line[1]}" x2="${line[2]}" y2="${line[3]}" stroke="${esc(st.text)}" stroke-width="1.5" stroke-dasharray="${dashOf(x)}"/>` + words + grip))
    }
  }
  /** What an average refers to: totals when stacked, the emphasized series when there is one. */
  function leading() { return byRow || isStacked(s.type) ? [] : cols.filter((c) => strong(c.name)) }
  function averaged(): number {
    const lead = leading()
    return average(s, d, (lead.length ? lead : cols).map((c) => c.name))
  }

  function showNumbers() {
    if (thumb || !roomy || mk.numbers === 'off') return false
    return mk.numbers === 'on' || (isBar(s.type) && !isStacked(s.type) && cols.length === 1 && cats.length <= 16)
  }
  function showAxis() {
    if (thumb || s.values.axis === 'off') return false
    // Stacks leave out numbers that do not fit in their part, so their axis stays.
    return s.values.axis === 'on' || !(isBar(s.type) && !isStacked(s.type) && showNumbers())
  }

  /** Bars in either direction: `pos` walks the labels, `v` the values. */
  function bars(v: (n: number) => number, dom: [number, number], whole: number, start: (k: number) => number, horizontal: boolean, head = 0) {
    const stacked = isStacked(s.type), stick = s.type === 'bar-lollipop', band = whole - head
    const n = stacked ? 1 : cols.length
    const room = band * (mk.thickness / 100)
    const gap = n > 1 ? Math.min(2, room / n / 4) : 0
    const th = Math.min((room - gap * (n - 1)) / n, widest(band))
    const used = th * n + gap * (n - 1)
    const zero = v(Math.max(dom[0], Math.min(0, dom[1])))
    const fixed = thumb || !hasLines(s.type) ? [] : s.lines.flatMap((x) => { const n = refValue(x, averaged()); return n === null ? [] : [v(n)] })
    let across = fixed
    /** Moves a stretch of text past every target line that would run through it. */
    const clear = (lo: number, hi: number, way: number) => {
      let by = 0
      for (const m of [...across].sort((p, q) => (p - q) * way)) if (m > lo + by - 5 && m < hi + by + 5) by = way > 0 ? m + 7 - lo : m - 7 - hi
      return by
    }
    const beyond = (x: number, sg: number, lw: number) => { const by = sg > 0 ? clear(x, x + lw, 1) : clear(x - lw, x, -1), to = x + by; return to + lw > W - 4 && sg > 0 ? x : to - lw < 4 && sg < 0 ? x : to }
    cats.forEach((cat, k) => {
      const middle = start(k) + head + band / 2, marked: string[] = []
      across = fixed
      if (mk.track && !thumb && !stick) {
        const [a, z] = [v(dom[0]), v(dom[1])].sort((p, q) => p - q), wide = stacked ? used : used + 2, fill = esc(mix(st.background, st.muted, 0.1))
        out.push(horizontal ? `<rect x="${a}" y="${middle - wide / 2}" width="${z - a}" height="${wide}" rx="${mk.radius}" fill="${fill}"/>` : `<rect x="${middle - wide / 2}" y="${a}" width="${wide}" height="${z - a}" rx="${mk.radius}" fill="${fill}"/>`)
      }
      for (const q of overlays) {
        const a = q.a[k], b = q.b ? q.b[k] : a
        if (a === null || b === null) continue
        across = [...across, v(a), v(b)]
        const says = tipAttr(`${cat}\n${q.name}: ${num(a)}${q.b ? ` to ${num(b)}` : ''}`)
        marked.push(part('overlay:' + q.x.id, `<g${says}>${overlay(q, v(a), v(a), v(b), middle, q.b ? used : used + 6 * unit, horizontal)}</g>`))
      }
      /** Numbers stand past a range that starts on or near the end of the bar. */
      const past = (end: number, sg: number, room: number) => overlays.reduce((at, q) => {
        const a = q.a[k], b = q.b?.[k]
        if (a === null || b === null || b === undefined) return at
        const [near, far] = [v(a), v(b)].sort((p, q) => (p - q) * sg)
        return (near - at) * sg < room && (far - at) * sg > 0 ? far : at
      }, end)
      const acc = { up: 0, down: 0 }
      cols.forEach((c, j) => {
        const val = c.v[k]
        if (val === null) {
          // A gap that is not explained looks like a zero, or like a mistake.
          if (!thumb && !stacked && !steps && showNumbers()) out.push(horizontal ? text(zero + 7 * unit, start(k) + head + (band - used) / 2 + j * (th + gap) + th / 2 + fs * 0.35, '–') : text(start(k) + (band - used) / 2 + j * (th + gap) + th / 2, zero - 7 * unit, '–', { anchor: 'middle' }))
          return
        }
        const side = val < 0 ? 'down' : 'up'
        const from = stacked ? acc[side] : 0
        acc[side] = from + val
        const p1 = v(steps ? steps[k][1] : from + val)
        let p0 = steps ? v(steps[k][0]) : stacked ? v(from) : zero
        // Zero has no direction, so its number goes where a small rise would put it.
        const sg = Math.sign(p1 - p0) || (horizontal ? 1 : -1)
        if (stacked && from !== 0 && Math.abs(p1 - p0) > 3) p0 += sg * (thumb ? 0.75 : 1.5)
        const q = start(k) + head + (band - used) / 2 + (stacked ? 0 : j * (th + gap))
        const last = !stacked || !cols.slice(j + 1).some((x) => (x.v[k] ?? 0) * val > 0)
        const r = last ? Math.min(thumb ? 1 : mk.radius, th / 2, Math.abs(p1 - p0)) : 0
        const name = byRow ? cat : c.name
        const color = byRow ? colorOf(s, d, cat) : c.color
        const path = horizontal
          ? `M${p0},${q}H${p1 - sg * r}Q${p1},${q} ${p1},${q + r}V${q + th - r}Q${p1},${q + th} ${p1 - sg * r},${q + th}H${p0}Z`
          : `M${q},${p0}V${p1 - sg * r}Q${q},${p1} ${q + r},${p1}H${q + th - r}Q${q + th},${p1} ${q + th},${p1 - sg * r}V${p0}Z`
        spots.set(spotKey(cat, c.name), horizontal ? [p1, q + th / 2] : [q + th / 2, p1])
        const told = isShare(s.type) && published(s, cols.map((x) => x.name), totals[k]) ? c.raw[k]! : val
        const tip = tipAttr(`${cat}\n${c.name}: ${num(told)}`), ball = Math.min(thumb ? 2 : mk.dot, th / 2 + 2)
        let g = stick ? `<line x1="${p0}" y1="${q + th / 2}" x2="${p1}" y2="${q + th / 2}" stroke="${esc(color)}" stroke-width="${thumb ? 1 : mk.line}"/><circle cx="${p1}" cy="${q + th / 2}" r="${ball}" fill="${esc(color)}"${tip}/>` + (thumb ? '' : hit(Math.min(p0, p1), q, Math.abs(p1 - p0), th))
          : `<path d="${path}" fill="${esc(color)}"${tip}/>`
        if (steps && k < cats.length - 1 && !thumb) g += rule(val ? q + th : q, p1, q + band, p1, mix(st.muted, st.background, 0.4))
        if (showNumbers()) {
          const label = (steps && val > 0 && !closing[k] && k < steps.length - (adds ? 1 : 0) ? '+' : '') + num(told), lw = w(label, fs, 600), mid = (p0 + p1) / 2, len = Math.abs(p1 - p0)
          const within = mk.place === 'inside' && !stacked && !stick && (horizontal ? len > lw + 16 && th > fs * 1.05 : len > fs + 10 && th > lw + 4)
          // Where the number would start and end along the values, and how far a target line pushes it.
          const inner = horizontal ? (sg > 0 ? [p1 - 8 - lw, p1 - 8] : [p1 + 8, p1 + 8 + lw]) : sg < 0 ? [p1 + 4, p1 + fs + 4] : [p1 - fs - 8, p1 - 8]
          if (!within && !stacked) spots.set(spotKey(cat, c.name), horizontal ? [p1 + sg * (lw + 14 * unit), q + th / 2] : [q + th / 2, p1 + sg * (fs + 8 * unit)])
          const back = within ? clear(inner[0], inner[1], -sg) : 0, dodge = Math.abs(back) + inner[1] - inner[0] + 12 < len ? back : 0
          if (within) late.push(part('series:' + name, text(horizontal ? p1 - sg * 8 + dodge : q + th / 2, horizontal ? q + th / 2 + fs * 0.35 : (sg < 0 ? p1 + fs + 4 : p1 - 8) + dodge, label, { anchor: !horizontal ? 'middle' : sg > 0 ? 'end' : 'start', weight: 600, fill: onColor(color) })))
          else if (stacked) {
            if (horizontal ? len > lw + 10 && th > fs : len > fs + 6 && th > lw + 4)
              g += text(horizontal ? mid : q + th / 2, (horizontal ? q + th / 2 : mid) + fs * 0.35, label, { anchor: 'middle', weight: 600, fill: onColor(color) })
          } else if (horizontal) late.push(part('series:' + name, text(beyond(past(p1, sg, lw + 14) + sg * (stick ? ball + 6 : 7 * unit), sg, lw), q + th / 2 + fs * 0.35, label, { anchor: sg > 0 ? 'start' : 'end', weight: strong(name) ? 700 : 500, fill: st.text, halo: true })))
          else if (lw <= (n > 1 ? th + gap : band) * 1.02) late.push(part('series:' + name, text(q + th / 2, steps && sg > 0 && p1 - 2 < zero && p1 + fs * 1.3 + 4 * unit > zero ? p0 - 7 * unit : (() => { const e = past(p1, sg, fs + 12); return sg < 0 ? e - 7 * unit + clear(e - 7 * unit - fs * 0.8, e - 7 * unit, -1) : e + fs + 4 * unit + clear(e + 4 * unit, e + fs + 4 * unit, 1) })(), label, { anchor: 'middle', weight: strong(name) ? 700 : 500, fill: st.text, halo: true })))
        }
        out.push(part('series:' + name, g))
      })
      out.push(...marked)
    })
  }

  function labelRoom() {
    return thumb || !s.labels.show || above ? 0 : Math.min(Math.max(...cats.map((c) => w(sayCat(c), fs, strong(c) ? 700 : 400))) + mast + 12 * unit, (R - L) * 0.38)
  }
  /** The values of the panel being drawn when it stands on its own, and of the whole chart otherwise. */
  function scaleVals() { return split && s.free ? mates.flatMap((c) => c.v.filter((v) => v !== null)) : flatVals }
  function barNumbers() {
    return showNumbers() && !isStacked(s.type) ? Math.max(0, ...scaleVals().map((v) => w(num(v), fs, 700))) + 10 * unit + (s.type === 'bar-lollipop' ? mk.dot : 0) : 0
  }

  /** One chart per series on a shared scale. The title of each panel replaces the legend. */
  function panels() {
    const every = cols, box = [L, T, R, B], horizontal = isFlat(s.type), shared = dom
    const lab = horizontal ? labelRoom() : 0
    if (!thumb && s.values.title && !horizontal) { out.push(part('values', text(L, T + fs, s.values.title))); box[1] += fs * 1.8 }
    if (!thumb && (horizontal ? s.values.title : s.labels.title)) {
      out.push(part(horizontal ? 'values' : 'labels', text(R, B, horizontal ? s.values.title : s.labels.title, { anchor: 'end' })))
      box[3] -= fs * 1.5
    }
    if (!thumb && s.lines.length && hasLines(s.type)) {
      // Panels are too small to name a line in each, so they are named once above.
      let x = L
      for (const q of s.lines) {
        const val = refValue(q, 0)
        if (val === null) continue
        const own = q.value === 'average', name = q.label || (own ? 'Average of each' : 'Target'), n = own ? '' : num(val)
        out.push(part('ref:' + q.id, `<line x1="${x}" y1="${(box[1] + fs * 0.65).toFixed(1)}" x2="${x + fs * 1.8}" y2="${(box[1] + fs * 0.65).toFixed(1)}" stroke="${esc(st.text)}" stroke-width="1.5" stroke-dasharray="${dashOf(q)}"/>` + text(x + fs * 2.3, box[1] + fs, name, { tail: n, fill: st.text, weight: 500 })))
        x += fs * 4 + w(`${name}  ${n}`, fs, 700)
      }
      box[1] += fs * 2
    }
    const usual = { format, num }
    /** With a scale of its own, a panel has the unit and decimals of its own column too. */
    const units = (c: (typeof cols)[number]): typeof usual => {
      if (!s.free || thumb || isShare(s.type)) return usual
      const said = headingUnit(c.name), u = unitOf(s, c.name), none = !s.format.prefix && !s.format.suffix
      const own: Format = { ...s.format, years: isYears(c.name, c.v.filter((v) => v !== null)), ...(none && (u?.prefix || u?.suffix ? { prefix: u.prefix, suffix: u.suffix } : said === '%' ? { suffix: '%' } : /^[€$£¥]$/.test(said) ? { prefix: said } : {})) }
      return { format: own, num: formatter({ format: own }, c.v.filter((v) => v !== null)) }
    }
    const kinds = every.map((c) => headingUnit(c.name) || (unitOf(s, c.name)?.prefix ?? '') + (unitOf(s, c.name)?.suffix ?? '').trim()), several = new Set(kinds).size > 1
    /** Beside panels in other units, those in the same unit share a scale, so 3% is never drawn longer than 38%. */
    const sharing = (c: (typeof cols)[number]) => { const same = every.filter((_, i) => kinds[i] === kinds[every.indexOf(c)]); return several && !unlike({ series: same.map((q) => ({ name: q.name, col: 0, values: q.v })) }) ? same : [c] }
    const widestNumber = () => Math.max(...every.map((c) => { cols = [c]; mates = [c]; ({ format, num } = units(c)); const n = barNumbers(), both = c.v.some((v) => v !== null && v < 0) ? 2 : 1; cols = every; ({ format, num } = usual); return n * both }))
    const wide = box[2] - box[0] - lab, tall = box[3] - box[1], n = every.length
    const gap = thumb ? 2 : horizontal ? 28 : 20, slim = thumb ? 8 : horizontal ? 90 + widestNumber() : 100
    const most = Math.max(1, Math.min(n, Math.floor((wide + gap) / (slim + gap))))
    /** Size of the largest 3:2 plot that fits when this many panels share a row. */
    const plot = (k: number) => Math.min((wide - gap * (k - 1)) / k, (tall / Math.ceil(n / k) - fs * 4) * 1.5)
    const across = s.across && !thumb ? Math.min(s.across, n) : horizontal ? most : Array.from({ length: most }, (_, i) => i + 1).reduce((a, k) => (plot(k) > plot(a) ? k : a))
    const down = Math.ceil(n / across), pw = (wide - gap * (across - 1)) / across, ph = (tall - (thumb ? 2 : 12) * (down - 1)) / down
    const titles = every.map((c) => fitted(c.name, pw, 3)), head = thumb ? 0 : fs * (0.55 + 1.15 * Math.max(...titles.map((t) => t.length)))
    // In low panels the dates take the height that the values need, so only the lowest panel of each column has them.
    const under = fs * 1.25 + 8, low = !thumb && !horizontal && s.labels.show && down > 1 && isTime(cats) && ph - head - under < fs * 4, even = low ? (tall - under - 12 * (down - 1)) / down : ph
    every.forEach((c, i) => {
      ({ format, num } = units(c))
      undated = low && i + across < n
      const col = i % across, row = Math.floor(i / across)
      const x = box[0] + lab + col * (pw + gap)
      cols = [c]
      mates = s.free ? sharing(c) : []
      if (s.free) dom = domain(s, reach(s, { cats, series: mates.map((q) => ({ name: q.name, col: 0, values: q.v })) }))
      others = isLine(s.type) && !s.free ? every.filter((q) => q !== c) : []
      gutter = col === 0 ? lab : 0
      L = x - gutter; R = x + pw
      T = box[1] + row * (even + (thumb ? 2 : 12)); B = T + even + (low && !undated ? under : 0)
      if (!thumb) out.push(part('series:' + c.name, titles[i].map((t, j) => text(x, T + fs * (1 + 1.15 * j), t, { fill: st.text, weight: 600 })).join('')))
      T += head
      if (horizontal) flat(); else upright()
    })
    cols = every
    dom = shared;
    ({ format, num } = usual)
  }

  /** Horizontal layouts: bars and dot ranges. */
  function flat() {
    const lab = gutter ?? labelRoom()
    if (!thumb && s.labels.title && !split) { out.push(part('labels', text(L, T + fs, s.labels.title))); T += fs * 1.8 }
    let l = L + lab, r = R
    const named = refRows(R - L - lab)
    if (named) T += fs * (1.4 + (named - 1) * 1.3)
    const head = above ? fs * 1.5 : 0, slot = (B - T) / cats.length - head
    if (isBar(s.type) && !isStacked(s.type)) roomy = cols.length > 1 ? (slot * mk.thickness) / 100 / cols.length > fs * 0.9 : slot > fs * 1.05
    const seen = scaleVals(), after = seen.some((v) => v >= 0), before = seen.some((v) => v < 0)
    // Bars need a width of their own. When their numbers would take it, the axis says the values instead.
    if (barNumbers() * (+after + +before) > (r - l) * 0.7) roomy = false
    const axisShown = showAxis(), m = barNumbers()
    if (m) { r -= after ? m : 0; l += before ? m : 0 }
    /** The last value less the first, with its sign. A difference of shares is in points, not percent. */
    const gapOf = (k: number) => { const n = +(cols.at(-1)!.v[k]! - cols[0].v[k]!).toPrecision(12); return (n > 0 ? '+' : '') + formatter({ format: { ...format, suffix: format.suffix.trim() === '%' ? '' : format.suffix } }, flatVals)(n) }
    const gapRoom = s.type === 'dots' && mk.gap && !thumb && cols.length > 1 ? Math.max(w(mk.gapName, fs), ...cats.map((_, k) => (cols[0].v[k] === null || cols.at(-1)!.v[k] === null ? 0 : w(gapOf(k), fs, 700)))) + 18 * unit : 0
    if (gapRoom) { r -= gapRoom; if (mk.gapName) { out.push(part('marks', text(R, T + fs, mk.gapName, { anchor: 'end' }))); if (!named) T += fs * 1.6 } }
    if (s.type === 'dots' && !thumb) { l += mk.dot; r -= Math.max(mk.dot, 10) }
    if (axisShown) {
      // The last number is centred on its line, so it needs half its width beside the plot.
      const all = scaleLinear().domain(dom).ticks(s.values.ticks), last = all[all.length - 1] ?? dom[1], half = w(tickFormatter(format, all)(last)) / 2
      const share = (last - dom[0]) / (dom[1] - dom[0])
      if (share > 0) r = Math.min(r, l + ((split ? R + 8 : gapRoom ? r : W - Math.max(4, pad / 2)) - half - l) / share)
    }
    const v = scaleLinear().domain(dom).range([l, r]).clamp(isBar(s.type))
    const line = scaleLinear().domain(dom).range([l, r])
    let b = B
    if (axisShown) {
      b -= fs * 1.6
      if (s.values.title && !split) b -= fs * 1.4
      const { ticks, say } = ticksFor(v, s.values.ticks, true)
      const g = ticks.map((t) => {
        const half = w(say(t)) / 2, x = v(t)
        return (s.values.grid ? gridline(x, T, x, b) : '') + text(Math.min(x, W - 2 - half), b + fs * 1.4, say(t), { anchor: 'middle' })
      }).join('')
      out.push(part('values', hit(l, b, r - l, fs * 1.7) + g + (s.values.title && !split ? text(r, b + fs * 2.9, s.values.title, { anchor: 'end' }) : '')))
    }
    // Rows under a heading leave room for it, so every row knows where it starts.
    const heads = group ? order.map((i, k) => (k === 0 || group.values[i] !== group.values[order[k - 1]] ? group.values[i] || 'Other' : null)) : []
    const said = heads.filter((x) => x !== null).length, tall = thumb ? 2 : fs * 2.1
    const band = (b - T - said * tall) / cats.length
    const place = (k: number) => T + band * k + heads.slice(0, k + 1).filter((x) => x !== null).length * tall
    if (!thumb) {
      heads.forEach((x, k) => { if (x !== null) out.push(part('labels', text(L, place(k) - fs * 0.45, clip(x, R - L, 700), { fill: st.text, weight: 700 }) + (k ? rule(L, place(k) - tall + fs * 0.25, R, place(k) - tall + fs * 0.25, mix(st.muted, st.background, 0.6)) : ''))) })
      if (mk.rules) cats.forEach((_, k) => { if (k && !heads[k]) out.push(rule(L, place(k), R, place(k))) })
    }
    // Names above the bars start at the baseline, so the line leaves room for them.
    if (s.labels.line && !thumb && isBar(s.type) && dom[0] <= 0)
      for (const [y1, y2] of above ? cats.map((_, k) => [place(k) + head, place(k) + band]) : said ? cats.map((_, k) => [place(k), place(k) + band]) : [[T, b]]) out.push(rule(v(0), y1, v(0), y2, mix(st.muted, st.background, 0.4)))
    // Names get smaller before any of them is left out.
    const small = Math.max(Math.min(fs, 8), Math.min(fs, band / 1.15)), every = Math.ceil((small * 1.14) / band)
    if (lab) out.push(part('labels', hit(L, T, lab, b - T) + cats.map((c, k) => {
      if (k % every) return ''
      const lines = fitted(sayCat(c), lab - 10 - mast, Math.max(1, Math.min(3, Math.floor(band / (fs * 1.1)))))
      const right = s.labels.edge === 'right', y = place(k) + band / 2
      return (mast ? flag(c, right ? L + lab - 10 - fs * 1.4 : L, y - fs * 0.47, fs * 1.4, st.muted) : '') + lines.map((t, i) => text(right ? L + lab - 10 - mast : L + mast, place(k) + band / 2 + small * 0.35 + (i - (lines.length - 1) / 2) * fs * 1.1, t, { size: small, fill: st.text, weight: strong(c) ? 700 : 400, anchor: s.labels.edge === 'right' ? 'end' : 'start' })).join('')
    }).join('')))
    if (above) out.push(part('labels', cats.map((c, k) => (mast ? flag(c, L, place(k) + head * 0.85 - fs * 0.82, fs * 1.4, st.muted) : '') + text(L + mast, place(k) + head * 0.85, clip(sayCat(c), R - L - mast), { fill: st.text, weight: strong(c) ? 700 : 500 })).join('')))
    if (isBar(s.type)) { bars(v, dom, band, place, true, head); return refs(line, [l, T, r, b], false, averaged()) }

    // Two dots that stand one above the other need the height of both.
    const pairs = cats.some((_, k) => { const at = cols.flatMap((c) => (c.v[k] === null ? [] : [v(c.v[k]!)])).sort((a, b) => a - b); return at.some((x, i) => i > 0 && x - at[i - 1] < Math.min(mk.dot, band * 0.42) * 1.2) })
    cats.forEach((cat, k) => {
      const y = place(k) + band / 2
      const xs = cols.flatMap((c) => (c.v[k] === null ? [] : [v(c.v[k]!)]))
      if (!xs.length) return
      for (const c of cols) if (c.v[k] !== null) spots.set(spotKey(cat, c.name), [v(c.v[k]!), y])
      if (gapRoom && cols[0].v[k] !== null && cols.at(-1)!.v[k] !== null && k % every === 0) out.push(text(R, y + fs * 0.35, gapOf(k), { anchor: 'end', fill: st.text, weight: 700 }))
      // Many rows get smaller dots, so none covers the row next to it.
      const dot = thumb ? 2 : Math.max(1, Math.min(mk.dot, band * (pairs && !mk.arrow ? 0.27 : 0.42))), ring = thumb ? 0.5 : Math.min(2, dot * 0.3)
      const ends = mk.arrow && cols.length > 1 ? [cols[0].v[k], cols.at(-1)!.v[k]] : [null, null]
      if (ends[0] !== null && ends[1] !== null) {
        const [a, z] = [v(ends[0]), v(ends[1])], way = Math.sign(z - a), size = thumb ? 2 : Math.min(band * 0.3, 5 + mk.dot * 0.5), c = esc(cols.at(-1)!.color), tail = Math.min(size, Math.abs(z - a))
        out.push(part('series:' + cols.at(-1)!.name, `<path d="M${a.toFixed(1)},${y.toFixed(1)}H${(z - way * tail * 0.6).toFixed(1)}" stroke="${c}" stroke-width="${thumb ? 1 : Math.max(2, dot * 0.45).toFixed(1)}"/>${way ? `<path d="M${z.toFixed(1)},${y.toFixed(1)}l${(-way * tail * 1.5).toFixed(1)},${(-size).toFixed(1)}v${(size * 2).toFixed(1)}Z" fill="${c}"/>` : ''}<circle cx="${a}" cy="${y}" r="${thumb ? 1 : Math.max(2, dot * 0.5)}" fill="${esc(cols[0].color)}"/>` + hit(Math.min(a, z) - 6, y - band / 2, Math.abs(z - a) + 12, band, `${cat}\n${cols[0].name}: ${num(ends[0])}\n${cols.at(-1)!.name}: ${num(ends[1])}`)))
        if (showNumbers() && band > fs * 1.05) out.push(text(a - way * (dot * 0.5 + 6), y + fs * 0.35, num(ends[0]), { anchor: way < 0 ? 'start' : 'end' }), text(z + (way || 1) * 7, y + fs * 0.35, num(ends[1]), { anchor: way < 0 ? 'end' : 'start', fill: st.text, weight: 600 }))
        return
      }
      out.push(rule(Math.min(...xs), y, Math.max(...xs), y, mix(st.muted, st.background, 0.55), thumb ? 1.5 : Math.min(3, dot)))
      const [lo, hi] = [Math.min(...xs), Math.max(...xs)]
      // Dots that would hide each other stand one above the other.
      const size = dot, near = (x: number) => xs.filter((q) => Math.abs(q - x) < size * 1.2)
      const beside = new Map<number, number>()
      cols.forEach((c, j) => {
        if (c.v[k] === null) return
        const pile = near(v(c.v[k]!)).length, at = cols.slice(0, j).filter((q) => q.v[k] !== null && Math.abs(v(q.v[k]!) - v(c.v[k]!)) < size * 1.2).length
        beside.set(j, (at - (pile - 1) / 2) * Math.min(size * 2.3, (band - size * 2) / Math.max(1, pile - 1)))
      })
      cols.forEach((c, j) => {
        if (c.v[k] === null) return
        const x = v(c.v[k]!), label = num(c.v[k]!)
        let g = `<g${tipAttr(`${cat}\n${c.name}: ${label}`)}>${symbol(x, y + (beside.get(j) ?? 0), dot, c.color, { hollow: mk.hollow && !thumb, edge: ring })}</g>`
        if (showNumbers() && band > fs * 1.05 && (x === lo || x === hi)) g += text(x === hi ? x + mk.dot + 5 : x - mk.dot - 5, y + fs * 0.35, label, { anchor: x === hi ? 'start' : 'end', fill: st.text })
        out.push(part('series:' + c.name, g))
      })
    })
    refs(line, [l, T, r, b], false, averaged())
  }

  /** Vertical layouts: columns, lines, areas and slopes. */
  function upright() {
    const v = (log ? scaleLog() : scaleLinear()).domain(dom).range([Math.max(T + 1, B - fs * (undated ? 0.5 : split && isTime(cats) ? 2.2 : 3)), T])
    const { ticks, say } = ticksFor(v, s.values.ticks, false)
    const slope = s.type === 'slope'
    const colsType = isBar(s.type)
    let l = L, r = R
    if (!thumb && s.values.title && !slope && !split) { out.push(part('values', text(L, T + fs, s.values.title))); T += fs * 1.8 }
    const named = colsType && !thumb && !split && hasLines(s.type) ? s.lines.flatMap((x) => { const n = refValue(x, averaged()); return n === null ? [] : refWords(x, n, num).map((t) => w(t, fs, 500)) }) : []
    // Room for a short name on one line. A long one wraps, but its number always fits.
    const beside = named.length ? Math.max(Math.min(Math.max(...named) + 10, (R - L) * 0.2), ...named.filter((_, i) => i % 2).map((n) => n + 10)) : 0
    r -= beside
    if (colsType && !isStacked(s.type))
      roomy = Math.max(...flatVals.map((x) => w(num(x), fs, 600))) <= (cols.length > 1 ? Math.min(widest((r - l) / cats.length), (((r - l) / cats.length) * mk.thickness) / 100 / cols.length) : (r - l) / cats.length)
    const axis = showAxis() && !(slope && s.values.axis === 'auto')
    if (axis) l += Math.max(...ticks.map((t) => w(say(t)))) + 10
    // A series that stops early is named at the edge, but no value is made up for it.
    /** Lines whose highest and lowest value are written: the emphasized ones, or all. */
    const peaked = thumb || split || !mk.peaks || mk.numbers === 'on' || (s.type !== 'line' && s.type !== 'area') ? [] : cols.some((c) => strong(c.name)) ? cols.filter((c) => strong(c.name)) : cols
    const peaksOf = (c: (typeof cols)[number]) => { const own = c.v.filter((n) => n !== null), hi = Math.max(...own), lo = Math.min(...own); return hi > lo ? [hi, lo] : [] }
    const endLabel = (c: (typeof cols)[number]) => { const last = c.v[c.v.length - 1]; return [cols.length > 2 ? d.series.find((x) => x.col > 0 && x.col === -1 - (d.series.find((q) => q.name === c.name)?.col ?? 0))?.name ?? c.name : c.name, (slope || mk.numbers === 'on' || (peaked.includes(c) && peaksOf(c).some((n) => c.v.indexOf(n) === c.v.length - 1))) && last !== null ? num(last) : ''] }
    if (direct) r -= Math.min(Math.max(...(starred ? stars : cols).map((c) => w(endLabel(c).join(' '), fs, 700))) + 18, (R - L) * 0.35)
    if (slope && !thumb) l += Math.max(0, ...cols.map((c) => (c.v[0] === null ? 0 : w(num(c.v[0]))))) + 14
    if (colsType && showNumbers() && !isStacked(s.type)) T += fs + 6
    else if (!thumb && mk.numbers === 'on' && (s.type === 'line' || s.type === 'area')) T += fs * 1.6
    else if (axis) T += fs * 0.5

    // Label axis: wrap, then turn or thin out, so labels never collide or get cut without a sign.
    let b = B
    const step = colsType ? (r - l) / cats.length : (r - l) / Math.max(1, cats.length - 1)
    const ts = when && s.labels.spacing === 'auto' && !slope && cats.length > 2 ? order.map((i) => when[i]) : null
    const gaps = ts?.slice(1).map((t, i) => t - ts[i]) ?? []
    // Months differ by a day or three. Only real gaps in the dates change the spacing.
    const said = s.labels.dates === 'typed' ? null : writeDates(cats, s.labels.dates, s.format.locale)
    const names = said ?? cats.map(sayCat)
    const scaled = ts !== null && Math.min(...gaps) < Math.max(...gaps) * 0.85
    const columns = s.type === 'line' ? cols.filter((c) => s.series[c.name]?.columns) : []
    // Keep the outer columns inside the plot, even with irregular dates.
    const spacing = scaled ? (r - l) * Math.min(...gaps) / (ts[ts.length - 1] - ts[0]) : step
    const inset = columns.length ? Math.min((r - l) / 2, spacing / (2 * (1 + spacing / (r - l))), 48 * unit) : 0
    const pos = (k: number) => (colsType ? l + step * (k + 0.5) : cats.length === 1 ? (l + r) / 2
      : l + inset + (r - l - 2 * inset) * (scaled ? (ts[k] - ts[0]) / (ts[ts.length - 1] - ts[0]) : k / (cats.length - 1)))
    /** Too many dates for a label each, so months or years are marked where they begin. */
    const byCalendar = (span: (x: number, wide: number) => [number, number, string]) => {
      const at = slope ? null : ts ?? (when ? order.map((i) => when[i]) : timesOf(cats))
      if (!at || at.some((t, i) => i > 0 && t < at[i - 1])) return null
      const place = (t: number) => {
        if (colsType) return pos(at.indexOf(t))
        if (scaled) return l + ((r - l) * (t - at[0])) / (at[at.length - 1] - at[0])
        const k = at.findIndex((q) => q >= t)
        return k === 0 || at[k] === t ? pos(k) : pos(k - 1) + ((pos(k) - pos(k - 1)) * (t - at[k - 1])) / (at[k] - at[k - 1])
      }
      // Ticks between the closing days of months would name the month after each of them.
      return calendar(cats, at, s.labels.dates, s.format.locale, colsType || closesMonths(at))
        .map((list) => list.map((q) => ({ x: place(q.t), text: q.text, year: q.year })).filter((q, i, all) => !i || q.x > all[i - 1].x).map((q) => ({ ...q, span: span(q.x, Math.max(w(q.text), w(q.year ?? '', fs, 600))) })))
        .find((list) => list.length > 1 && list.every((q, i) => !i || q.span[0] - list[i - 1].span[1] >= fs)) ?? null
    }
    if (!thumb && s.labels.show && !undated) {
      // Edge labels turn inwards when the sheet has no room beside them, which leaves less for the rest.
      const tight = !colsType && [cats[0], cats[cats.length - 1]].some((c) => Math.min(w(c), step - 8) / 2 > (split ? 6 : pad - 4))
      const room = slope ? (r - l) / 2 - 8 : tight ? (step - 8) * (cats.length === 2 ? 0.5 : 2 / 3) : step - 8
      const wrapped = isTime(cats) ? null : names.map((c) => fitted(c, room, 4))
      const whole = wrapped?.every((ls) => !ls.some((t) => t.endsWith('…'))) ?? false
      const lines = wrapped && (whole || room >= fs * 5.5) ? wrapped : null
      const turned = !lines && !slope && !isTime(cats)
      const stack = turned ? Math.max(1, Math.min(3, Math.floor((step - 4) / (fs * 1.15)))) : 1
      const shown = lines ?? names.map((c) => (turned ? fitted(c, Math.min(fs * 10, (B - T) * 0.42), stack) : [clip(c, slope ? Math.min(room, fs * 10) : fs * (isTime(cats) ? 20 : 10))]))
      const deep = turned ? Math.max(...shown.flat().map((t) => w(t))) + fs * 0.6 : Math.max(...shown.map((x) => x.length)) * fs * 1.25
      const spanAt = (x: number, wide: number): [number, number, string] => {
        if (x - wide / 2 < L - 2) return [x, x + wide, 'start']
        return x + wide / 2 > Math.min(W - 4, R + (split ? 8 : pad)) ? [x - wide, x, 'end'] : [x - wide / 2, x + wide / 2, 'middle']
      }
      const spans = cats.map((_, k): [number, number, string] => turned ? [pos(k) - fs / 2, pos(k) + fs / 2, 'end'] : spanAt(pos(k), Math.max(...shown[k].map((t) => w(t, fs, strong(cats[k]) ? 700 : 400)))))
      const keep = lines ? cats.map(() => true) : thin(spans.map(([a, z]) => [a, z]), !scaled || Math.max(...gaps) < Math.min(...gaps) * 1.2, turned ? 2 : 10)
      // A short series names its first and last date instead, unless its dates are written for computers.
      const plan = (keep.includes(false) && (cats.length > 20 || (!said && cats.every((c) => /^\d{4}-\d\d/.test(c))))) || (said && new Set(said).size < said.length) ? byCalendar(spanAt) : null
      // Years stand in a row of their own under the months.
      const years = plan?.some((q) => q.year), tick = mix(st.muted, st.background, 0.4)
      b -= (plan ? fs * (years ? 2.55 : 1.25) : deep) + 8
      if (s.labels.title && !split) b -= fs * 1.5
      const g = plan ? plan.map((q, i) => rule(q.x, b, q.x, b + (q.year && i ? fs * 0.6 : 4), tick) + text(q.x, b + fs * 1.45, q.text, { anchor: q.span[2] }) + (q.year ? text(q.x, b + fs * 2.7, q.year, { anchor: q.span[2], weight: 600, fill: st.text }) : '')).join('') : cats.map((c, k) => {
        if (!keep[k] || (said && k > 0 && said[k - 1] === said[k])) return ''
        const style = { fill: strong(c) ? st.text : st.muted, weight: strong(c) ? 700 : 400, anchor: spans[k][2] }
        if (turned) return shown[k].map((t, i) => text(pos(k) + fs * 0.35 + (i - (shown[k].length - 1) / 2) * fs * 1.15, b + 8, t, { ...style, turn: true })).join('')
        return shown[k].map((t, i) => text(pos(k), b + fs * 1.45 + i * fs * 1.2, t, style)).join('')
      }).join('')
      if (s.labels.grid) out.push((plan ? plan.map((q) => q.x) : cats.flatMap((_, k) => (keep[k] ? pos(k) : []))).map((x) => gridline(x, T, x, b)).join(''))
      out.push(part('labels', hit(l, b + 2, r - l, B - b) + g + (s.labels.title && !split ? text(r, B, s.labels.title, { anchor: 'end' }) : '')))
    }
    b = Math.max(b, T + 8)
    // Keeps the lowest numbers clear of the labels below them.
    const lift = !thumb && (slope || (colsType && showNumbers() && !isStacked(s.type) && dom[0] < 0)) ? Math.min(fs * 1.2, (b - T) / 3) : 0
    v.range([b - lift, T])
    if (axis) {
      out.push(part('values', hit(L, T, l - L, b - T) + ticks.map((t) =>
        (s.values.grid ? gridline(l, v(t), r, v(t)) : '') + text(l - 10, v(t) + fs * 0.35, say(t), { anchor: 'end' })).join('')))
    }
    const base = v(Math.max(dom[0], Math.min(0, dom[1])))
    if (s.labels.line && !thumb && !slope) out.push(rule(l, base, r, base, mix(st.muted, st.background, 0.4)))
    if (!thumb && hasBands(s.type)) for (const x of s.bands) {
      const [i, j] = [cats.indexOf(x.from), cats.indexOf(x.to)].sort((p, q) => p - q)
      if (i < 0) continue
      const half = colsType ? step / 2 : 0, from = pos(i) - half, wide = Math.max(3, pos(j) + half - from)
      out.push(part('band:' + x.id, `<rect x="${from.toFixed(1)}" y="${T}" width="${wide.toFixed(1)}" height="${(b - T).toFixed(1)}" fill="${esc(mix(st.muted, st.background, 0.55))}" fill-opacity="0.35"/>`))
      const color = mix(st.background, mix(st.muted, st.background, 0.55), 0.35)
      shaded.push({ box: [from, T, from + wide, b], color })
      if (x.label) {
        // A label wider than its range runs on into free space, to the left when the range is at the right edge.
        const others = s.bands.filter((o) => o !== x).map((o) => [o.from, o.to].map((c) => cats.indexOf(c)).sort((p, q) => p - q)).filter((o) => o[0] >= 0)
        const after = Math.min(r, ...others.filter((o) => o[0] > i).map((o) => pos(o[0]) - half)) - from - 12
        const before = from + wide - 12 - Math.max(l, ...others.filter((o) => o[0] < i).map((o) => pos(o[1]) + half))
        const need = w(x.label, fs, 500) + 1, left = need > after && before > after
        late.push(part('band:' + x.id, fitted(x.label, Math.max(wide - 12, Math.min(need, left ? before : after)), 3).map((t, q) =>
          text(left ? from + wide - 6 : from + 6, T + fs * (1.1 + q * 1.15), t, { fill: st.muted, weight: 500, halo: need > wide - 12 ? true : color, anchor: left ? 'end' : 'start' })).join('')))
      }
    }
    if (!thumb && !split && hasBands(s.type)) {
      const time = timesOf(cats)
      const at = (typed: string) => {
        const k = cats.indexOf(typed)
        // In columns, a moment is where its column begins.
        if (k >= 0) return colsType ? l + step * k : pos(k)
        const t = time && typed.trim() ? momentIn(cats, typed) : null, j = t === null ? -1 : time!.findIndex((q) => q >= t)
        return j < 1 ? null : pos(j - 1) + ((pos(j) - pos(j - 1)) * (t! - time![j - 1])) / (time![j] - time![j - 1])
      }
      const boxes: number[][] = [], events = s.bands.flatMap((e) => { const x = e.to ? null : at(e.from); return x === null ? [] : [{ x, e }] }).sort((p, q) => p.x - q.x)
      for (const [i, { x, e }] of events.entries()) {
        const most = (r - l) * 0.28, word = Math.max(0, ...e.label.split(/\s+/).map((t) => w(t, fs, 600)))
        // Right of its line, or left where the next line or the end of the sheet is too near. Under other words when both are.
        const right = Math.min(events[i + 1]?.x ?? r + (direct ? 0 : pad / 2), r + pad / 2) - x - 12, before = x - (events[i - 1]?.x ?? l) - 12
        const left = right < word && before > right, near = left ? before : right, room = Math.min(most, near < word ? fs * 9 : near)
        const lines = e.label ? wrap(e.label, room, fs, 500) : [], ww = Math.max(0, ...lines.map((t) => w(t, fs, 600))), tall = lines.length * fs * 1.2, from = left ? x - 7 - ww : x + 7
        let y = T
        for (const q of boxes) if (from < q[1] + 6 && from + ww > q[0] - 6 && y < q[3] + 2 && y + tall > q[2]) y = q[3] + 4
        boxes.push([from, from + ww, y, y + tall])
        taken.push([from, from + ww, y, y + tall])
        late.push(part('band:' + e.id, `<line x1="${x.toFixed(1)}" y1="${T}" x2="${x.toFixed(1)}" y2="${b.toFixed(1)}" stroke="${esc(st.text)}" stroke-width="${unit}" stroke-dasharray="${2 * unit} ${3 * unit}"/>` + hit(x - 5, T, 10, b - T) + styled(left ? x - 7 : x + 7, (i) => y + fs * (0.85 + i * 1.2), lines, { fill: st.text, weight: 500, anchor: left ? 'end' : 'start', halo: true })))
      }
    }
    if (slope && !thumb) out.push(rule(l, T, l, b) + rule(r, T, r, b))
    const line0 = v.copy()
    if (colsType) { bars(v.clamp(true), dom, step, (k) => l + step * k, false); return refs(line0, [l, T, r, b], true, averaged(), num, beside) }

    const curve = { straight: curveLinear, smooth: curveMonotoneX, step: curveStep }[mk.curve]
    const acc = { up: cats.map(() => 0), down: cats.map(() => 0) }
    const ends: { c: (typeof cols)[number]; x: number; y: number }[] = []
    const ahead = s.type === 'line' || s.type === 'area' ? cats.indexOf(mk.forecast) : -1, whenOf = (k: number) => cats[k] + (ahead > 0 && k >= ahead ? ', forecast' : '')
    const strokes: string[] = [], front: string[] = [], edges: string[] = []
    if (!split) for (const q of fills) {
      // Where the lines cross, a point is added, so each side can have its own color.
      const pts = cats.flatMap((_, k) => {
        const a = q.a[k], z = q.b[k], a0 = q.a[k - 1], z0 = q.b[k - 1]
        const here = [{ x: pos(k), a, b: z }]
        if (a == null || z == null || a0 == null || z0 == null || (a - z) * (a0 - z0) >= 0) return here
        const share = (a0 - z0) / (a0 - z0 - (a - z)), at = a0 + (a - a0) * share
        return [{ x: pos(k - 1) + (pos(k) - pos(k - 1)) * share, a: at, b: at }, ...here]
      })
      const shape = (keep: (d: number) => boolean) => area<(typeof pts)[number]>().defined((p) => p.a !== null && p.b !== null && keep(p.a - p.b)).curve(curve).x((p) => p.x).y0((p) => v(p.b!)).y1((p) => v(p.a!))(pts) ?? ''
      const paint = (d: string, color: string) => `<path d="${d}" fill="${esc(color)}" fill-opacity="${q.x.strength / 100}"/>`
      const tiny = (n: number, sign: number) => n * sign >= -1e-9
      out.push(part('fill:' + q.x.id, q.x.below ? paint(shape((n) => tiny(n, 1)), q.color) + paint(shape((n) => tiny(n, -1)), q.x.below) : paint(shape(() => true), q.color)))
    }
    for (const c of others) out.push(`<path d="${line<number | null>().defined((x) => x !== null).curve(curve).x((_, k) => pos(k)).y((x) => v(x!))(c.v)}" fill="none" stroke="${esc(mix(st.muted, st.background, 0.65))}" stroke-width="1"/>`)
    // Without one of its layers a pile has no true height, so all of it stops where a value is missing between two others.
    const stacked = s.type === 'area-stacked', holes = cats.map((_, k) => stacked && cols.some((c) => c.v[k] === null && c.v.slice(0, k).some((n) => n !== null) && c.v.slice(k + 1).some((n) => n !== null)))
    for (const c of cols) {
      const before = { up: [...acc.up], down: [...acc.down] }
      const pts = c.v.map((val, k) => {
        if (!stacked) return { k, y0: dom[0] > 0 ? dom[0] : 0, y1: val, val }
        const pile = acc[(val ?? 0) < 0 ? 'down' : 'up'], y0 = pile[k]
        pile[k] += val ?? 0
        return { k, y0, y1: val === null ? null : pile[k], val }
      })
      const ok = (p: (typeof pts)[number]): p is (typeof pts)[number] & { y1: number } => p.y1 !== null && !holes[p.k]
      for (const p of pts) if (ok(p) && p.val !== null) spots.set(spotKey(cats[p.k], c.name), [pos(p.k), v(p.y1)])
      const own = s.series[c.name] ?? {}
      const lw = thumb ? 1.5 : (own.width ?? (behind(c.name) ? Math.max(1, mk.line * 0.45) : mk.line)) + (strong(c.name) ? 0.75 : 0)
      let g = ''
      if (s.type.startsWith('area')) {
        const a = area<(typeof pts)[number]>().defined(ok).curve(curve).x((p) => pos(p.k)).y0((p) => v(p.y0)).y1((p) => v(p.y1!))
        // Below zero is stacked on its own side, so layers never cross.
        const sides = !stacked || !c.v.some((x) => x !== null && x < 0) ? [pts]
          : ([[1, 'up'], [-1, 'down']] as const).map(([sg, side]) => pts.map((p) => (p.val === null || p.val * sg >= 0 ? p : { ...p, y0: before[side][p.k], y1: before[side][p.k] })))
        const fade = !stacked && mk.fade ? `fade-${++fades}` : ''
        if (fade) {
          // Strongest at the values furthest from zero, on both sides of it, and even with a plain fill on average.
          const own = c.v.filter((n) => n !== null), zero = Math.max(dom[0], Math.min(0, dom[1])), hi = Math.max(zero, ...own), lo = Math.min(zero, ...own), most = Math.min(1, (mk.fill / 100) * 1.8)
          const stop = (n: number, share: number) => `<stop offset="${((hi - n) / (hi - lo || 1)).toFixed(3)}" stop-color="${esc(c.color)}" stop-opacity="${(most * share).toFixed(2)}"/>`
          g += `<linearGradient id="${fade}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${v(hi).toFixed(1)}" y2="${(v(lo) + (hi === lo ? 1 : 0)).toFixed(1)}">${hi > zero ? stop(hi, 1) : ''}${stop(zero, 0)}${lo < zero ? stop(lo, 1) : ''}</linearGradient>`
        }
        g += `<path d="${sides.map((x) => a(mk.join && !stacked ? x.filter(ok) : x)).join('')}" fill="${fade ? `url(#${fade})` : esc(c.color)}"${stacked || fade ? '' : ` fill-opacity="${mk.fill / 100}"`}/>`
        if (stacked) {
          // Layers are told apart by a line in their own colour. A line in the background colour would eat into narrow peaks.
          const top = (sg: number) => line<(typeof pts)[number]>().defined((p) => ok(p) && [p.k - 1, p.k, p.k + 1].some((i) => (c.v[i] ?? 0) * sg > 0)).curve(curve).x((p) => pos(p.k)).y((p) => v(p.y1!))
          edges.push(`<path d="${(sides.length > 1 ? sides.map((x, i) => top(i ? -1 : 1)(x) ?? '') : [top(1)(pts) ?? '']).join('')}" fill="none" stroke="${esc(mix(c.color, st.text, 0.35))}" stroke-width="${thumb ? 0.5 : 1}" stroke-linejoin="round" pointer-events="none"/>`)
          // A point with a gap on both sides has no width, so it is drawn as a thin column.
          const none = (k: number) => c.v[k] == null || holes[k]
          for (const p of pts) if (p.val && ok(p) && none(p.k - 1) && none(p.k + 1)) g += `<path d="M${pos(p.k)},${v(p.y0)}V${v(p.y1!)}" stroke="${esc(c.color)}" stroke-width="${thumb ? 2 : 6}"/>`
        }
      }
      const slot = columns.indexOf(c)
      if (slot >= 0) {
        const width = inset * 1.65 / columns.length
        for (const q of pts) if (q.val !== null) {
          const x = pos(q.k) + (slot - columns.length / 2 + 0.05) * width
          const tip = live ? tipAttr(`${whenOf(q.k)}\n${c.name}: ${num(q.val)}`) : ''
          g += `<rect x="${x}" y="${Math.min(v(0), v(q.val))}" width="${width * 0.9}" height="${Math.abs(v(0) - v(q.val))}" fill="${esc(c.color)}" fill-opacity="${ahead > 0 && q.k >= ahead ? 0.32 : 0.62}"${tip}/>`
        }
      } else if (!stacked) {
        const p = line<(typeof pts)[number]>().defined(ok).curve(curve).x((q) => pos(q.k)).y((q) => v(q.y1!))(mk.join ? pts.filter(ok) : pts)
        const dash = own.dash === 'dashed' ? `${lw * 3} ${lw * 2.4}` : own.dash === 'dotted' ? `0.1 ${lw * 2.2}` : ''
        const drawnLine = (d: string, dash: string) => `<path d="${d}" fill="none" stroke="${esc(c.color)}" stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`
        if (ahead > 0) {
          const run = (keep: (k: number) => boolean) => line<(typeof pts)[number]>().defined(ok).curve(curve).x((q) => pos(q.k)).y((q) => v(q.y1!))(pts.filter((q) => keep(q.k) && (!mk.join || ok(q)))) ?? ''
          g += drawnLine(run((k) => k < ahead), dash) + drawnLine(run((k) => k >= ahead - 1), `${lw * 1.4} ${lw * 2.2}`)
        } else g += drawnLine(p ?? '', dash)
        if (o.edit) g += `<path d="${p}" fill="none" stroke="transparent" stroke-width="16"/>`
      }
      for (const q of pts) if (slot < 0 && ok(q) && q.val !== null && !thumb) {
        const alone = c.v[q.k - 1] == null && c.v[q.k + 1] == null, end = mk.ends && c.v.slice(q.k + 1).every((n) => n === null)
        if ((mk.points || slope || alone || end) && !stacked) g += symbol(pos(q.k), v(q.y1), lw + (end ? 3 : 2), c.color, { hollow: mk.hollow, edge: 1.5 })
        if (live) g += `<circle cx="${pos(q.k)}" cy="${v(q.y1)}" r="9" fill="transparent"${tipAttr(`${whenOf(q.k)}\n${c.name}: ${num(q.val)}`)}${isPlain(s) ? ` data-c="${esc(c.color)}"${split ? ' data-p=""' : ''}` : ''}/>`
      }
      const lastPt = pts.findLast(ok)
      if (lastPt && !(behind(c.name) && cols.length > 2)) ends.push({ c, x: pos(lastPt.k), y: stacked ? (v(lastPt.y0) + v(lastPt.y1!)) / 2 : v(lastPt.y1!) })
      ;(slot >= 0 ? out : strong(c.name) ? front : strokes).push(part('series:' + c.name, g))
    }
    // Lower layers last, so an empty layer above does not hide their edge.
    out.push(...strokes, ...front, ...edges.reverse())
    strands = stacked ? [] : cols.flatMap((c) => { const pts = c.v.flatMap((n, k) => (n === null ? [] : [[pos(k), v(n)]])); return pts.slice(1).map((p, i) => [...pts[i], ...p]) })
    refs(line0, [l, T, r, b], true, averaged())
    /** A dot on a line with its value, over or under it. */
    const tagged = (c: (typeof cols)[number], k: number, over: boolean, own = '') => {
      const n = c.v[k]!, label = own || num(n), y = v(n), dot = columns.includes(c) ? '' : symbol(pos(k), y, (s.series[c.name]?.width ?? mk.line) + 2, c.color, { hollow: mk.hollow, edge: 1.5 })
      // The name at the end of the line has its number already.
      if (!own && direct && k === c.v.length - 1) return dot
      const lines = wrap(label, Math.max(fs * 9, (r - l) * 0.25), fs, 700), half = Math.max(...lines.map((t) => w(t, fs, 700))) / 2, x = Math.max(l + half - 4, Math.min(pos(k), W - 4 - half)), more = (lines.length - 1) * fs * 1.15
      const free = (q: number) => q - more - fs * 0.8 > T - fs * 1.6 && q < b - 2 && !taken.some((t) => x + half + 3 > t[0] && x - half - 3 < t[1] && q > t[2] - 1 && q - more - fs * 0.8 < t[3] + 1)
      const up = y - fs * 0.8, down = y + fs * 1.5 + more, spot = (over ? [up, down] : [down, up]).find(free) ?? (own ? up : undefined)
      if (spot === undefined) return dot
      taken.push([x - half, x + half, spot - more - fs * 0.8, spot])
      return dot + lines.map((t, i) => text(x, spot - more + i * fs * 1.15, t, { anchor: 'middle', weight: 700, fill: cols.length > 1 ? mix(c.color, st.text, 0.25) : st.text, halo: true })).join('')
    }
    if (!thumb && !split && hasPoints(s.type)) for (const p of s.points) {
      const c = cols.find((q) => q.name === p.col), k = cats.indexOf(p.row)
      if (c && k >= 0 && c.v[k] !== null) out.push(part('series:' + c.name, tagged(c, k, !((c.v[k - 1] ?? -Infinity) > c.v[k]! && (c.v[k + 1] ?? -Infinity) > c.v[k]!), p.text)))
    }
    for (const c of peaked) out.push(part('series:' + c.name, peaksOf(c).map((n, i) => (s.points.some((p) => p.col === c.name && p.row === cats[c.v.indexOf(n)]) ? '' : tagged(c, c.v.indexOf(n), !i))).join('')))
    if (!thumb && mk.numbers === 'on' && (s.type === 'line' || s.type === 'area') && (mk.all || !direct)) {
      // Emphasized series first, so theirs are kept where there is no room for all.
      for (const c of [...cols].sort((p, q) => +strong(q.name) - +strong(p.name))) out.push(part('series:' + c.name, c.v.map((n, k) => {
        if (n === null || (direct && k === c.v.length - 1)) return ''
        const label = num(n), half = w(label, fs - 1, 600) / 2, x = Math.max(l + half - 4, Math.min(pos(k), W - 4 - half)), y = v(n)
        // Under a dip, over everything else, and on the other side when that is taken.
        const dip = (c.v[k - 1] ?? -Infinity) > n && (c.v[k + 1] ?? -Infinity) > n, over = y - fs * 0.7, under = y + fs * 1.45
        const near = cols.flatMap((o) => (o === c || o.v[k] === null ? [] : [v(o.v[k]!)]))
        const spot = (dip ? [under, over] : [over, under]).find((q) => q < b - 2 && !near.some((m) => m > q - fs - 1 && m < q + 3) && !taken.some((t) => x + half + 3 > t[0] && x - half - 3 < t[1] && q > t[2] - 1 && q - fs * 0.8 < t[3] + 1))
        if (spot === undefined) return ''
        taken.push([x - half, x + half, spot - fs * 0.8, spot])
        return text(x, spot, label, { size: fs - 1, anchor: 'middle', weight: strong(c.name) ? 700 : 600, fill: cols.length > 1 ? mix(c.color, st.text, 0.35) : st.text, halo: true })
      }).join('')))
    }

    /** Push labels apart just enough to read, with a leader when one moves. */
    const spread = (items: { y: number }[]) => {
      const gap = fs * 1.2
      const sorted = [...items].sort((p, q) => p.y - q.y).map((it) => ({ it, y: it.y }))
      for (let i = 1; i < sorted.length; i++) sorted[i].y = Math.max(sorted[i].y, sorted[i - 1].y + gap)
      const over = sorted.length ? sorted[sorted.length - 1].y - b : 0
      if (over > 0) {
        sorted[sorted.length - 1].y -= over
        for (let i = sorted.length - 2; i >= 0; i--) sorted[i].y = Math.min(sorted[i].y, sorted[i + 1].y - gap)
      }
      return new Map(sorted.map((x) => [x.it, x.y]))
    }
    /** Shortens the name when it has to, never the number. */
    const tail = (c: (typeof cols)[number], room: number) => {
      const [name, n] = endLabel(c)
      return [s.legend === 'none' ? '' : clip(name, room - (n ? w(' ' + n, fs, 600) : 0), 600), n]
    }
    if (direct) {
      // More names than fit in the height: emphasized ones first, then the largest.
      const most = Math.max(1, Math.floor((b - T) / (fs * 1.2)))
      const shown = ends.filter((e) => !starred || strong(e.c.name)).sort((p, q) => +strong(q.c.name) - +strong(p.c.name) || p.y - q.y).slice(0, most)
      const at = spread(shown)
      for (const e of shown) {
        const y = at.get(e)!
        const moved = Math.abs(y - e.y) > 3
        out.push(part('series:' + e.c.name, (moved ? rule(r + 2, e.y, r + 9, y, e.c.color) : '') +
          (e.x < r - 1 ? `<line x1="${e.x + 6}" y1="${e.y}" x2="${r}" y2="${e.y}" stroke="${esc(mix(st.muted, st.background, 0.6))}"/>` : '') +
          text(r + 12, y + fs * 0.35, tail(e.c, R - r - 10)[0], { tail: tail(e.c, R - r - 10)[1], fill: strong(e.c.name) || !s.highlight.length ? st.text : st.muted, weight: strong(e.c.name) ? 700 : 500 })))
      }
    }
    if (slope && !thumb) {
      const starts = cols.flatMap((c) => (c.v[0] === null ? [] : [{ c, y: v(c.v[0]!) }]))
        .sort((p, q) => +strong(q.c.name) - +strong(p.c.name) || p.y - q.y).slice(0, Math.max(1, Math.floor((b - T) / (fs * 1.2))))
      const at = spread(starts)
      for (const e of starts) out.push(part('series:' + e.c.name, (Math.abs(at.get(e)! - e.y) > 3 ? rule(l - 9, at.get(e)!, l - 2, e.y, e.c.color) : '') + text(l - 12, at.get(e)! + fs * 0.35, num(e.c.v[0]!), { anchor: 'end', fill: st.text })))
    }
  }

  function scatter() {
    const [cx, cy] = [cols[0], cols[1] ?? cols[0]]
    const cr = mk.size ? cols.find((c) => c.name === mk.size) : undefined
    const nums = (c: typeof cx) => c.v.filter((x): x is number => x !== null)
    const x = (logs(sideways(s), nums(cx)) ? scaleLog() : scaleLinear()).domain(domain(sideways(s), nums(cx)))
    const y = (log ? scaleLog() : scaleLinear()).domain(dom)
    // Each axis has the unit of its own column.
    const own = (c: typeof cx): Spec['format'] => { const u = s.format.prefix || s.format.suffix ? null : unitOf(s, c.name); return u ? { ...s.format, prefix: u.prefix, suffix: u.suffix } : s.format }
    const fx = formatter({ format: own(cx) }, nums(cx)), fy = formatter({ format: own(cy) }, nums(cy))
    const big = cr ? Math.max(0, ...nums(cr)) || 1 : 1
    /** Area follows the value. Zero, negative and missing sizes are drawn as a small ring. */
    const radius = (n: number) => Math.max(thumb ? 1.5 : 2.5, Math.sqrt(n / big) * Math.min(mk.dot * 3.5, Math.min(W, H) * 0.08 * (mk.dot / 6)))
    const edge = cr && !thumb ? radius(big) : 0
    let l = L, b = B
    if (!thumb) {
      let key = 0
      if (cr) {
        // What the sizes mean, with round numbers from the data's own range.
        const steps = scaleLinear().domain([0, big]).ticks(4).filter((t) => t > 0), pair = [...new Set([steps[0], steps.at(-1)!])]
        const items = pair.map((n) => ({ r: radius(n), t: formatter(s, pair)(n) })).reverse()
        const g: string[] = []
        const tall = Math.max(fs * 1.4, items[0].r * 2)
        let at = R
        for (const it of items) {
          at -= w(it.t)
          g.push(text(at, T + tall / 2 + fs * 0.35, it.t), `<circle cx="${at - 6 - it.r}" cy="${T + tall / 2}" r="${it.r}" fill="none" stroke="${esc(st.muted)}"/>`)
          at -= it.r * 2 + 18
        }
        const name = clip(cr.name, Math.max(40, at - L - w(s.values.title || cy.name) - 16))
        out.push(part('marks', g.join('') + text(at, T + tall / 2 + fs * 0.35, name, { anchor: 'end', fill: st.text })))
        key = tall + 8
      }
      T += Math.max(0, key - fs * 1.8)
      out.push(part('values', text(L, T + fs, clip(s.values.title || cy.name, R - L))))
      T += fs * 2
      b -= s.labels.show ? fs * 3.1 : 0
    }
    y.range([b - edge, T + edge])
    const ys = ticksFor(y, s.values.ticks, false, own(cy))
    if (!thumb && s.values.axis !== 'off') l += Math.max(...ys.ticks.map((t) => w(ys.say(t)))) + 10
    x.range([l + edge, R - Math.max(edge, thumb ? 0 : 8)])
    const xs = ticksFor(x, 6, true, own(cx), false)
    if (!thumb && s.values.axis !== 'off') out.push(part('values', hit(L, T, l - L, b - T) + ys.ticks.map((t) =>
      (s.values.grid ? gridline(l, y(t), R, y(t)) : '') + text(l - 10, y(t) + fs * 0.35, ys.say(t), { anchor: 'end' })).join('')))
    if (!thumb && s.labels.show) out.push(part('labels', hit(l, b, R - l, B - b) + xs.ticks.map((t) =>
      (s.values.grid ? gridline(x(t), T, x(t), b) : '') + text(Math.min(x(t), W - 4 - w(xs.say(t)) / 2), b + fs * 1.5, xs.say(t), { anchor: 'middle' })).join('') +
      text(R, b + fs * 3, clip(s.labels.title || cx.name, R - L), { anchor: 'end' })))
    refs(y, [l, T, R, b], true, average(s, d, [cy.name]), fy)
    const taken: [number, number, number, number][] = []
    const free = (box: [number, number, number, number]) => taken.every((q) => box[2] < q[0] || box[0] > q[2] || box[3] < q[1] || box[1] > q[3])
    const pts = cats.flatMap((cat, k) => {
      const vx = cx.v[k], vy = cy.v[k]
      if (vx === null || vy === null) return []
      const size = cr?.v[k] ?? 0, hollow = !!cr && size <= 0
      const rad = (thumb ? (cr ? 0.2 : 0.3) : 1) * (hollow ? 3 : cr ? radius(size) : mk.dot)
      const p = { k, cat, hollow, X: x(vx), Y: y(vy), rad, tip: `${cat}\n${cx.name}: ${fx(vx)}\n${cy.name}: ${fy(vy)}${cr && cr.v[k] !== null ? `\n${cr.name}: ${num(cr.v[k]!)}` : ''}` }
      spots.set(spotKey(cat, cy.name), [p.X, p.Y])
      taken.push([p.X - rad, p.Y - rad, p.X + rad, p.Y + rad])
      return [p]
    }).sort((p, q) => q.rad - p.rad)
    const labels: string[] = [], walked: [number, number][] = []
    // The straight line closest to all points, over the range they cover.
    if (mk.trend && pts.length > 2) {
      // Measured on the sheet, so the line is straight and closest on either kind of scale.
      const pairs = pts.map((p) => [p.X, p.Y])
      const mean = (i: number) => pairs.reduce((a, q) => a + q[i], 0) / pairs.length, [mx, my] = [mean(0), mean(1)]
      const varies = pairs.reduce((a, q) => a + (q[0] - mx) ** 2, 0)
      const slope = pairs.reduce((a, q) => a + (q[0] - mx) * (q[1] - my), 0) / varies
      if (varies > 0) {
        const at = (n: number) => my + slope * (n - mx), [lo, hi] = [T, b]
        // Stay inside the axis when the line is steep.
        const reachX = (n: number) => (slope === 0 ? n : at(n) > hi ? mx + (hi - my) / slope : at(n) < lo ? mx + (lo - my) / slope : n)
        const [a, z] = [Math.min(...pairs.map((q) => q[0])), Math.max(...pairs.map((q) => q[0]))].map(reachX)
        out.push(part('marks', `<line x1="${a}" y1="${at(a)}" x2="${z}" y2="${at(z)}" stroke="${esc(st.text)}" stroke-width="${thumb ? 0.75 : 2}" stroke-linecap="round"/>`))
      }
    }
    if (mk.path && pts.length > 1 && !thumb) {
      const at = new Map(pts.map((p) => [p.k, p])), run = d.cats.flatMap((_, i) => at.get(order.indexOf(i)) ?? [])
      run.slice(1).forEach((p, i) => { const q = run[i], n = Math.ceil(Math.hypot(p.X - q.X, p.Y - q.Y) / 4); for (let j = 0; j <= n; j++) walked.push([q.X + ((p.X - q.X) * j) / n, q.Y + ((p.Y - q.Y) * j) / n]) })
      out.push(part('marks', `<path d="${run.map((p, i) => `${i ? 'L' : 'M'}${p.X.toFixed(1)},${p.Y.toFixed(1)}`).join('')}" fill="none" stroke="${esc(mix(st.muted, st.background, 0.35))}" stroke-width="${Math.max(1.5, unit * 1.5)}" stroke-linejoin="round"/>`))
    }
    for (const p of pts) {
      const c = colorOf(s, d, p.cat)
      let g = p.hollow ? `<circle cx="${p.X}" cy="${p.Y}" r="${p.rad}" fill="none" stroke="${esc(c)}" stroke-width="${thumb ? 0.4 : 1.5}"/>` : symbol(p.X, p.Y, p.rad, c, { hollow: mk.hollow && !thumb, edge: thumb ? 0.4 : 1.5, opacity: (mk.solid / 100) * (cr ? 0.83 : 1) })
      if (live) g += `<circle cx="${p.X}" cy="${p.Y}" r="${Math.max(12, p.rad)}" fill="transparent"${tipAttr(p.tip)}/>`
      out.push(part('series:' + p.cat, g))
      if (thumb || mk.numbers === 'off') continue
      const off = p.rad + 5
      const spots = [...new Set([sayCat(p.cat), clip(sayCat(p.cat), fs * 12, 500)])].flatMap((name) => { const ww = w(name, fs, 500); return [[p.X + off, p.Y], [p.X - off - ww, p.Y], [p.X - ww / 2, p.Y - off - fs * 0.4], [p.X - ww / 2, p.Y + off + fs * 0.5],
        ...[[0, -1], [0, 1], [-ww, -1], [-ww, 1]].map(([dx, dy]) => [p.X + dx + Math.sign(dx || 1) * off * 0.6, p.Y + dy * (off * 0.6 + fs * 0.45)])]
        .map(([lx, ly]) => ({ lx, ly, name, box: [lx, ly - fs * 0.6, lx + ww, ly + fs * 0.5] as [number, number, number, number] })) })
      const open = spots.filter(({ box }) => box[0] > l && box[2] < R && box[1] > T - fs * 0.6 && box[3] < b + 3 && free(box))
      // A name beside the joining line is easier to read than one on it.
      const spot = open.find(({ box }) => !walked.some(([X, Y]) => X > box[0] - 1 && X < box[2] + 1 && Y > box[1] && Y < box[3])) ?? open[0] ?? (strong(p.cat) ? spots[0] : null)
      if (spot && (strong(p.cat) || !s.highlight.length)) {
        const { lx, ly, name } = spot
        taken.push(spot.box)
        labels.push(part('series:' + p.cat, text(lx, ly + fs * 0.35, name, { fill: st.text, weight: strong(p.cat) ? 700 : 400, halo: true })))
      }
    }
    out.push(...labels)
  }

  function donut() {
    const real = cols[0].v.map((v) => Math.max(0, v ?? 0))
    // Slivers cannot be told apart, so the smallest join one slice that says how many it holds.
    const parts = real.filter(Boolean).length, sum = real.reduce((a, v) => a + v, 0)
    const large = new Set(real.map((_, k) => k).sort((p, q) => real[q] - real[p]).slice(0, 11).filter((k, i) => i < 3 || real[k] >= sum * 0.02))
    const kept = real.map((_, k) => k).filter((k) => parts <= 12 || large.has(k))
    const rest = parts > 12 ? sum - kept.reduce((a, k) => a + real[k], 0) : 0
    const names = [...kept.map((k) => cats[k]), ...(rest ? [`${parts - kept.length} others`] : [])]
    const vals = [...kept.map((k) => real[k]), ...(rest ? [rest] : [])]
    const shade = (k: number) => (k < kept.length ? colorOf(s, d, names[k]) : mix(st.muted, st.background, 0.4))
    const total = vals.reduce((a, b) => a + b, 0) || 1
    const side = thumb ? 0 : fs * 1.8
    const labelled = !thumb && s.legend !== 'none'
    const rad = Math.max(8, Math.min((B - T) / 2 - side, (R - L) / 2 - (labelled ? Math.min(Math.max(...names.map((n) => w(n + ' 100%', fs, 600))) + 28, (R - L) * 0.3) : 0)))
    const cx = (L + R) / 2, cy = (T + B) / 2
    const make = arc<{ a: number; b: number }>().innerRadius(rad * (mk.hole / 100)).outerRadius(rad)
      .startAngle((q) => q.a).endAngle((q) => q.b).cornerRadius(thumb ? 0 : Math.min(mk.radius, 8))
    const share = (n: number) => percent(s.format.locale, n), own = published(s, [cols[0].name], total)
    let a = 0
    const tags: { cat: string; y: number; right: boolean; txt: string; ax: number; ay: number }[] = []
    vals.forEach((val, k) => {
      if (!val) return
      const b = a + (val / total) * Math.PI * 2, mid = (a + b) / 2
      out.push(part('series:' + names[k], `<path transform="translate(${cx},${cy})" d="${make({ a, b })}" fill="${esc(shade(k))}" stroke="${esc(st.background)}" stroke-width="${thumb ? 0.6 : 2}"${tipAttr(`${names[k]}: ${num(val)}${own ? '' : `\n${share(val / total)} of total`}`)}/>`))
      if (!thumb && k < kept.length) spots.set(spotKey(names[k], cols[0].name), [cx + Math.sin(mid) * rad * 0.8, cy - Math.cos(mid) * rad * 0.8])
      const ax = cx + Math.sin(mid) * (rad + 4), ay = cy - Math.cos(mid) * (rad + 4)
      tags.push({ cat: names[k], right: Math.sin(mid) >= 0, y: cy - Math.cos(mid) * (rad + 16), ax, ay, txt: mk.numbers === 'off' ? '' : mk.numbers === 'on' || own ? num(val) : share(val / total) })
      a = b
    })
    if (!labelled) return
    const room = (R - L) / 2 - rad - 24, lh = fs * 1.15
    /** To the start of the words, or to their nearest edge when the slice is above or below them. */
    const leader = (t: { ax: number; ay: number; y: number; lines: string[] }, x: number, right: boolean) => {
      if (right ? t.ax < x - 4 : t.ax > x + 4) return rule(t.ax, t.ay, x, t.y, st.muted)
      const up = t.ay < t.y, edge = t.y + (up ? -1 : 1) * ((t.lines.length * lh) / 2 + 3)
      return up ? (edge - t.ay > 6 ? rule(t.ax, t.ay, x + (right ? 8 : -8), edge, st.muted) : '') : t.ay - edge > 6 ? rule(t.ax, t.ay, x + (right ? 8 : -8), edge, st.muted) : ''
    }
    for (const right of [true, false]) {
      const list = tags.filter((t) => t.right === right).sort((p, q) => p.y - q.y).map((t, _, side) => {
        const name = sayCat(t.cat), lines = side.length <= 5 ? wrap(`${name} ${t.txt}`.trim(), room, fs, 600) : []
        const full = lines.length >= 1 && lines.length <= 3 ? lines.map((l) => clip(l, room, 600)) : [[clip(name, room - w(' ' + t.txt, fs, 600), 600), t.txt].filter(Boolean).join(' ')]
        // Taller labels start further out, so none sits on the ring.
        const cut = full.at(-1)!, split = !!t.txt && cut.endsWith(t.txt)
        return { ...t, tail: split ? t.txt : '', y: t.y + ((t.y - cy) / (rad + 16)) * ((full.length - 1) / 2) * lh, lines: split ? [...full.slice(0, -1), cut.slice(0, -t.txt.length).trimEnd()] : full }
      })
      const apart = (i: number) => ((list[i].lines.length + list[i - 1].lines.length) / 2) * lh + 3
      for (let i = 1; i < list.length; i++) list[i].y = Math.max(list[i].y, list[i - 1].y + apart(i))
      for (let i = list.length - 1, lim = B - 2; i >= 0; lim = list[i].y - (i ? apart(i) : 0), i--) list[i].y = Math.min(list[i].y, lim)
      for (const t of list) {
        // Follow the circle at the label's height so text hugs the ring.
        const dy = Math.min(Math.abs(t.y - cy), rad + 14)
        const x = cx + (right ? 1 : -1) * Math.max(Math.sqrt((rad + 16) ** 2 - dy ** 2), 6)
        out.push(part('series:' + t.cat, (Math.hypot(t.ax - x, t.ay - t.y) > 18 ? leader(t, x, right) : '') +
          t.lines.map((l, i) => text(x + (right ? 4 : -4), t.y + fs * 0.35 + (i - (t.lines.length - 1) / 2) * lh, l, { tail: i === t.lines.length - 1 ? t.tail : '', anchor: right ? 'start' : 'end', fill: st.text, weight: strong(t.cat) ? 700 : 500 })).join('')))
      }
    }
  }
}
