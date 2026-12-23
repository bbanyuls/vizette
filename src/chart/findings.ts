import { bare, dataOf, headingUnit, isRate, isTime, isYears, sayCats, timesOf, unitOf, unitsOf, unlike, unread } from './data'
import { siteOf } from './maps'
import { published } from './more'
import { isPosition } from './places'
import { drawn, formatter, holder, parentRow } from './render'
import { isMap, isParts, isShare, isStacked, type Spec } from './types'

/** Something the numbers say, as a sentence that can be a title. With `at`, it is about one value. */
export interface Finding { id: string; text: string; at?: { row: string; col: string }; note?: string }

const PLAIN = /^(value|valor|all\b.*|todos|number|count|amount|column \d+|series \d+)?$/i
/** Correlation of two lists of the same length. */
export function correlation(a: number[], b: number[]): number {
  const n = a.length, ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n
  let ab = 0, aa = 0, bb = 0
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0
}

/**
 * What stands out in the data, most telling first. Only what the numbers show: no reasons, and nothing
 * about differences too small to see. Empty when nothing does.
 */
export function findings(s: Spec): Finding[] {
  // With a cell that nobody could read, the highest and the lowest are not known.
  if (unread(s).length) return []
  const shown = { ...drawn(s) }, out: Finding[] = []
  // A chart of shares says how large each part is, so its sentences do too.
  const names = shown.series.map((x) => x.name), wholeOf = (sum: number) => (published(s, names, sum) ? 100 : sum)
  // Where a part is missing nobody knows the shares of the others.
  const sums = shown.cats.map((_, i) => (shown.series.some((x) => x.values[i] === null) ? 0 : wholeOf(shown.series.reduce((a, x) => a + Math.abs(x.values[i]!), 0))))
  // A place that is not on the map is not named above it.
  if (s.type === 'region-map' || s.type === 'symbol-map') {
    const off = new Set(siteOf(s, dataOf(s), false).missing), on = shown.cats.flatMap((c, i) => (off.has(c) || off.has(bare(c)) ? [] : [i]))
    if (on.length) Object.assign(shown, { cats: on.map((i) => shown.cats[i]), series: shown.series.map((x) => ({ ...x, values: on.map((i) => x.values[i]) })) })
  }
  const d = isShare(s.type) ? { cats: shown.cats, series: shown.series.map((x) => ({ ...x, values: x.values.map((v, i) => (v === null || !sums[i] ? null : (v / sums[i]) * 100)) })) } : { ...shown, series: shown.series.filter((x) => !isPosition(x.name) && !s.calcs.some((c) => c.kind === 'rank' && c.name === x.name)) }
  // Sentences about time follow the dates, in whatever order the bars stand.
  if (isTime(d.cats)) {
    const when = timesOf(d.cats), table = dataOf(s).cats, at = d.cats.map((c, i) => when?.[i] ?? table.indexOf(c)), order = at.map((_, i) => i).sort((a, b) => at[a] - at[b])
    d.cats = order.map((i) => d.cats[i])
    d.series = d.series.map((x) => ({ ...x, values: order.map((i) => x.values[i]) }))
  }
  // The rows of a route map are pairs of places, and a moment to the minute reads badly in a sentence.
  if (!d.series.length || !d.cats.length || s.type === 'route-map' || d.cats.some((c) => /\d{2}:\d{2}/.test(c))) return out
  const all = d.series.flatMap((x) => x.values.filter((v): v is number => v !== null))
  if (all.length < 2) return out
  const format = (x: (typeof d.series)[number]) => {
    if (isYears(x.name, x.values.filter((v) => v !== null))) return String
    if (isShare(s.type)) return formatter({ format: { ...s.format, prefix: '', suffix: '%', compact: false, decimals: '0' } }, [100])
    // The heading may say the unit, as in Inflation (%).
    const said = headingUnit(x.name), sized = /^(\p{Sc})\s?(k|m|mn|bn|tn|million|billion|trillion)$/iu.exec(said), each = unitOf(s, x.name), own = each?.prefix || each?.suffix ? each : (s.format.prefix || s.format.suffix ? null : said === '%' ? { prefix: '', suffix: '%' } : /^\p{Sc}$/u.test(said) ? { prefix: said, suffix: '' } : sized ? { prefix: sized[1], suffix: (sized[2].length > 2 ? '\u00a0' : '') + sized[2] } : null)
    return formatter({ format: own?.prefix || own?.suffix ? { ...s.format, prefix: own.prefix, suffix: own.suffix } : s.format }, x.values.filter((v) => v !== null))
  }
  // Dates are written the way the chart writes them.
  const said = sayCats(d.cats, s.labels.dates, s.format.locale), row = (i: number) => bare(said[i]), called = (x: { name: string }) => bare(x.name).replace(/\s*[([][^()[\]]*[)\]]\s*$/, '').replace(/,\s*n$/, '') || bare(x.name)
  /** In 2024, but on 25 Apr 2025. */
  const when = (i: number) => `${/^\d{1,2}\.? \p{L}|^\p{L}+ \d{1,2},|^\d{4}-\d\d-\d\d$|^\d{1,2}[/.]\d{1,2}[/.]\d{2,4}$/u.test(row(i)) ? 'on' : 'in'} ${row(i)}`
  const heading = (x: { name: string }) => (PLAIN.test(x.name.trim()) ? '' : called(x))
  const one = d.series.length === 1, alike = one || unitsOf(s, d.series.map((x) => x.name)).length < 2

  if (s.type === 'scatter' && d.series.length > 1) {
    const [x, y] = d.series, both = d.cats.flatMap((_, i) => (x.values[i] !== null && y.values[i] !== null ? [[x.values[i]!, y.values[i]!]] : []))
    const r = both.length > 5 ? correlation(both.map((p) => p[0]), both.map((p) => p[1])) : 0
    if (Math.abs(r) > 0.6) out.push({ id: 'together', text: `Higher ${lower(called(x))} goes with ${r > 0 ? 'higher' : 'lower'} ${lower(called(y))}` })
    for (const [c, by] of [[y, 'highest'], [x, 'highest']] as const) { const i = top(c.values); if (c.values.filter((v) => v === c.values[i]).length === 1) out.push({ id: by + c.name, text: `The highest ${lower(called(c))}: ${row(i)}, ${format(c)(c.values[i]!)}`, at: { row: d.cats[i], col: y.name } }) }
    return out.filter((f, i, l) => l.findIndex((g) => g.text === f.text) === i).slice(0, 5)
  }

  if (isTime(d.cats) && d.cats.length > 2 && !isMap(s.type) && !isParts(s.type)) {
    const runs = d.series.flatMap((x) => { const i = x.values.findIndex((v) => v !== null), j = x.values.findLastIndex((v) => v !== null); return j > i ? [{ x, i, j, from: x.values[i]!, to: x.values[j]! }] : [] })
    const spread = (Math.max(...all) - Math.min(...all)) || 1
    const moved = (q: (typeof runs)[number]) => `from ${format(q.x)(q.from)} to ${format(q.x)(q.to)}`
    // Lines with different ends or units are not measured against each other.
    const fair = alike ? runs.filter((q) => q.i === 0 && q.j === d.cats.length - 1) : []
    // The most of all can only be said when every line runs from the first moment to the last.
    const whole = fair.length === d.series.length
    if (one || !whole) for (const q of runs.slice(0, 2)) {
      if (Math.abs(q.to - q.from) > spread * 0.1) out.push({ id: 'change' + q.x.name, text: `${heading(q.x) || 'The value'} ${q.to > q.from ? 'rose' : 'fell'} ${moved(q)} between ${row(q.i)} and ${row(q.j)}`, at: { row: d.cats[q.j], col: q.x.name }, note: `${format(q.x)(q.to)} ${when(q.j)}` })
      else if (Math.abs(q.to - q.from) <= Math.max(Math.abs(q.to), Math.abs(q.from)) * 0.05) out.push({ id: 'flat' + q.x.name, text: `${heading(q.x) || 'The value'} was ${format(q.x)(q.to)} ${when(q.j)}, close to ${format(q.x)(q.from)} ${when(q.i)}` })
    }
    if (!one && fair.length > 1) {
      const by = [...fair].sort((a, b) => b.to - b.from - (a.to - a.from)), most = by[0], least = by.at(-1)!
      if (whole && s.type !== 'bump' && most.to - most.from > spread * 0.1 && most.to - most.from > (by[1].to - by[1].from) * 1.05) out.push({ id: 'grew', text: `${called(most.x)} grew the most, ${moved(most)}`, at: { row: d.cats[most.j], col: most.x.name }, note: `${format(most.x)(most.to)} ${when(most.j)}` })
      const next = by.at(-2)!
      if (whole && s.type !== 'bump' && least.from - least.to > spread * 0.1 && least.to - least.from < (next.to - next.from) * 1.05) out.push({ id: 'fell', text: `${called(least.x)} fell the most, ${moved(least)}`, at: { row: d.cats[least.j], col: least.x.name }, note: `${format(least.x)(least.to)} ${when(least.j)}` })
      // The last time one line passed another and stayed ahead.
      let pass: { a: number; b: number; k: number } | null = null
      if (!isStacked(s.type)) for (let a = 0; a < fair.length; a++) for (let b = 0; b < fair.length; b++) {
        const p = fair[a].x.values, q = fair[b].x.values
        if (a === b || !(p[0]! < q[0]!) || !(p.at(-1)! > q.at(-1)!)) continue
        const k = p.findLastIndex((v, i) => v === null || q[i] === null || v <= q[i]!) + 1
        const weight = p.at(-1)! + q.at(-1)!, old: number = pass ? fair[pass.a].to + fair[pass.b].to : -Infinity
        // With a gap right before it, nobody knows when it happened.
        if (k > 0 && k < p.length && p[k - 1] !== null && q[k - 1] !== null && weight > old) pass = { a, b, k }
      }
      if (pass) out.push({ id: 'passed', text: `${called(fair[pass.a].x)} overtook ${called(fair[pass.b].x)} ${when(pass.k)}`, at: { row: d.cats[pass.k], col: fair[pass.a].x.name }, note: `Ahead of ${called(fair[pass.b].x)}` })
    }
    // A peak or a low inside the line, well away from both of its ends.
    if (s.type !== 'bump') for (const q of runs.slice(0, 8)) {
      const vals = q.x.values, i = top(vals), j = low(vals), own = Math.max(...vals.filter((v) => v !== null)) - Math.min(...vals.filter((v) => v !== null))
      const once = (k: number) => vals.filter((v) => v === vals[k]).length === 1
      if (once(i) && own > spread * 0.25 && i > q.i && i < q.j && vals[i]! - Math.max(q.from, q.to) > own * 0.2) out.push({ id: 'peak' + q.x.name, text: `${heading(q.x) || 'The value'} peaked at ${format(q.x)(vals[i]!)} ${when(i)}`, at: { row: d.cats[i], col: q.x.name }, note: `Peak: ${format(q.x)(vals[i]!)}` })
      if (once(j) && own > spread * 0.25 && j > q.i && j < q.j && Math.min(q.from, q.to) - vals[j]! > own * 0.2) out.push({ id: 'low' + q.x.name, text: `${heading(q.x) || 'The value'} was lowest ${when(j)}, at ${format(q.x)(vals[j]!)}`, at: { row: d.cats[j], col: q.x.name }, note: `Low: ${format(q.x)(vals[j]!)}` })
    }
    return out.slice(0, 6)
  }

  // A slope between names shows only the first and the last of them, so it cannot say which is the highest.
  if (s.type === 'slope') return out
  // Things beside each other. No verbs here, because a name can be one thing or several.
  const main = d.series[0], vals = main.values, i = top(vals), j = low(vals), say = format(main), count = vals.filter((v) => v !== null).length
  if (count > 1 && (one || isMap(s.type) || isParts(s.type)) && s.type !== 'column-waterfall' && s.type !== 'histogram' && vals[i] !== vals[j]) {
    const ranked = vals.filter((v) => v !== null).sort((a, b) => b - a), sum = ranked.reduce((a, v) => a + v, 0), about = heading(main)
    // The most visits, but the highest rent.
    const counted = /^\p{L}+[^s]s$/u.test(about) && !isRate(s, main) && !headingUnit(main.name) && !say(1).replace(/1/, '').trim() && ranked.every((v) => Number.isInteger(v) && v >= 0)
    const first = d.cats.flatMap((_, k) => (vals[k] === vals[i] ? [row(k)] : [])), last = d.cats.flatMap((_, k) => (vals[k] === vals[j] ? [row(k)] : [])), both = (l: string[]) => (l.length > 1 ? `${l.join(' and ')}, each` : l[0] + ',')
    if (first.length < 3) out.push({ id: 'top', text: `${counted ? 'The most' : 'The highest'} ${about ? lower(about) : 'value'}: ${both(first)} ${say(vals[i]!)}`, at: { row: d.cats[i], col: main.name }, note: `Highest: ${say(vals[i]!)}` })
    if (first.length + last.length === 2 && vals[j]! > 0 && vals[i]! / vals[j]! >= 1.5 && vals[i]! / vals[j]! <= 100 && !/°/.test(headingUnit(main.name) + s.format.suffix)) { const times = vals[i]! / vals[j]!; out.push({ id: 'times', text: `The highest is ${times < 10 ? times.toLocaleString(s.format.locale, { maximumFractionDigits: 1 }) : Math.round(times).toLocaleString(s.format.locale)} times the lowest: ${row(i)} ${say(vals[i]!)}, ${row(j)} ${say(vals[j]!)}`, at: { row: d.cats[i], col: main.name } }) }
    if (count > 5 && ranked.at(-1)! >= 0 && !isRate(s, main) && isParts(s.type) && !s.marks.limit && !parentRow({ cats: d.cats, series: [main] }) && holder(s) === null) { const part = ((ranked[0] + ranked[1] + ranked[2]) / sum) * 100; if (part > 50) out.push({ id: 'three', text: `The top three make up ${Math.round(part)}% of the total` }) }
    // Far above the rest, by the usual rule of boxplots.
    if (count > 7) { const q = (t: number) => ranked[Math.round((1 - t) * (count - 1))], far = q(0.75) + 3 * (q(0.75) - q(0.25)); if (ranked[0] > far && ranked[1] <= far && ranked[0] > ranked[1] * 1.3) out.push({ id: 'apart', text: `One stands far above the rest: ${row(i)}, ${say(vals[i]!)}`, at: { row: d.cats[i], col: main.name }, note: 'Far above the rest' }) }
    if (last.length < 3) out.push({ id: 'least', text: `${counted ? 'The fewest' : 'The lowest'} ${about ? lower(about) : 'value'}: ${both(last)} ${say(vals[j]!)}`, at: { row: d.cats[j], col: main.name }, note: `Lowest: ${say(vals[j]!)}` })
    return out.slice(0, 5)
  }
  if (d.series.length === 2 && alike && !isShare(s.type)) {
    const [a, b] = d.series, gaps = d.cats.map((_, k) => (a.values[k] === null || b.values[k] === null ? null : b.values[k]! - a.values[k]!)), wide = top(gaps.map((g) => (g === null ? null : Math.abs(g)))), full = gaps.filter((g) => g !== null), widest = Math.abs(gaps[wide] ?? 0)
    if (full.length > 1) {
      const up = full.filter((g) => g > 0).length, down = full.filter((g) => g < 0).length, n = full.length
      // The widest of gaps that can hardly be seen says nothing.
      if (widest > Math.max(Math.abs(a.values[wide]!), Math.abs(b.values[wide]!)) * 0.04 && full.filter((g) => Math.abs(g) > widest * (1 - 1e-9)).length === 1) out.push({ id: 'gap', text: `The gap between ${called(a)} and ${called(b)} is widest ${when(wide)}: ${format(a)(a.values[wide]!)} against ${format(b)(b.values[wide]!)}`, at: { row: d.cats[wide], col: b.name }, note: 'The widest gap' })
      // A row with a gap says nothing, and columns of very different sizes measure different things.
      if (n > 2 && n === d.cats.length && !unlike(d, 10) && (up >= n - 1 || down >= n - 1)) { const [hi, lo, most] = up > down ? [b, a, up] : [a, b, down]; out.push({ id: 'all', text: `${called(hi)} is higher than ${called(lo)} in ${most === n ? 'every row' : 'all rows but one'}` }) }
    }
    return out
  }
  if (d.series.length > 2 && alike && !isShare(s.type) && s.type !== 'histogram') {
    let best = { v: -Infinity, x: d.series[0], k: 0 }
    for (const x of d.series) x.values.forEach((v, k) => { if (v !== null && v > best.v) best = { v, x, k } })
    if (all.filter((v) => v === best.v).length === 1) out.push({ id: 'cell', text: `The highest value is ${format(best.x)(best.v)}: ${row(best.k)}, ${called(best.x)}`, at: { row: d.cats[best.k], col: best.x.name }, note: 'The highest value' })
  }
  return out
}

/** Names keep their capitals, and other headings lose the first one inside a sentence. */
const lower = (t: string) => (/^\p{Lu}[\p{Ll}\d\s,-]+$/u.test(t) ? t[0].toLowerCase() + t.slice(1) : t)
const top = (v: (number | null)[]) => v.reduce<number>((a, x, i) => (x !== null && (v[a] === null || x > v[a]!) ? i : a), 0)
const low = (v: (number | null)[]) => v.reduce<number>((a, x, i) => (x !== null && (v[a] === null || x < v[a]!) ? i : a), 0)
