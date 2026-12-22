import { expect, test, vi } from 'vitest'
import { parseText, readTable } from './data'
import { draft } from './draft'
import { findings } from './findings'
import { render } from './render'
import { newSpec } from './themes'
import { isMap, isShare, TYPES } from './types'

// Thousands of tables take longer than the usual five seconds on a slow machine.
vi.setConfig({ testTimeout: 60_000 })

// Random tables, and every sentence and number a chart gives about them checked with arithmetic of its own.
let seed = 7
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]
const NAMES = ['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm', 'Fir', 'Gum', 'Hazel', 'Iris', 'Juniper'], COLS = ['North', 'South', 'East', 'West']

interface Made { cats: string[]; cols: string[]; cells: (number | null)[][]; dated: boolean }
function make(): Made {
  const dated = rnd() < 0.5, n = 3 + Math.floor(rnd() * 7), wide = 1 + Math.floor(rnd() * 4), cols = COLS.slice(0, wide)
  const cats = dated ? Array.from({ length: n }, (_, i) => String(2010 + i)) : NAMES.slice(0, n)
  // Small whole numbers make ties, and gaps and losses are part of life.
  const size = pick([5, 40, 1000, 250000]), below = rnd() < 0.25, holes = rnd() < 0.4, decimals = size < 1000 && rnd() < 0.5
  const cells = cats.map(() => cols.map(() => (holes && rnd() < 0.15 ? null : +((below ? rnd() * 2 - 1 : rnd()) * size).toFixed(decimals ? 1 : 0))))
  if (dated && rnd() < 0.4) { const by = cats.map((_, i) => i).sort(() => rnd() - 0.5); return { cats: by.map((i) => cats[i]), cells: by.map((i) => cells[i]), cols, dated } }
  return { cats, cols, cells, dated }
}
const num = (t: string) => +t.replace(/,/g, '').replace('−', '-').replace('%', '')
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.51 * 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(b) || 1)) - 3), 0.051)
const N = '(−?[\\d,.]+%?)'

/** What is wrong with a sentence, or nothing. */
function wrong(text: string, { cats, cols, cells }: Made, share: boolean): string | undefined {
  const sum = (r: number) => (cells[r].includes(null) ? 0 : cells[r].reduce<number>((a, v) => a + Math.abs(v!), 0))
  const at = (col: string, cat: string) => { const r = cats.indexOf(cat), v = cells[r]?.[cols.indexOf(col)] ?? null; return share ? (v === null || !sum(r) ? null : (v / sum(r)) * 100) : v }
  const close = (said: string, v: number | null) => v !== null && (share ? Math.abs(num(said) - v) <= 0.51 : near(num(said), v))
  const time = [...cats].sort(), line = (c: string) => time.flatMap((t) => { const v = at(c, t); return v === null ? [] : [{ t, v }] }), move = (c: string) => { const l = line(c); return { from: l[0], to: l.at(-1)!, by: l.at(-1)!.v - l[0].v } }
  const every = cols.flatMap((c) => cats.flatMap((k) => at(c, k) ?? [])), list = (c: string) => cats.flatMap((k) => at(c, k) ?? [])
  let m
  if ((m = new RegExp(`^(\\w+) (rose|fell) from ${N} to ${N} between (\\w+) and (\\w+)$`).exec(text))) { const q = move(m[1]); return close(m[3], q.from.v) && close(m[4], q.to.v) && q.from.t === m[5] && q.to.t === m[6] && (m[2] === 'rose') === q.by > 0 ? undefined : 'move' }
  if ((m = new RegExp(`^(\\w+) (grew|fell) the most, from ${N} to ${N}$`).exec(text))) {
    const q = move(m[1]), sign = m[2] === 'grew' ? 1 : -1
    return close(m[3], q.from.v) && close(m[4], q.to.v) && q.by * sign > 0 && cols.every((c) => c === m![1] || (line(c).length && move(c).by * sign < q.by * sign)) && cols.every((c) => at(c, time[0]) !== null && at(c, time.at(-1)!) !== null) ? undefined : 'most'
  }
  if ((m = new RegExp(`^(\\w+) was ${N} in (\\w+), close to ${N} in (\\w+)$`).exec(text))) { const q = move(m[1]); return close(m[2], q.to.v) && close(m[4], q.from.v) && Math.abs(q.by) <= Math.max(Math.abs(q.from.v), Math.abs(q.to.v)) * 0.06 ? undefined : 'flat' }
  if ((m = /^(\w+) overtook (\w+) in (\w+)$/.exec(text))) {
    const k = time.indexOf(m[3]), [a, b] = [m[1], m[2]], after = time.slice(k).filter((t) => at(a, t) !== null && at(b, t) !== null), was = time.slice(0, k).filter((t) => at(a, t) !== null && at(b, t) !== null).at(-1)
    return after.every((t) => at(a, t)! > at(b, t)!) && was && at(a, was)! <= at(b, was)! ? undefined : 'overtook'
  }
  if ((m = new RegExp(`^(\\w+) peaked at ${N} in (\\w+)$`).exec(text))) return close(m[2], at(m[1], m[3])) && list(m[1]).filter((v) => v >= at(m![1], m![3])!).length === 1 ? undefined : 'peak'
  if ((m = new RegExp(`^(\\w+) was lowest in (\\w+), at ${N}$`).exec(text))) return close(m[3], at(m[1], m[2])) && list(m[1]).filter((v) => v <= at(m![1], m![2])!).length === 1 ? undefined : 'low'
  if ((m = new RegExp(`^The (highest|most|lowest|fewest) (\\w+): (\\w+)(?: and (\\w+), each|,) ${N}$`).exec(text))) {
    const col = cols.find((c) => c.toLowerCase() === m![2].toLowerCase())!, up = /highest|most/.test(m[1]), end = up ? Math.max(...list(col)) : Math.min(...list(col))
    return at(col, m[3]) === end && (!m[4] || at(col, m[4]) === end) && close(m[5], end) && list(col).filter((v) => v === end).length === (m[4] ? 2 : 1) ? undefined : 'end'
  }
  if ((m = new RegExp(`^The highest is ${N} times the lowest: (\\w+) ${N}, (\\w+) ${N}$`).exec(text))) { const l = list(cols[0]), [hi, lo] = [Math.max(...l), Math.min(...l)]; return at(cols[0], m[2]) === hi && at(cols[0], m[4]) === lo && Math.abs(num(m[1]) - hi / lo) <= (hi / lo < 10 ? 0.051 : 0.51) ? undefined : 'times' }
  if ((m = /^The top three make up (\d+)% of the total$/.exec(text))) { const l = list(cols[0]).sort((a, b) => b - a), all = l.reduce((a, v) => a + v, 0); return Math.abs(+m[1] - ((l[0] + l[1] + l[2]) / all) * 100) <= 0.51 ? undefined : 'three' }
  if ((m = new RegExp(`^One stands far above the rest: (\\w+), ${N}$`).exec(text))) return at(cols[0], m[1]) === Math.max(...list(cols[0])) ? undefined : 'apart'
  if ((m = new RegExp(`^The highest value is ${N}: (\\w+), (\\w+)$`).exec(text))) return close(m[1], at(m[3], m[2])) && every.filter((v) => v >= at(m![3], m![2])!).length === 1 ? undefined : 'cell'
  if ((m = new RegExp(`^The gap between (\\w+) and (\\w+) is widest in (\\w+): ${N} against ${N}$`).exec(text))) {
    const gap = (k: string) => { const [a, b] = [at(m![1], k), at(m![2], k)]; return a === null || b === null ? -1 : Math.abs(a - b) }
    return close(m[4], at(m[1], m[3])) && close(m[5], at(m[2], m[3])) && cats.every((k) => k === m![3] || gap(k) < gap(m![3])) ? undefined : 'gap'
  }
  if ((m = /^(\w+) is higher than (\w+) in (every row|all rows but one)$/.exec(text))) { const both = cats.filter((k) => at(m![1], k) !== null && at(m![2], k) !== null), more = both.filter((k) => at(m![1], k)! > at(m![2], k)!).length; return more === both.length - (m[3] === 'every row' ? 0 : 1) ? undefined : 'all' }
  if ((m = /^Higher (\w+) goes with (higher|lower) (\w+)$/.exec(text))) {
    const pairs = cats.flatMap((k) => { const [a, b] = [at(cols[0], k), at(cols[1], k)]; return a === null || b === null ? [] : [[a, b]] }), mean = (i: number) => pairs.reduce((a, p) => a + p[i], 0) / pairs.length
    return Math.sign(pairs.reduce((a, p) => a + (p[0] - mean(0)) * (p[1] - mean(1)), 0)) === (m[2] === 'higher' ? 1 : -1) ? undefined : 'together'
  }
  return 'A sentence this test does not know'
}

test('every sentence about a table is true', () => {
  const bad = new Map<string, string>(), seen = new Set<string>()
  for (let i = 0; i < 6000; i++) {
    const made = make(), type = pick(TYPES.filter((t) => !isMap(t.id) && !['histogram', 'calendar', 'column-waterfall'].includes(t.id))).id
    const s = newSpec({ type, table: parseText([['', ...made.cols], ...made.cats.map((c, r) => [c, ...made.cells[r].map((v) => (v === null ? '' : String(v)))])].map((r) => r.join('\t')).join('\n')) })
    s.marks.sort = pick(['none', 'asc', 'desc'] as const)
    for (const f of findings(s)) {
      seen.add(f.id.replace(/(change|flat|peak|low|highest).*/, '$1'))
      // A butterfly has two sides, so its sentences are about two columns.
      const why = wrong(f.text, type === 'butterfly' ? { ...made, cols: made.cols.slice(0, 2), cells: made.cells.map((r) => r.slice(0, 2)) } : made, isShare(type))
      if (why && !bad.has(why)) bad.set(why, `${type}, ${s.marks.sort}: ${f.text}\n${s.table.map((r) => r.join('\t')).join('\n')}`)
    }
  }
  expect([...bad].map(([k, v]) => `${k}: ${v}`)).toEqual([])
  // Each kind of sentence came up, so none went unchecked.
  expect(seen.size).toBeGreaterThan(12)
})

test('every mark says the number in the table', () => {
  const bad = new Map<string, string>()
  for (let i = 0; i < 1500; i++) {
    const made = make(), type = pick(['bar', 'column', 'line', 'area', 'bar-lollipop', 'dots', 'heatmap', 'strip', 'column-stacked', 'bar-stacked', 'donut', 'treemap', 'butterfly'] as const)
    const s = newSpec({ type, table: parseText([['', ...made.cols], ...made.cats.map((c, r) => [c, ...made.cells[r].map((v) => (v === null ? '' : String(v)))])].map((r) => r.join('\t')).join('\n')) })
    s.marks.sort = pick(['none', 'asc', 'desc'] as const)
    if (rnd() < 0.3) Object.assign(s, { panels: true, free: rnd() < 0.5 })
    for (const [, tip] of render(s, { tips: true }).matchAll(/data-tip="([^"]*)"/g)) {
      const m = /^(\w+)\n(\w+): (−?[\d,.]+)/.exec(tip.replaceAll('&#10;', '\n'))
      // The middle of a strip is no number of the table.
      if (m?.[2] === 'Median') continue
      const one = /^(\w+): (−?[\d,.]+)/.exec(tip)
      const [cat, col, said] = m ? m.slice(1) : one ? [one[1], made.cols[0], one[2]] : ['', '', ''], r = made.cats.indexOf(cat), v = made.cells[r]?.[made.cols.indexOf(col)] ?? null
      if ((v === null || !near(num(said), v)) && !bad.has(type)) bad.set(type, `${tip} but the table has ${v}\n${s.table.map((x) => x.join('\t')).join('\n')}`)
    }
  }
  expect([...bad].map(([k, v]) => `${k}: ${v}`)).toEqual([])
})

test('numbers come back as they were written, in the style of any country', () => {
  const bad: string[] = [], base = [1234.5, 87.25, 910332, 5, 0.75, 48211.9, 1002345.67], signed = base.map((v, i) => (i % 3 ? v : -v))
  const ways: [string, (locale: string) => (v: number) => string, number[]][] = [
    ['plain', (l) => (v) => v.toLocaleString(l, { maximumFractionDigits: 2 }), signed],
    ['two decimals', (l) => (v) => v.toLocaleString(l, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), signed],
    ['whole', (l) => (v) => Math.round(v).toLocaleString(l), signed.map(Math.round)],
    ['euros', (l) => (v) => v.toLocaleString(l, { style: 'currency', currency: 'EUR' }), signed],
    ['dollars', (l) => (v) => v.toLocaleString(l, { style: 'currency', currency: 'USD' }), signed],
    ['pounds', (l) => (v) => v.toLocaleString(l, { style: 'currency', currency: 'GBP' }), signed],
    ['accounting', (l) => (v) => v.toLocaleString(l, { style: 'currency', currency: 'EUR', currencySign: 'accounting' }), signed],
    ['percent', (l) => (v) => (v / 100).toLocaleString(l, { style: 'percent', minimumFractionDigits: 2 }), signed],
    ['signs', (l) => (v) => v.toLocaleString(l, { signDisplay: 'always', maximumFractionDigits: 2 }), signed],
    ['kilograms', (l) => (v) => v.toLocaleString(l, { style: 'unit', unit: 'kilogram', maximumFractionDigits: 2 }), signed],
    ['kronor', (l) => (v) => v.toLocaleString(l, { style: 'currency', currency: 'SEK' }), signed],
    ['francs', (l) => (v) => v.toLocaleString(l, { style: 'currency', currency: 'CHF' }), signed],
    ['yen', (l) => (v) => v.toLocaleString(l, { style: 'currency', currency: 'JPY' }), signed.map(Math.round)],
    ['zloty', (l) => (v) => v.toLocaleString(l, { style: 'currency', currency: 'PLN' }), signed],
    ['rupees', (l) => (v) => v.toLocaleString(l, { style: 'currency', currency: 'INR' }), signed],
    ['reais', (l) => (v) => v.toLocaleString(l, { style: 'currency', currency: 'BRL' }), signed],
  ]
  for (const locale of ['en-US', 'en-GB', 'es-ES', 'es-MX', 'de-DE', 'de-CH', 'de-AT', 'fr-FR', 'fr-CH', 'it-IT', 'pt-BR', 'pt-PT', 'nl-NL', 'pl-PL', 'sv-SE', 'nb-NO', 'da-DK', 'fi-FI', 'cs-CZ', 'en-IN', 'ja-JP', 'tr-TR'])
    for (const [name, write, want] of ways) {
      const cells = want.map(write(locale)), got = readTable([['a', 'b'], ...cells.map((c, i) => ['n' + i, c])]).series[0]?.values ?? []
      const off = want.findIndex((v, i) => got[i] === null || got[i] === undefined || Math.abs(got[i]! - v) > 0.006)
      if (off >= 0) bad.push(`${locale}, ${name}: “${cells[off]}” became ${got[off]}`)
    }
  expect(bad).toEqual([])
})

test('every number on an axis stands where that number is, in panels too', () => {
  let checked = 0
  const bad = new Map<string, string>()
  for (let i = 0; i < 2500; i++) {
    const made = make(), s = newSpec({ type: 'line', table: parseText([['', ...made.cols], ...made.cats.map((c, r) => [c, ...made.cells[r].map((v) => (v === null ? '' : String(v)))])].map((r) => r.join('\t')).join('\n')) })
    if (made.cols.some((_, c) => made.cells.every((r) => r[c] === null))) continue
    Object.assign(s, { panels: rnd() < 0.7, free: rnd() < 0.7 })
    const svg = render(s, { tips: true, edit: true }), marks = [...svg.matchAll(/<circle cx="[\d.-]+" cy="([\d.-]+)"[^>]*data-tip="[^"]*?(\w+): (−?[\d.,]+)"/g)].map(([, y, col, v]) => ({ y: +y, col, v: num(v) }))
    const axes = [...svg.matchAll(/<g data-part="values"[^>]*>(.*?)<\/g>/gs)].map(([, g]) => [...g.matchAll(/<text x="[\d.-]+" y="([\d.-]+)"[^>]*text-anchor="end"[^>]*>([^<]*)</g)].map(([, y, t]) => ({ y: +y - s.style.textSize * 0.35, v: num(t), t })))
    // One axis for each panel, or for each row of panels when they share a scale.
    axes.forEach((all, k) => {
      const own = axes.length === made.cols.length ? marks.filter((q) => q.col === made.cols[k]) : axes.length === 1 ? marks : []
      if (all.length < 2 || !own.length || (axes.length === 1 && s.panels && made.cols.length > 1)) return
      checked++
      const lo = all.reduce((a, q) => (q.y > a.y ? q : a)), hi = all.reduce((a, q) => (q.y < a.y ? q : a)), said = (y: number) => lo.v + ((hi.v - lo.v) * (lo.y - y)) / (lo.y - hi.y)
      const off = own.find((q) => Math.abs(said(q.y) - q.v) > (hi.v - lo.v) * 0.02 + 1e-9)
      if ((off || all.some((q) => q.v === 0 && /−/.test(q.t))) && !bad.has('axis')) bad.set('axis', `${all.map((q) => `${q.t} at ${q.y}`).join(', ')}, but ${off?.v} stands at ${off?.y}\n${s.table.map((x) => x.join('\t')).join('\n')}`)
    })
  }
  expect([...bad.values()]).toEqual([])
  expect(checked).toBeGreaterThan(1000)
})

test('a longer bar is a larger number wherever the unit is the same', () => {
  for (let i = 0; i < 400; i++) {
    const cats = NAMES.slice(0, 3 + Math.floor(rnd() * 3)), rows = cats.map((c) => [c, ...[30, 12, 60].map((m) => `${(rnd() * m + 1).toFixed(1)}%`), String(Math.round(rnd() * 900 + 100))])
    const s = draft(parseText([['Group', 'North', 'South', 'East', 'People'], ...rows].map((r) => r.join('\t')).join('\n')), 'bar')
    expect(s.panels).toBe(true)
    const bars = [...render(s, { tips: true }).matchAll(/<path d="M([\d.-]+),[\d.-]+H[\d.-]+Q([\d.-]+),[^>]*data-tip="([^"]*)"/g)].filter(([, , , tip]) => tip.includes('%')).map(([, a, b, tip]) => ({ long: +b - +a, v: num(/: ([\d.]+)%/.exec(tip)![1]) })).sort((a, b) => a.v - b.v)
    expect(bars).toHaveLength(cats.length * 3)
    bars.forEach((q, k) => k && expect(q.long + 0.02).toBeGreaterThanOrEqual(bars[k - 1].long))
  }
})
