import { describe, expect, it } from 'vitest'
import { runChecks } from './checks'
import { parseText, readTable, suggestTypes } from './data'
import { render } from './render'
import { newSpec, readSpec } from './themes'
import { toPage } from './page'
import { TYPES } from './types'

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
