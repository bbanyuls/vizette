import { describe, expect, it } from 'vitest'
import { runChecks } from './checks'
import { canPlace, dataOf, inOrder, isWeek, nameOf, parseText, readPaste, readTable, readUnit, suggestTypes, timesOf } from './data'
import { facing } from './long'
import { axisEnds, colorOf, drawn, entities, formatter, reach, render, spotOf, spotsOf } from './render'
import { bins, hundred, places, squarify } from './more'
import { contrast, onColor } from './color'
import { newNote, newSpec, readSpec, scaled, sheetScale, THEMES, wear } from './themes'
import { scaleOf } from './maps'
import { matchPlaces, viewOf } from './places'
import { swarm } from './rows'
import { toPage } from './page'
import { KINDS, TYPES, type Spec } from './types'

const values = (csv: string) => readTable(parseText(csv)).series.map((s) => s.values)

describe('reading pasted tables', () => {
  it('reads European and US numbers', () => {
    expect(values('a\tb\nx\t1.234,5\ny\t10,25')).toEqual([[1234.5, 10.25]])
    expect(values('a\tb\nx\t1,234.5\ny\t10.25')).toEqual([[1234.5, 10.25]])
    expect(values('a\tb\nx\t1,234\ny\t5')).toEqual([[1234, 5]])
    expect(values('a\tb\nx\t1.234.567\ny\t5')).toEqual([[1234567, 5]])
  })
  it('handles currency, percent, minus signs and gaps', () => {
    expect(values('a\tb\nx\t€ 12\ny\t−3%\nz\t')).toEqual([[12, -3, null]])
  })
  it('reads bracketed negatives from accounting tables', () => {
    expect(values('a\tb\nx\t(230,000)\ny\t5')).toEqual([[-230000, 5]])
  })
  it('keeps the first row when it holds data instead of names', () => {
    expect(readPaste('Madrid,3\nParis,5')).toMatchObject({ named: true, total: 2, table: [['', 'Value'], ['Madrid', '3'], ['Paris', '5']] })
    expect(readPaste('City,2015,2025\nMadrid,3,4').named).toBe(false)
    expect(readPaste('City,Visits\nMadrid,3').named).toBe(false)
  })
  it('finds a unit only when every number has it', () => {
    expect(readUnit(parseText('a\tb\nx\t12%\ny\t3 %'))).toMatchObject({ suffix: '%' })
    expect(readUnit(parseText('a\tb\nx\t12%\ny\t3%'))).toMatchObject({ prefix: '', suffix: '%' })
    expect(readUnit(parseText('a\tb\nx\t€1,200\ny\t-€3'))).toMatchObject({ prefix: '€', suffix: '' })
    expect(readUnit(parseText('a\tb\nx\t€12\ny\t3'))).toMatchObject({ prefix: '', suffix: '' })
  })
  it('reads dates in common spellings and rejects lookalikes', () => {
    const day = (s: string) => new Date(s).getTime()
    expect(timesOf(['1 Jan 2024', '30 Mar 2024'])).toEqual([day('2024-01-01'), day('2024-03-30')])
    expect(timesOf(['13/02/2024', '01/03/2024'])).toEqual([day('2024-02-13'), day('2024-03-01')])
    expect(timesOf(['02/13/2024', '03/01/2024'])).toEqual([day('2024-02-13'), day('2024-03-01')])
    expect(timesOf(['Q1 2024', 'Q3 2024'])).toEqual([day('2024-01-01'), day('2024-07-01')])
    const winter = timesOf(['Nov', 'Dec', 'Jan'])!
    expect(winter[2]).toBeGreaterThan(winter[1])
    expect(timesOf(['Margaret', 'Julian'])).toBeNull()
    expect(timesOf(['2020', '2020'])).toBeNull()
  })
  it('tells dotted thousands from decimals', () => {
    expect(values('c\tn\nMadrid\t1.234\nToledo\t950\nSevilla\t2.310')).toEqual([[1234, 950, 2310]])
    expect(values('c\tn\na\t0.125\nb\t3')).toEqual([[0.125, 3]])
    const open = parseText('c\tn\na\t1.234\nb\t2.310')
    expect(readTable(open).series[0].values).toEqual([1.234, 2.31])
    expect(readTable(open, ',').series[0].values).toEqual([1234, 2310])
    expect(runChecks(newSpec({ table: open })).some((c) => c.id === 'mark')).toBe(true)
    expect(runChecks(newSpec({ table: open, mark: '.' })).some((c) => c.id === 'mark')).toBe(false)
  })
  it('reads scientific, shortened and measured numbers', () => {
    expect(values('a\tb\nx\t1.4E+09\ny\t2e3')).toEqual([[1.4e9, 2000]])
    expect(values('a\tb\nx\t$1.2M\ny\t5k')).toEqual([[1.2e6, 5000]])
    expect(values('a\tb\nx\t5 kg\ny\t7.5 kg')).toEqual([[5, 7.5]])
    expect(readUnit(parseText('a\tb\nx\t5 kg\ny\t7.5 kg')).suffix).toBe('\u00a0kg')
    expect(values('a\tb\tc\nx\t12 May\t1\ny\t13 May\t2')).toEqual([[1, 2]])
  })
  it('names the cells it could not read, but not the empty ones', () => {
    const table = parseText('a\tb\nx\t5\ny\tabout 6\nz\tn/a\nq\t7')
    expect(runChecks(newSpec({ table })).find((c) => c.id === 'unread')?.text).toContain('about 6')
    table[2][1] = '6'
    expect(runChecks(newSpec({ table })).some((c) => c.id === 'unread')).toBe(false)
  })
  it('skips a title above the table', () => {
    expect(readPaste('Rents in 2025\n\nCity,Rent\nMadrid,900\nParis,1200').table[0]).toEqual(['City', 'Rent'])
  })
  it('ignores text columns and keeps duplicate names apart', () => {
    const d = readTable(parseText('a,note,v,v\nx,hello,1,2\ny,there,3,4'))
    expect(d.series.map((s) => s.name)).toEqual(['v', 'v (2)'])
  })
  it('suggests lines for time and bars for categories', () => {
    expect(suggestTypes(parseText('y,v\n2020,1\n2021,2\n2022,3'))[0]).toBe('line')
    expect(suggestTypes(parseText('y,v\nMadrid,1\nParis,2'))[0]).toBe('bar')
  })
})

describe('render', () => {
  const tables = {
    normal: 'p,a,b,c\nx,1,2,3\ny,4,5,6\nz,2,1,4',
    negative: 'p,a,b\nx,-5,2\ny,4,-3',
    gaps: 'p,a,b\nx,,2\ny,4,\nz,,',
    zeros: 'p,a\nx,0\ny,0',
    one: 'p,a\nx,7',
    empty: 'p,a\n,',
  }
  for (const { id } of TYPES) for (const [name, csv] of Object.entries(tables)) {
    it(`${id} draws ${name} data without broken geometry`, () => {
      for (const thumb of [true, false]) {
        const svg = render(newSpec({ type: id, table: parseText(csv), lines: [{ id: '1', value: 'average', label: '' }, { id: '2', value: '4,5', label: 'Goal' }] }), { thumb, edit: !thumb })
        expect(svg).not.toMatch(/NaN|Infinity|undefined/)
      }
    })
  }
  it('ignores emphasis left over from another chart type', () => {
    const s = newSpec({ type: 'donut', table: parseText(tables.normal) })
    expect(render({ ...s, highlight: ['a'] })).toBe(render(s))
  })
  it('escapes text that came from the data', () => {
    const svg = render(newSpec({ title: '<script>x</script>', table: [['a', '"><img src=x>'], ['<b>', '1']] }), { edit: true })
    expect(svg).not.toMatch(/<script|<img|<b>/)
  })
  it('leaves editor hit areas out of exports', () => {
    expect(render(newSpec({ table: parseText(tables.normal) }))).not.toMatch(/data-part|data-tip|Add a title/)
  })
})

it('flags a truncated bar axis and fixes it', () => {
  const s = newSpec({ table: parseText('a,b\nx,90\ny,95') })
  const bad = { ...s, values: { ...s.values, min: '80' } }
  const check = runChecks(bad).find((c) => c.id === 'zero')!
  expect(runChecks(check.fix!.apply(bad)).some((c) => c.id === 'zero')).toBe(false)
})

describe('target lines', () => {
  const table = parseText('a,b\nx,2\ny,4')
  it('names the average and stretches the axis to fit a target', () => {
    const svg = render(newSpec({ table, lines: [{ id: '1', value: 'average', label: '' }, { id: '2', value: '90', label: 'Goal' }] }))
    expect(svg).toMatch(/Average<tspan[^>]*>3</)
    expect(svg).toMatch(/Goal<tspan[^>]*>90</)
  })
  it('skips values that are not numbers', () => {
    expect(render(newSpec({ table, lines: [{ id: '1', value: 'soon', label: 'Goal' }] }))).not.toContain('Goal')
  })
})

describe('reading saved charts', () => {
  it('fills in what an older version did not have', () => {
    const { lines: _, ...old } = newSpec({ title: 'Mine', table: parseText('a,b\nx,1') })
    expect(readSpec(old)).toMatchObject({ title: 'Mine', id: old.id, lines: [] })
  })
  it('returns a saved chart unchanged', () => {
    const s = newSpec({ highlight: ['b'], series: { b: { color: '#112233' } }, table: parseText('a,b\nx,1') })
    expect(readSpec(JSON.parse(JSON.stringify(s)))).toEqual(s)
  })
  it('rejects other files and drops unsafe values', () => {
    expect(readSpec({ hello: 1 })).toBeNull()
    const bad = readSpec({ table: [['a', 'b'], ['x', 1]], type: 'nope', style: { titleSize: '"><script>', background: 'red"' }, format: { locale: 'xx-bad' } })!
    expect(render(bad)).not.toMatch(/script|red"/)
  })
})

it('published pages escape data inside the script-free table and hold no remote links', () => {
  const page = toPage(newSpec({ title: '</title><script>bad()</script>', table: [['a', '<img src=x>'], ['</script><b>', '1']] }), 'data:font/woff2;base64,AA')
  expect(page).not.toMatch(/bad\(\)<\/script>|<img|<\/script><b>/)
  expect(page.replaceAll('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:/)
})

describe('charts tell the truth', () => {
  const chart = (type: Spec['type'], csv: string, patch: Partial<Spec> = {}) => newSpec({ type, table: parseText(csv), ...patch })
  const words = (s: Spec) => [...render(s).matchAll(/<t(?:ext|span)[^>]*>([^<]*)(?=<)/g)].map((m) => m[1])
  const base = newSpec()

  it('gives a slope no end value when the table has none', () => {
    const out = words(chart('slope', 'y,Madrid,Paris\n2020,10,12\n2024,,18'))
    expect(out).toContain('Madrid')
    expect(out).toEqual(expect.arrayContaining(['Paris', '18']))
    expect(out).not.toContain('Madrid 10')
  })
  it('never lets an axis end hide data', () => {
    const cut = chart('bar', 'p,v\nx,61\ny,70', { values: { ...base.values, max: '60' } })
    expect(render(cut)).toBe(render({ ...cut, values: base.values }))
    expect(axisEnds(cut, [61, 70]).maxError).toContain('70')
    expect(axisEnds({ ...cut, values: { ...cut.values, max: 'abc' } }, [61, 70]).maxError).toBeTruthy()
    expect(axisEnds({ ...cut, values: { ...cut.values, max: '80' } }, [61, 70])).toMatchObject({ max: 80 })
  })
  it('writes every axis step differently', () => {
    const axis = (csv: string, decimals = 'auto') => words(chart('line', csv, { format: { ...base.format, decimals }, legend: 'none' })).filter((t) => /^[\d.]+$/.test(t) && !t.startsWith('20'))
    for (const t of [axis('y,v\n2020,0.00001\n2021,0.00009'), axis('y,v\n2020,12.1\n2021,13.2', '0')]) {
      expect(t.length).toBeGreaterThan(2)
      expect(new Set(t).size).toBe(t.length)
    }
  })
  it('never rounds a value down to zero on its own', () => {
    expect(formatter(base, [0.00009, 5000])(0.00009)).toBe('0.00009')
    expect(formatter(base, [200, 100])(200)).toBe('200')
  })
  it('spaces dates by when they happened', () => {
    const at = (spacing: 'auto' | 'even') => /d="M([\d.]+),[\d.]+L([\d.]+),[\d.]+L([\d.]+)/.exec(render(chart('line', 'd,v\n1 Jan,1\n2 Jan,2\n30 Mar,3', { labels: { ...base.labels, spacing } })))!.slice(1).map(Number)
    const [a, b, c] = at('auto')
    expect(c - b).toBeGreaterThan((b - a) * 50)
    const even = at('even')
    expect(even[2] - even[1]).toBeCloseTo(even[1] - even[0], 0)
  })
  it('sizes scatter dots only by the column that was chosen', () => {
    const s = chart('scatter', 'p,x,y,Size\nA,1,2,10\nB,2,3,-90\nC,3,4,40')
    const radii = (x: Spec) => [...render(x, { tips: true }).matchAll(/r="([\d.]+)" fill="#/g)].map((m) => +m[1])
    expect(new Set(radii(s)).size).toBe(1)
    const sized = { ...s, marks: { ...s.marks, size: 'Size' } }
    expect(words(sized)).toContain('Size')
    const [big, small] = radii(sized)
    expect((big / small) ** 2).toBeCloseTo(4)
  })
  it('shortens a slope name before its number', () => {
    const out = words(chart('slope', 'y,' + 'One-off professional services and advice '.repeat(3) + ',B\n2020,1,2\n2024,654321,3'))
    expect(out.some((t) => t.endsWith('…'))).toBe(true)
    expect(out).toContain('654,321')
  })
  it('writes dates another way without making up a year', () => {
    const dated = (csv: string, dates: Spec['labels']['dates']) => words(chart('line', csv, { labels: { ...base.labels, dates } }))
    expect(dated('d,v\n2024-01-01,1\n2024-03-09,2', 'full')).toEqual(expect.arrayContaining(['1 Jan 2024', '9 Mar 2024']))
    expect(dated('d,v\n1 Jan,1\n9 Mar,2', 'month').join()).not.toContain('2001')
  })
  it('gives twelve series twelve colours', () => {
    const s = chart('line', 'y,' + 'abcdefghijkl'.split('').join(',') + '\n2020' + ',1'.repeat(12) + '\n2021' + ',2'.repeat(12))
    const d = readTable(s.table)
    expect(new Set(d.series.map((x) => colorOf(s, d, x.name))).size).toBe(12)
  })
  it('joins the smallest slices of a crowded donut and says how many', () => {
    const out = words(chart('donut', 'p,v\n' + Array.from({ length: 40 }, (_, i) => `n${i},${i + 1}`).join('\n')))
    expect(out.some((t) => t.startsWith('29 others'))).toBe(true)
  })
  it('keeps the largest slices when many small ones are equal', () => {
    const csv = 'p,v\n' + Array.from({ length: 14 }, (_, i) => `n${i},1`).join('\n') + '\nKenya,11\nStates,126'
    const out = words(chart('donut', csv)).join(' ')
    expect(out).toContain('States')
    expect(out).toContain('Kenya')
    expect(out).toContain('others')
  })
  it('does not count a total from the table twice', () => {
    const out = words(chart('column-waterfall', 'p,v\nTickets,310\nFood,95\nArtists,-240\nTotal,165'))
    expect(out.filter((t) => t === 'Total')).toHaveLength(1)
    expect(out).toContain('165')
    expect(out).not.toContain('330')
    // Without a name for it, the author can say that it is one more step.
    const c = chart('column-waterfall', 'p,v\na,5\nb,5\nc,10')
    expect(words(c)).not.toContain('20')
    expect(words({ ...c, marks: { ...c.marks, sums: false } })).toContain('20')
  })
  it('makes bars wider all the way to full thickness', () => {
    const wide = (thickness: number) => { const x = /M([\d.]+),[\d.]+V[^H]*H([\d.]+)/.exec(render(chart('column-stacked', 'p,x,y\na,1,2\nb,2,3\nc,3,4', { marks: { ...base.marks, thickness, radius: 0 } })))!; return +x[2] - +x[1] }
    const sizes = [30, 68, 80, 90, 100].map(wide)
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b))
    expect(new Set(sizes).size).toBe(5)
  })
  it('says what a scatter leaves out', () => {
    const says = (csv: string, size = '') => runChecks(chart('scatter', csv, { marks: { ...base.marks, size } })).find((c) => c.id === 'pair')?.text
    expect(says('p,a\nx,1\ny,2')).toContain('the table has one')
    expect(says('p,a,b,c\nx,1,2,3\ny,2,3,4')).toContain('Only a and b are shown')
    expect(says('p,a,b,c\nx,1,2,3\ny,2,3,4', 'c')).toBeUndefined()
  })
  it('says so when only some rows are drawn', () => {
    expect(words(chart('bar', 'p,v\na,1\nb,2\nc,3', { marks: { ...base.marks, limit: 2, sort: 'desc' } }))).toEqual(expect.arrayContaining(['c', 'b', 'Showing 2 of 3']))
  })
  it('draws one panel per series on the same scale', () => {
    const out = words(chart('column', 'p,Small,Large\na,1,100\nb,2,90', { panels: true, values: { ...base.values, axis: 'on' } }))
    expect(out).toEqual(expect.arrayContaining(['Small', 'Large']))
    expect(out.filter((t) => t === '100').length).toBeGreaterThanOrEqual(2)
  })

  const days = (n: number, value: (i: number) => number) => 'd,v\n' + Array.from({ length: n }, (_, i) => `${new Date(Date.UTC(2024, 0, 6 + i)).toISOString().slice(0, 10)},${value(i)}`).join('\n')
  it('draws a narrow peak in a stacked area as high as it is', () => {
    const out = render(chart('area-stacked', days(120, (i) => (i === 60 ? 100 : 20))))
    // Nothing in the background colour may lie over the layers.
    expect(out).not.toMatch(/<path[^>]*stroke="#ffffff"/)
  })
  it('draws a stacked value between two gaps', () => {
    const s = chart('area-stacked', 'm,A\nJan,3\nFeb,\nMar,5\nApr,\nMay,2')
    expect(render(s).match(/<path d="M[\d.]+,[\d.]+V[\d.]+" stroke/g)).toHaveLength(3)
  })
  it('averages every row and says so when some are left out', () => {
    const s = chart('column', 'p,v\na,90\nb,60\nc,20\nd,10', { lines: [{ id: 'x', value: 'average', label: '' }], marks: { ...base.marks, limit: 2, sort: 'desc' } })
    expect(words(s).join(' ')).toMatch(/Average of all 4.* 45/)
  })
  it('says how many rows a scatter cannot draw', () => {
    const found = runChecks(chart('scatter', 'p,x,y\na,1,2\nb,,3\nc,4,\nd,5,6')).find((c) => c.id === 'lost')
    expect(found).toMatchObject({ serious: true })
    expect(found?.text).toContain('2 of 4 rows are')
  })
  it('marks crowded dates where months and years begin', () => {
    const crowded = chart('line', days(170, (i) => i))
    const labels = words(crowded).filter((t) => /^[A-Z][a-z]{2}/.test(t) && t !== 'v')
    expect(labels).toEqual(['Feb', 'Mar', 'Apr', 'May', 'Jun'])
    const at = [...render(crowded).matchAll(/<text x="([\d.]+)"[^>]*>(Feb|Mar|Apr)</g)].map((m) => +m[1])
    expect(words(crowded).filter((t) => t === '2024')).toHaveLength(1)
    // February 2024 has 29 days and March 31, so the gaps differ by exactly that much.
    expect((at[2] - at[1]) / (at[1] - at[0])).toBeCloseTo(31 / 29, 2)
    const years = chart('line', 'y,v\n' + Array.from({ length: 60 }, (_, i) => `${1963 + i},${i}`).join('\n'))
    expect(words(years).filter((t) => /^(19|20)\d\d$/.test(t))).toEqual(expect.arrayContaining(['1970', '1980', '2020']))
  })
  it('lays the sheet out like the exported file when texts are empty', () => {
    const s = chart('bar', 'p,v\na,1\nb,2')
    const bars = (svg: string) => [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1])
    expect(bars(render(s, { edit: true }))).toEqual(bars(render(s)))
  })
  it('keeps three figures of a small value beside larger ones', () => {
    expect(formatter(base, [0.00031, 0.0000043])(0.0000043)).toBe('0.0000043')
  })
  it('draws powers of ten evenly, and only when every value is above zero', () => {
    const log = (csv: string) => chart('line', csv, { values: { ...base.values, scale: 'log' }, legend: 'none' })
    const y = (s: Spec) => /d="M[\d.]+,([\d.]+)L[\d.]+,([\d.]+)L[\d.]+,([\d.]+)/.exec(render(s))!.slice(1).map(Number)
    const [a, b, c] = y(log('y,v\n2020,1\n2021,100\n2022,10000'))
    expect(a - b).toBeCloseTo(b - c, 1)
    const withZero = log('y,v\n2020,0\n2021,100\n2022,10000')
    expect(render(withZero)).toBe(render({ ...withZero, values: base.values }))
    expect(runChecks(withZero).some((x) => x.id === 'log' && x.serious)).toBe(true)
  })
  it('suggests a scatter for columns no single axis can hold', () => {
    const csv = 'p,Income,Life expectancy\nA,52000,81\nB,31000,77\nC,9000,70'
    expect(suggestTypes(parseText(csv))[0]).toBe('scatter')
    expect(runChecks(chart('bar', csv)).find((x) => x.id === 'unlike')?.text).toContain('Income is so much larger')
  })
  it('keeps the text size of a sheet when its theme or style changes', () => {
    const square = { ...base, width: 1080, height: 1080 }
    square.style = scaled(base.style, sheetScale(square) / sheetScale(base))
    const journal = wear(square, THEMES[1].style)
    expect(journal.textSize).toBeGreaterThan(square.style.textSize)
    expect(wear({ ...square, style: journal }, THEMES[0].style)).toEqual(square.style)
  })
  it('names a chart without a title after its columns', () => {
    expect(nameOf(chart('line', 'y,Cases,Deaths\n2020,1,2'))).toBe('Untitled, Cases and Deaths')
  })

  it('writes the number of a zero column above its base', () => {
    const svg = render(chart('column', 'p,v\nAlpha,900\nBeta,0'))
    const y = (t: string) => +new RegExp(`<text x="[\\d.]+" y="([\\d.]+)"[^>]*>${t}<`).exec(svg)![1]
    expect(y('Beta') - y('0')).toBeGreaterThan(15)
  })
  it('starts each waterfall bar where the last one stopped and ends on the sum', () => {
    const s = chart('column-waterfall', 'p,v\nIn,100\nOut,-30\nMore,5')
    expect(words(s)).toEqual(expect.arrayContaining(['+100', '−30', '+5', '75', 'Total']))
    const bars = [...render(s).matchAll(/<path d="M[\d.]+,([\d.]+)V[\d.]+Q[\d.]+,([\d.]+) /g)].map((m) => [+m[1], +m[2]])
    expect(bars[1][0]).toBeCloseTo(bars[0][1])
    expect(bars[2][0]).toBeCloseTo(bars[1][1])
    expect(bars[3][1]).toBeCloseTo(bars[2][1])
  })
  it('counts every value once in a histogram, also at the edges', () => {
    for (const list of [[1, 2, 2, 3, 10], [5, 5, 5], [0.1, 0.2, 0.3, 0.35], [-4, 0, 4]]) {
      const out = bins(list, 0)
      expect(out.reduce((a, b) => a + b.count, 0)).toBe(list.length)
      expect(out[0].from).toBeLessThanOrEqual(Math.min(...list))
    }
  })
  it('shares out exactly a hundred squares', () => {
    for (const list of [[1, 1, 1], [34, 27, 22, 11, 6], [0.4, 999]]) expect(hundred(list).reduce((a, v) => a + v, 0)).toBe(100)
  })
  it('gives treemap areas the size of their values', () => {
    const list = [50, 20, 15, 10, 5], area = ([l, t, r, b]: number[]) => (r - l) * (b - t)
    const boxes = squarify(list, [0, 0, 300, 200])
    boxes.forEach((q, i) => expect(area(q)).toBeCloseTo(list[i] * 600))
  })
  it('gives equal values the same place', () => {
    expect(places([{ v: [5] }, { v: [9] }, { v: [5] }, { v: [null] }], 1).map((p) => p[0]?.place)).toEqual([2, 1, 2, undefined])
  })
  it('turns a table with years across the top, and leaves others alone', () => {
    const wide = parseText('Country,Code,2019,2020,2021\nSpain,ES,1,2,3\nItaly,IT,4,5,6')
    expect(facing(wide)).toEqual({ turned: true, table: [['', 'Spain', 'Italy'], ['2019', '1', '4'], ['2020', '2', '5'], ['2021', '3', '6']] })
    expect(facing(parseText('City,2015,2025\nMadrid,3,4')).turned).toBe(false)
  })
  it('reads times of day, and keeps weekdays in order', () => {
    expect(timesOf(['2024-05-01 08:00', '2024-05-01T18:30'])).toEqual([Date.UTC(2024, 4, 1, 8), Date.UTC(2024, 4, 1, 18, 30)])
    expect(suggestTypes(parseText('t,v\n2024-05-01 08:00,1\n2024-05-01 12:00,4\n2024-05-01 18:00,2'))[0]).toBe('line')
    expect(isWeek(['Mon', 'Tue', 'Wed'])).toBe(true)
    expect(isWeek(['Monaco', 'Tuesday', 'Wednesday'])).toBe(false)
  })
  it('marks hours when a crowded axis covers a day or two', () => {
    const csv = 't,v\n' + Array.from({ length: 48 }, (_, i) => `2024-05-0${1 + Math.floor(i / 24)} ${String(i % 24).padStart(2, '0')}:00,${i}`).join('\n')
    expect(words(chart('line', csv))).toEqual(expect.arrayContaining(['1 May', '06:00', '2 May']))
  })
  it('gives panels their own scale only when asked', () => {
    const s = chart('column', 'p,Small,Large\na,1,100\nb,2,90', { panels: true, values: { ...base.values, axis: 'on' }, marks: { ...base.marks, numbers: 'off' } })
    expect(words(s).filter((t) => t === '100')).toHaveLength(2)
    expect(words({ ...s, free: true }).filter((t) => t === '100')).toHaveLength(1)
  })
  it('shades a range behind the columns it names', () => {
    const s = chart('column', 'p,v\na,1\nb,2\nc,3\nd,4', { bands: [{ id: 'x', from: 'b', to: 'c', label: 'Break' }] })
    expect(words(s)).toContain('Break')
    expect(render(s)).toMatch(/fill-opacity="0.35"/)
    expect(render({ ...s, bands: [{ ...s.bands[0], from: 'gone' }] })).not.toMatch(/fill-opacity="0.35"/)
  })
  it('writes the name of a narrow range in full where there is space beside it', () => {
    const years = Array.from({ length: 12 }, (_, i) => `${2010 + i},${i}`).join('\n')
    const at = (from: string, to: string) => render(chart('line', 'y,v\n' + years, { bands: [{ id: 'x', from, to, label: 'Lockdowns' }] }))
    expect(at('2013', '2014')).toContain('>Lockdowns<')
    expect(at('2020', '2021')).toContain('>Lockdowns<')
  })
  it('only takes a logo that is carried inside the chart', () => {
    const logo = (v: string) => readSpec({ ...base, style: { ...base.style, logo: v } })!.style.logo
    expect(logo('https://example.com/a.png')).toBe('')
    expect(logo('data:image/png;base64,iVBORw0KGgo=')).toContain('data:image/png')
  })
})

describe('ink on a fill', () => {
  it('reads at 4.2:1 or more on every colour of every theme', () => {
    for (const t of Object.values(THEMES)) for (const c of t.style.palette!) expect(contrast(onColor(c), c)).toBeGreaterThan(4.2)
  })
})

describe('what the fifth review found', () => {
  const chart = (type: Spec['type'], csv: string, patch: Partial<Spec> = {}) => newSpec({ type, table: parseText(csv), ...patch })
  const texts = (svg: string) => [...svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)"[^>]*>([^<]*)/g)].map((m) => ({ x: +m[1], y: +m[2], t: m[3] }))
  it('quotes the font, because a name with a number is not valid without', () => {
    expect(render(chart('bar', 'a,b\nx,1'))).toContain(`font-family="'Schibsted Grotesk Variable', sans-serif"`)
  })
  it('warns when a layer of a stacked area crosses zero', () => {
    const found = (csv: string) => runChecks(chart('area-stacked', csv)).find((c) => c.id === 'turns')
    expect(found('q,A,B\n2021,12,4\n2022,-8,6\n2023,9,5')?.serious).toBe(true)
    expect(found('q,A,B\n2021,12,-4\n2022,8,-6\n2023,9,-5')).toBeUndefined()
  })
  it('wraps a long source instead of cutting it', () => {
    const source = 'Ministry of Housing and Urban Affairs, National Statistics Institute, Regional Observatory of Mobility, City Council open data portal and a great many other institutions'
    const svg = render(chart('bar', 'a,b\nx,1', { source }))
    expect(svg).toContain('institutions')
    expect(texts(svg).filter((t) => /Source:|institutions/.test(t.t)).length).toBe(2)
  })
  it('keeps column numbers off a target line', () => {
    const svg = render(chart('column', 'a,b\nx,12.4\ny,20.1', { lines: [{ id: 'l', value: '13', label: 'Goal' }] }))
    const line = +svg.match(/y1="([\d.]+)" x2="[\d.]+" y2="\1"[^>]*stroke-dasharray="6 4"/)![1]
    const label = texts(svg).find((t) => t.t === '12.4')!
    expect(line > label.y || line < label.y - 13 * 0.8).toBe(true)
  })
  it('says why there is nothing to draw', () => {
    for (const t of ['donut', 'treemap', 'waffle'] as const) expect(render(chart(t, 'a,b\nx,0\ny,0'))).toContain('Nothing above zero in b')
  })
  it('counts rows in whole numbers', () => {
    const svg = render(chart('histogram', 'a,b\n' + [1.5, 2.5, 2.6, 4.1].map((v, i) => `r${i},${v}`).join('\n')))
    expect([...svg.matchAll(/text-anchor="end">([\d.]+)</g)].map((m) => m[1])).toEqual(['0', '1', '2'])
  })
  it('writes every point of a line when asked', () => {
    const s = chart('line', 'y,A,B\n2020,11,50\n2021,22,60\n2022,33,70')
    const on = render({ ...s, marks: { ...s.marks, numbers: 'on', all: true } })
    for (const n of [11, 22, 50, 60]) expect(on).toContain(`>${n}</text>`)
    expect(render({ ...s, marks: { ...s.marks, numbers: 'on' } })).not.toContain('>22</text>')
  })
  it('draws an arrow from a note, and reads notes saved before there were arrows', () => {
    const s = chart('line', 'y,A\n2020,1\n2021,2')
    const plain = render({ ...s, notes: [newNote({ text: 'Here' })] }), pointed = render({ ...s, notes: [newNote({ text: 'Here', to: { x: 0.8, y: 0.2, bend: true } })] })
    expect(pointed.length).toBeGreaterThan(plain.length)
    expect(pointed).not.toContain('NaN')
    expect(readSpec({ ...s, notes: [{ id: 'n', text: 'Old', x: 0.1, y: 0.2 }] })!.notes[0]).toEqual({ id: 'n', text: 'Old', x: 0.1, y: 0.2, wide: 0.4, align: 'left', color: '', bold: false, to: null, on: null })
  })
})

describe('what the sixth review found', () => {
  const chart = (type: Spec['type'], csv: string, patch: Partial<Spec> = {}) => newSpec({ type, table: parseText(csv), ...patch })
  const ids = (s: Spec) => runChecks(s).map((c) => c.id)
  it('does not call European numbers over a million unreadable', () => {
    for (const rows of ['Spain\t1.462.070\nItaly\t2.085.376\nMalta\t18.000', 'Spain\t1.462.070,50\nMalta\t18.000,10', 'Spain\t1,462,070\nMalta\t18,000'])
      expect(ids(chart('bar', 'a\tb\n' + rows))).not.toContain('unread')
    expect(ids(chart('bar', 'a\tb\nx\t1.462.070\ny\t18.000\nz\tmany'))).toContain('unread')
  })
  it('names treemap parts of one letter', () => {
    const svg = render(chart('treemap', 'p,s\nA,40\nB,25\nC,12'))
    for (const n of 'ABC') expect(svg).toContain(`>${n}</text>`)
  })
  it('shows both dots of a pair with the same value', () => {
    const dots = [...render(chart('dots', 'c,2015,2025\nAville,40,40\nBville,38,30')).matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => m[1] + ' ' + m[2])
    expect(new Set(dots).size).toBe(4)
  })
  it('knows labels that have an order of their own', () => {
    expect(inOrder(['0–14', '15–24', '25–44', '65+'])).toBe(true)
    expect(inOrder(['2019', '2020'])).toBe(true)
    expect(inOrder(['Madrid', 'Paris', 'District 9'])).toBe(false)
  })
  it('names the baseline of a panel with its own scale', () => {
    const svg = render(chart('line', 'y,N,W\n2020,5,100\n2021,7,200\n2022,10,150', { panels: true, free: true }))
    expect(svg).toContain('>5</text>')
  })
  it('says what an average is of', () => {
    const s = chart('line', 'y,A,B\n2020,1,5\n2021,3,7', { lines: [{ id: 'l', value: 'average', label: '' }] })
    expect(render({ ...s, highlight: ['A'] })).toContain('A average')
    expect(render(s)).toContain('>Average<')
  })
  it('keeps saying that rows were left out until told it is fine', () => {
    const found = runChecks(chart('line', 'y,A\n2020,1\n2021,3', { cut: 1000 })).find((c) => c.id === 'cut')!
    expect(found.text).toContain('of 1,002 rows')
    expect(found.dismiss!.apply(newSpec({ cut: 5 })).cut).toBe(0)
  })
})

describe('what the seventh review found', () => {
  const chart = (type: Spec['type'], csv: string, patch: Partial<Spec> = {}) => newSpec({ type, table: parseText(csv), ...patch })
  const goal = [{ id: 'g', value: '90', label: 'Goal' }, { id: 'a', value: 'average', label: '' }]
  const grid = 'y,A,B,C,D\n' + [2020, 2021, 2022, 2023, 2024].map((y, i) => `${y},${100 + i * 5},${130 + i * 20},${50 + i * 9},${80 + i * 3}`).join('\n')
  it('shrinks dots so that no row covers the next', () => {
    const svg = render(chart('dots', 'a,x,y\n' + Array.from({ length: 200 }, (_, i) => `Town ${i},${1e6 / (i + 1)},${7e5 / (i + 1)}`).join('\n')))
    const dots = [...svg.matchAll(/<circle cx="[\d.]+" cy="([\d.]+)" r="([\d.]+)"[^>]*stroke-width="([\d.]+)"/g)].map((m) => ({ y: +m[1], reach: +m[2] + +m[3] / 2 }))
    const pitch = [...new Set(dots.map((d) => d.y))].sort((a, b) => a - b)
    expect(dots.length).toBe(400)
    expect(Math.max(...dots.map((d) => d.reach))).toBeLessThan((pitch.at(-1)! - pitch[0]) / 199 + 0.5)
  })
  it('writes every column number, or shows the axis', () => {
    for (const lines of [[], [{ id: 'l', value: '150', label: 'Goal set by council' }]]) {
      const s = chart('column', grid, { lines }), svg = render({ ...s, marks: { ...s.marks, numbers: 'on' } })
      const all = ['100', '130', '150', '170', '190', '210', '50', '59'].every((n) => svg.includes(`>${n}</text>`))
      expect(all || /text-anchor="end">0</.test(svg)).toBe(true)
    }
  })
  it('keeps the names of two close lines apart above bars', () => {
    const svg = render(chart('bar', grid, { lines: goal }))
    const at = (name: string) => { const m = svg.match(new RegExp(`<text x="([\\d.]+)" y="([\\d.]+)"[^>]*>${name}<`))!; return [+m[1], +m[2]] }
    const [a, b] = [at('Goal'), at('Average')]
    expect(Math.abs(a[0] - b[0]) > 70 || Math.abs(a[1] - b[1]) > 12).toBe(true)
  })
  it('names lines once above panels, and reaches a target in all of them', () => {
    const svg = render(chart('column', grid, { lines: [{ id: 'g', value: '400', label: 'Goal' }], panels: true, free: true }))
    expect(svg.match(/>Goal</g)).toHaveLength(1)
    // One in the key and one in each of the four panels.
    expect(svg.match(/stroke-dasharray="6 4"/g)).toHaveLength(5)
  })
  it('keeps the end of names that start alike', () => {
    const svg = render(chart('column', 'a,b\n' + Array.from({ length: 30 }, (_, i) => `Municipality of the northern region number ${i + 1},${i + 1}`).join('\n')))
    const names = [...svg.matchAll(/>([^<]*…[^<]*)</g)].map((m) => m[1])
    expect(names.length).toBeGreaterThan(5)
    expect(new Set(names).size).toBe(names.length)
  })
  it('does not stack shares of separate groups', () => {
    expect(suggestTypes(parseText('Vote,Women,Men,All\n2016,60%,58%,59%\n2020,66%,61%,64%\nMore,50%,51%,52%')).some((t) => /stacked|share/.test(t))).toBe(false)
  })
  it('leaves the background out when asked', () => {
    expect(render(chart('bar', 'a,b\nx,1'), { bare: true })).not.toContain('<rect width="720" height="460"')
  })
})


describe('marks taken from other columns', () => {
  const base = newSpec()
  const chart = (type: Spec['type'], csv: string, marks: Partial<Spec['marks']> = {}, patch: Partial<Spec> = {}) => newSpec({ type, table: parseText(csv), marks: { ...base.marks, ...marks }, ...patch })
  const words = (s: Spec) => [...render(s).matchAll(/<text[^>]*>([^<]*)/g)].map((m) => m[1])
  const goal = { id: 'a', column: 'Goal', to: '', look: 'shade' as const, label: '', color: '' }
  const shops = 'Shop,Sales,Goal\nMadrid,40,90\nParis,30,20'

  it('takes a goal out of the bars, names it in the key and keeps it on the axis', () => {
    const s = chart('bar', shops, {}, { overlays: [goal] })
    expect(entities(s, dataOf(s)).names).toEqual(['Madrid', 'Paris'])
    expect(words(s)).toContain('Goal')
    expect(Math.max(...reach(s, drawn(s)))).toBe(90)
  })
  it('fills between lines that are hidden, and keeps them on the axis', () => {
    const s = chart('line', 'y,Mid,Low,High\n2020,5,1,9\n2021,6,2,40', {}, { series: { Low: { hidden: true }, High: { hidden: true } }, fills: [{ id: 'f', from: 'High', to: 'Low', label: 'Likely', color: '', below: '', strength: 20 }] })
    expect(words(s)).toContain('Likely')
    expect(Math.max(...reach(s, drawn(s)))).toBe(40)
  })
  it('gathers rows under a heading for each kind, in the order of the table', () => {
    const list = words(chart('bar', 'c,v,Region\nSpain,3,Europe\nJapan,9,Asia\nItaly,5,Europe', { group: 'Region', sort: 'desc' })).filter((t) => /[A-Z]/.test(t))
    expect(list.map((t) => ['Europe', 'Italy', 'Spain', 'Asia', 'Japan'].indexOf(t)).filter((i) => i >= 0)).toEqual(expect.arrayContaining([0, 1, 2, 3, 4]))
    const y = (name: string) => +new RegExp(`y="([\\d.]+)"[^>]*>${name}<`).exec(render(chart('bar', 'c,v,Region\nSpain,3,Europe\nJapan,9,Asia\nItaly,5,Europe', { group: 'Region', sort: 'desc' })))![1]
    const at = ['Europe', 'Italy', 'Spain', 'Asia', 'Japan'].map(y)
    expect(at).toEqual([...at].sort((a, b) => a - b))
  })
  it('gives each kind one color and explains it', () => {
    const s = chart('scatter', 'c,a,b,Kind\nx,1,2,Inner\ny,2,3,Outer\nz,3,1,Inner', { tint: 'Kind' }), d = drawn(s)
    expect(colorOf(s, d, 'x')).toBe(colorOf(s, d, 'z'))
    expect(colorOf(s, d, 'x')).not.toBe(colorOf(s, d, 'y'))
    expect(words(s)).toEqual(expect.arrayContaining(['Inner', 'Outer']))
  })
  it('reads the new parts of a saved chart and drops what is broken', () => {
    const s = chart('table', shops, {}, { overlays: [goal], series: { Sales: { show: 'bar' } } })
    expect(readSpec(JSON.parse(JSON.stringify(s)))).toMatchObject({ overlays: [goal], series: { Sales: { show: 'bar' } } })
    expect(readSpec({ ...JSON.parse(JSON.stringify(s)), overlays: 'x', fills: [3], series: { Sales: { show: 'fire' } } })).toMatchObject({ overlays: [], fills: [], series: { Sales: {} } })
  })
})

it('shows every chart type once in the picker', () => {
  expect(KINDS.flatMap(([, ids]) => ids).sort()).toEqual(TYPES.map((t) => t.id).sort())
})

describe('dot spread, calendar and table', () => {
  const chart = (type: Spec['type'], csv: string, patch: Partial<Spec> = {}) => newSpec({ type, table: parseText(csv), ...patch })
  const words = (s: Spec) => [...render(s).matchAll(/<text[^>]*>([^<]*)/g)].map((m) => m[1])
  const day = (i: number) => new Date(Date.UTC(2025, 0, 1) + i * 864e5).toISOString().slice(0, 10)
  const daily = (n: number) => 'Day,Rain\n' + Array.from({ length: n }, (_, i) => `${day(i)},${(i * 7) % 23}`).join('\n')

  it('moves dots apart until none covers another', () => {
    const xs = Array.from({ length: 60 }, (_, i) => (i * 13) % 50).sort((a, b) => a - b), ys = swarm(xs, 3, 200)
    for (let i = 0; i < xs.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(xs[i] - xs[j], ys[i] - ys[j])).toBeGreaterThan(5.8)
  })
  it('draws a dot for every value, and a row for each kind when grouped', () => {
    const csv = 'p,Pay,Team\na,3,Red\nb,4,Blue\nc,5,Red', base = newSpec()
    expect(render(chart('strip', csv)).match(/<circle/g)).toHaveLength(3)
    expect(words(chart('strip', csv, { marks: { ...base.marks, group: 'Team' } }))).toEqual(expect.arrayContaining(['Red', 'Blue']))
  })
  it('names every month of a year and asks for dates when there are none', () => {
    const s = chart('calendar', daily(365))
    for (const m of ['Jan', 'Feb', 'Mar', 'Jun', 'Jul', 'Dec']) expect(words(s)).toContain(m)
    expect(runChecks(s).map((c) => c.id)).not.toContain('dates')
    expect(runChecks(chart('calendar', 'c,v\nParis,3\nRome,4')).map((c) => c.id)).toContain('dates')
  })
  it('says when two rows share a day', () => {
    expect(runChecks(chart('calendar', daily(20) + '\n2025-01-03,9')).find((c) => c.id === 'twice')!.text).toMatch(/^1 row shares/)
  })
  it('counts the rows of a table that do not fit, and one step makes room', () => {
    const s = chart('table', 'c,v\n' + Array.from({ length: 40 }, (_, i) => `Row ${i},${i}`).join('\n'))
    expect(words(s).some((t) => /^and \d+ more rows$/.test(t))).toBe(true)
    const taller = runChecks(s).find((c) => c.id === 'rows')!.fix!.apply(s)
    expect(words(taller)).toContain('Row 39')
    expect(words(taller).some((t) => /more rows/.test(t))).toBe(false)
  })
  it('joins the columns of a table with a line only when they have an order', () => {
    expect(words(chart('table', 'c,2020,2021,2022\nx,1,2,3\ny,2,3,4'))).toContain('2020 to 2022')
    expect(words(chart('table', 'c,Madrid,Paris,Rome\nx,1,2,3\ny,2,3,4'))).not.toContain('Madrid to Rome')
  })
  it('keeps names and numbers whole in a narrow table', () => {
    const s = chart('table', 'City,Country,2021,2022,2023,2024\nBarcelona,Spain,1234,2345,3456,4567', { width: 380 })
    expect(words(s)).toEqual(expect.arrayContaining(['Barcelona', '2021', '2024', '1,234', '4,567']))
  })
})

it('keeps mixed columns behind lines through save and export, skipping gaps', () => {
  const spec = newSpec({
    type: 'line', table: parseText('Date,Trend,Daily\n2025-01-01,91,92\n2025-01-02,92,\n2025-01-20,93,94'),
    series: { Daily: { columns: true, color: '#129876' } },
  })
  const saved = readSpec(JSON.parse(JSON.stringify(spec)))!
  expect(reach(saved, drawn(saved))).toContain(0)
  const svg = render(saved, { edit: true })
  expect(svg.indexOf('data-part="series:Daily"')).toBeLessThan(svg.indexOf('data-part="series:Trend"'))
  expect(render(saved).match(/<rect [^>]*fill="#129876"/g)).toHaveLength(2)
  expect(render(saved, { thumb: true })).not.toMatch(/NaN|Infinity/)
})

describe('geographic maps', () => {
  it('uses the first matching place, warns about repeated aliases and unknown names', () => {
    const s = newSpec({type: 'region-map', table: parseText('State,Visits\nCA,100\nCalifornia,999\nTX,5\nAtlantis,42')})
    expect(runChecks(s).find(x => x.id === 'locations')?.text).toContain('California, Atlantis')
    const svg = render(s, {tips: true})
    expect(svg).toContain('California\nVisits: 100')
    expect(svg).toContain('Texas\nVisits: 5')
    expect(svg).not.toContain('Visits: 999')
  })
  it('preserves the base map and chosen measure in a backup and exports static SVG', () => {
    const s = newSpec({type: 'symbol-map', map: { ...newSpec().map, base: 'world', value: 'Trips', names: 'off', missing: '' }, table: parseText('Country,Cost,Trips\nSpain,4,36\nUK,4,9\nUSA,4,-5')})
    const saved = readSpec(JSON.parse(JSON.stringify(s)))!
    expect(drawn(saved).series[0].name).toBe('Trips')
    expect(runChecks(saved).some(x => x.id === 'negative-area')).toBe(true)
    const svg = render(saved)
    expect(svg.match(/<circle [^>]*fill-opacity/g)).toHaveLength(2)
    expect(svg).not.toMatch(/NaN|Infinity|data-tip/)
    expect(render(saved,{tips:true})).toContain('United Kingdom\nTrips: 9')
  })
})

describe('places on a map', () => {
  const map = (csv: string, patch: Partial<Spec> = {}, type: Spec['type'] = 'region-map') => newSpec({ type, table: parseText(csv), ...patch })
  const own = (patch: Partial<Spec['map']>) => ({ ...newSpec().map, ...patch })

  it('knows a country by its names, codes and common spellings', () => {
    for (const same of [['Spain', 'España', 'Spanien', 'ES', 'ESP', 'espagne'], ['Democratic Republic of Congo', 'Congo, Dem. Rep.', 'DR Congo', 'COD'], ["Côte d'Ivoire", 'Ivory Coast', 'Costa de Marfil'], ['Turkey', 'Türkiye', 'Turquía'], ['South Korea', 'Korea, Rep.', 'Corea del Sur'], ['United Kingdom', 'UK', 'Reino Unido']])
      expect(new Set(same.map((n) => [...matchPlaces([n], 'world').rows.keys()][0])).size, same[0]).toBe(1)
    expect(matchPlaces(['Bosnia and Herzegovina', 'Central African Republic', 'South Sudan', 'Equatorial Guinea', 'Kosovo', 'North Macedonia', 'Eswatini', 'Timor-Leste', 'Myanmar', 'Vatican'], 'world').missing).toEqual([])
  })
  it('gives every state its own postal code', () => {
    const { rows, missing } = matchPlaces(['DE', 'DC', 'WA', 'WV', 'HI'], 'states'), at = (i: number) => viewOf('states').regions.find((q) => rows.get(q.id) === i)!.name
    expect(missing).toEqual([])
    expect([0, 1, 2, 3, 4].map(at)).toEqual(['Delaware', 'District of Columbia', 'Washington', 'West Virginia', 'Hawaii'])
  })
  it('finds the closest map on its own', () => {
    const base = (list: string) => matchPlaces(list.split(',')).base
    expect(base('Spain,France,Turkey,Italy,Greece,Germany,Poland')).toBe('europe')
    expect(base('Spain,Chile,Japan')).toBe('world')
    expect(base('CA,TX,Georgia')).toBe('states')
    expect(base('Madrid,Barcelona,Orense,La Coruña')).toBe('spain')
    expect(base('Madrid,Cataluña,Galicia,País Vasco')).toBe('spain-regions')
  })
  it('names the maker of the map of Spain, as its license asks', () => {
    expect(render(map('p,v\nMadrid,3\nBarcelona,4'))).toContain('IGN España')
    expect(render(map('p,v\nFrance,3\nItaly,4'))).not.toContain('IGN')
  })
  it('puts rows with a latitude and longitude on the map, also without a number', () => {
    const svg = render(map('Office,lat,lon\nMadrid,40.4,-3.7\nLas Palmas,28.1,-15.4\nNowhere,,', {}, 'symbol-map'))
    expect(svg.match(/<circle [^>]*fill-opacity/g)).toHaveLength(2)
    expect(svg).toContain('Las Palmas')
    expect(runChecks(map('Office,lat,lon\nMadrid,40.4,-3.7\nNowhere,,', {}, 'symbol-map')).find((c) => c.id === 'locations')?.text).toContain('Nowhere')
  })
  it('splits places into steps of equal size when asked', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 100], s = map('p,v\nFrance,1', { map: own({ steps: 4, even: true }) })
    const { color } = scaleOf(s, values), sizes = new Map<string, number>()
    for (const v of values) sizes.set(color(v), (sizes.get(color(v)) ?? 0) + 1)
    expect([...sizes.values()]).toEqual([2, 2, 2, 2])
  })
  it('gives losses and gains colors of their own', () => {
    const { color } = scaleOf(map('p,v\nFrance,1'), [-5, 0, 5])
    expect(new Set([-5, 0, 5].map(color)).size).toBe(3)
  })
  it('colors places by a word, such as who won', () => {
    const s = map('State,Votes,Winner\nTexas,40,Red\nOhio,17,Red\nMaine,4,Blue'), svg = render({ ...s, marks: { ...s.marks, tint: 'Winner' } })
    expect(svg).toMatch(/>Red</)
    expect(svg).toMatch(/>Blue</)
  })
  it('finds room for a name only where all of it is on land', () => {
    const chile = viewOf('south-america').regions.find((q) => q.name === 'Chile')!, brazil = viewOf('south-america').regions.find((q) => q.name === 'Brazil')!
    expect(chile.room(90, 20)).toBeNull()
    expect(brazil.room(90, 20)).not.toBeNull()
  })
})

describe('events, ties and labels', () => {
  const base = newSpec()
  const line = (patch: Partial<Spec> = {}) => newSpec({ type: 'line', table: parseText('y,Spain,Japan\n2019,3,9\n2020,8,2\n2021,4,5'), ...patch })
  const event = (from: string, label = 'Lockdown') => ({ id: 'e', from, to: '', label })
  const at = (svg: string) => +/<line x1="([\d.]+)" y1="[\d.]+" x2="\1"[^>]*stroke-dasharray/.exec(svg)![1]

  it('places an event between two rows, by its date', () => {
    const [a, mid, b] = ['2019', '2020-07-02', '2021'].map((from) => at(render(line({ bands: [event(from)] }))))
    const year = at(render(line({ bands: [event('2020')] })))
    expect(mid).toBeCloseTo((year + b) / 2, 0)
    expect(a).toBeLessThan(year)
    expect(render(line({ bands: [event('2020-07-02')] }))).toContain('Lockdown')
  })
  it('leaves out an event outside the dates, and says it cannot be placed', () => {
    expect(render(line({ bands: [event('1999')] }))).not.toContain('Lockdown')
    expect(['2020', '2020-03-14', '1999', 'soon', ''].map((t) => canPlace(['2019', '2020', '2021'], t))).toEqual([true, true, false, false, false])
  })
  it('moves a tied note along with its value', () => {
    const s = newSpec({ table: parseText('p,v\na,10\nb,5'), values: { ...base.values, max: '20' } }), [x, y] = spotOf(spotsOf(s), { row: 'b', col: 'v' })!
    const note = newNote({ text: 'Tied', x: 0.6, y: 0.5, to: { x: x / s.width, y: y / s.height, bend: true }, on: { row: 'b', col: 'v' } })
    const left = (t: Spec) => +/<text x="([\d.]+)"[^>]*>Tied</.exec(render(t))![1]
    const now = left({ ...s, notes: [note] })
    expect(now).toBeCloseTo(0.6 * s.width, 0)
    expect(left({ ...s, notes: [note], table: parseText('p,v\na,10\nb,2') })).toBeLessThan(now - 50)
    const gone = { ...s, notes: [note], table: parseText('p,v\na,10\nc,2') }
    expect(render(gone)).not.toContain('>Tied<')
    const check = runChecks(gone).find((c) => c.id === 'adrift')!
    expect(check.fix!.apply(gone).notes).toEqual([])
    expect(render(check.dismiss!.apply(gone))).toContain('>Tied<')
  })
  it('knows where every kind of chart draws its values', () => {
    for (const type of ['bar', 'column', 'line', 'area', 'dots', 'scatter', 'bar-lollipop', 'column-stacked', 'heatmap', 'donut', 'table', 'treemap', 'bump', 'strip', 'waffle'] as const) expect(spotsOf(line({ type })).size, type).toBeGreaterThan(1)
    expect(spotsOf(newSpec({ type: 'region-map', table: parseText('p,v\nSpain,1\nFrance,2') })).size).toBe(2)
  })
  it('labels the chosen points with their value or with words', () => {
    const svg = render(line({ points: [{ row: '2020', col: 'Spain', text: '' }, { row: '2020', col: 'Japan', text: 'A bad year' }, { row: '1999', col: 'Japan', text: 'Gone' }] }))
    expect(svg).toMatch(/>8<\/text>/)
    expect(svg).toContain('A bad year')
    expect(svg).not.toContain('Gone')
  })
  it('writes the difference with its sign, in points for shares', () => {
    const s = newSpec({ type: 'dots', table: parseText('p,a,b\nx,38%,64%\ny,50%,41%'), format: { ...base.format, suffix: '%' }, marks: { ...base.marks, gap: true } })
    expect(render(s)).toMatch(/>\+26</)
    expect(render(s)).toMatch(/>−9</)
  })
  it('puts flags before countries only', () => {
    const s = newSpec({ table: parseText('p,v\nEspaña,3\nAtlantis,4'), labels: { ...base.labels, flags: true } })
    expect(render(s).match(/<svg x=/g)).toHaveLength(1)
    expect(render({ ...s, labels: base.labels })).not.toContain('<svg x=')
  })
})

describe('styled words', () => {
  const word = (text: string, patch = {}) => ({ text, color: '#c43d3d', bold: false, mark: false, ...patch })
  const s = (patch: Partial<Spec>) => newSpec({ table: parseText('y,Spain,Japan\n2020,3,9\n2021,8,2\n2022,4,5'), type: 'line', ...patch })
  it('colors whole words, not parts of others', () => {
    const svg = render(s({ title: 'US and USA', words: [word('US')] }))
    expect(svg.match(/<tspan fill="#c43d3d"/g)).toHaveLength(1)
    expect(svg).toContain('</tspan> and USA')
  })
  it('gives the longer phrase its own look', () => {
    expect(render(s({ title: 'New York beats York', words: [word('York'), word('New York', { color: '#0b84a5' })] }))).toMatch(/#0b84a5">New York<\/tspan> beats <tspan fill="#c43d3d">York</)
  })
  it('finds a phrase that runs on to the next line', () => {
    const svg = render(s({ title: 'Many more people than ever before in history went to the south coast of Spain this year', words: [word('people than ever before in history went to the south coast of Spain')] }))
    expect(svg.match(/<tspan fill="#c43d3d"/g)!.length).toBeGreaterThan(1)
  })
  it('styles descriptions and notes, and escapes what is typed', () => {
    const svg = render(s({ description: 'In <b> Spain', notes: [newNote({ text: 'Spain + 1 (record)' })], words: [word('Spain', { mark: true }), word('(record)', { bold: true })] }))
    expect(svg.match(/<rect [^>]*fill="#c43d3d"/g)).toHaveLength(2)
    expect(svg).toContain('font-weight="700">(record)')
    expect(svg).not.toContain('<b>')
  })
  it('keeps only readable looks from a saved chart', () => {
    const { words } = readSpec({ ...s({}), words: [word('a'), word('a'), { text: '' }, { text: 'b', color: 'red"/>' }, 5] })!
    expect(words).toEqual([word('a'), word('b', { color: '' })])
  })
  it('writes the highest and lowest value of a line', () => {
    const base = s({}), svg = render({ ...base, highlight: ['Spain'], marks: { ...base.marks, peaks: true } })
    expect(svg).toMatch(/font-weight="700"[^>]*>8</)
    expect(svg).toMatch(/font-weight="700"[^>]*>3</)
    expect(svg).not.toMatch(/font-weight="700"[^>]*>9</)
    // At the end of the line, the number stands after the name.
    expect(render({ ...base, highlight: ['Up'], table: parseText('y,Up,Down\n2020,3,9\n2021,4,2\n2022,8,5'), marks: { ...base.marks, peaks: true } })).toMatch(/Up<tspan[^>]*>8</)
  })
})
