import { describe, expect, it } from 'vitest'
import { runChecks } from './checks'
import { parseText, readPaste, readTable, readUnit, suggestTypes, timesOf } from './data'
import { axisEnds, colorOf, formatter, render } from './render'
import { newSpec, readSpec } from './themes'
import { toPage } from './page'
import { TYPES, type Spec } from './types'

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
    expect(svg).toContain('Average 3')
    expect(svg).toContain('Goal 90')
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
  const words = (s: Spec) => [...render(s).matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1])
  const base = newSpec()

  it('gives a slope no end value when the table has none', () => {
    const out = words(chart('slope', 'y,Madrid,Paris\n2020,10,12\n2024,,18'))
    expect(out).toContain('Madrid')
    expect(out).toContain('Paris 18')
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
    expect(out.some((t) => t.endsWith('… 654,321'))).toBe(true)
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
  it('says so when only some rows are drawn', () => {
    expect(words(chart('bar', 'p,v\na,1\nb,2\nc,3', { marks: { ...base.marks, limit: 2, sort: 'desc' } }))).toEqual(expect.arrayContaining(['c', 'b', 'Showing 2 of 3']))
  })
  it('draws one panel per series on the same scale', () => {
    const out = words(chart('column', 'p,Small,Large\na,1,100\nb,2,90', { panels: true, values: { ...base.values, axis: 'on' } }))
    expect(out).toEqual(expect.arrayContaining(['Small', 'Large']))
    expect(out.filter((t) => t === '100').length).toBeGreaterThanOrEqual(2)
  })
})
