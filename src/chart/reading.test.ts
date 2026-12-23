import { describe, expect, test } from 'vitest'
import { dataOf, readPaste, timesOf } from './data'
import { draft } from './draft'
import { facing } from './long'
import { render } from './render'
import { template } from './reuse'

const values = (text: string) => dataOf(draft(facing(readPaste(text).full).table)).series.map((x) => x.values)
const cats = (text: string) => facing(readPaste(text).full).table.slice(1).map((r) => r[0])
const words = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)/g)].map((m) => m[1])

describe('tables as people paste them', () => {
  test('short German and French words for large numbers', () => {
    expect(values('Firma\tUmsatz\nA\t12,5 Mio.\nB\t1,2 Mrd.\nC\t800 Tsd.')).toEqual([[12.5e6, 1.2e9, 8e5]])
    expect(values('Pays\tPIB\nA\t2,5 Md€\nB\t3 Mds €')).toEqual([[2.5e9, 3e9]])
  })
  test('a Markdown table, whatever stands around it', () => {
    const text = '## Sales by year\n\n| Year | **Sales** |\n|:---|---:|\n| 2020 | 12 |\n| 2021 | 15 |\n\nAs reported.'
    expect(readPaste(text).table).toEqual([['Year', 'Sales'], ['2020', '12'], ['2021', '15']])
    expect(readPaste('Year | Sales\n--- | ---\n2020 | 12').table).toEqual([['Year', 'Sales'], ['2020', '12']])
  })
  test('Chinese and Japanese dates', () => {
    expect(timesOf(['2018年', '2019年'])).toEqual([Date.UTC(2018, 0), Date.UTC(2019, 0)])
    expect(timesOf(['2024年3月', '2024年4月'])).toEqual([Date.UTC(2024, 2), Date.UTC(2024, 3)])
  })
  test('names win over the codes beside them', () => {
    expect(cats('Area code\tArea\tRate\nE06000001\tHartlepool\t5.1\nE06000002\tRedcar\t6.2')).toEqual(['Hartlepool', 'Redcar'])
    expect(cats('Code\tDépartement\tTaux\n2A\tCorse-du-Sud\t5\n2B\tHaute-Corse\t6\n01\tAin\t4')).toEqual(['Corse-du-Sud', 'Haute-Corse', 'Ain'])
    expect(cats('Quarter\tEvent\tSales\n2024Q1\tLaunch\t5\n2024Q2\tFair\t6')).toEqual(['2024Q1', '2024Q2'])
  })
  test('provinces name the rows when their regions repeat', () => {
    expect(cats('Region\tProvince\tUnemployed\nAndalucía\tSevilla\t20\nAndalucía\tCádiz\t24\nGalicia\tLugo\t9')).toEqual(['Sevilla', 'Cádiz', 'Lugo'])
  })
})

test('panels with scales of their own have their own unit and decimals', () => {
  const said = words(render(draft([['Year', 'Revenue (€)', 'Margin (%)', 'Staff'], ['2020', '1200', '10.5', '30'], ['2021', '1500', '11.5', '31'], ['2022', '2100', '13.5', '33']], 'line')))
  expect(said).toEqual(expect.arrayContaining(['€1,200', '30', '33']))
  expect(said.some((t) => /^\d\d(\.\d)?%$/.test(t))).toBe(true)
  expect(said).not.toContain('30.5')
})

test('one emphasized line among many is named, without a key of all the others', () => {
  const names = Array.from({ length: 14 }, (_, i) => `Country ${i + 1}`), table = [['Year', ...names], ...[2020, 2021, 2022].map((y, k) => [String(y), ...names.map((_, i) => String(20 + i + k))])]
  expect(words(render({ ...draft(table, 'line'), panels: false, highlight: ['Country 5'] })).filter((t) => t.startsWith('Country'))).toEqual(['Country 5'])
  expect(words(render({ ...draft(table, 'line'), panels: false })).filter((t) => t.startsWith('Country'))).toHaveLength(14)
})

test('a template leaves the source behind', () => {
  expect(template({ ...draft([['a', 'b'], ['x', '1']]), source: 'Old office' }).source).toBe('')
})
