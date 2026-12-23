import { expect, test } from 'vitest'
import { examples } from '../examples'
import { said } from '../picture/shades'
import { runChecks } from './checks'
import { readPaste, sayCats, suggestTypes } from './data'
import { draft } from './draft'
import { publicTable } from './page'
import { loadCities, thinned } from './places'
import { render } from './render'

test('every chart is a file other programs can open, without an attribute written twice', async () => {
  await loadCities()
  for (const { spec: s } of examples()) for (const [tag] of render(s).matchAll(/<[a-z][^>]*>/gi)) {
    const names = [...tag.matchAll(/\s([\w:-]+)="[^"]*"/g)].map((m) => m[1])
    expect(names, `${s.type}: ${tag.slice(0, 200)}`).toHaveLength(new Set(names).size)
  }
}, 60_000)

test('a published route map lists where each route goes', () => {
  const s = draft([['From', 'To', 'Boats'], ['Madrid', 'Paris', '12'], ['Madrid', 'Rome', '8']], 'route-map')
  expect(publicTable(s)[0]).toEqual(['From', 'To', 'Boats'])
})

test.each([
  ['Household spending by category, 2023\nCategory,2021,2022,2023\nFood,12,13,14\nRent,30,31,33', 'Household spending by category, 2023', ['Category', '2021', '2022', '2023']],
  ['Spending, by category, 2023\nIn thousands of euros\nCategory,Amount\nFood,12\nRent,30', 'Spending, by category, 2023', ['Category', 'Amount']],
  ['Spending by category, 2023\nCategory,Amount\nFood,12\nRent,30', 'Spending by category, 2023', ['Category', 'Amount']],
])('a title with a comma stays whole above the data', (text, title, head) => {
  const read = readPaste(text)
  expect(read.title).toBe(title)
  expect(read.table[0]).toEqual(head)
  expect(read.table.at(-1)![0]).toBe('Rent')
})

test.each(['City, Rent\nMadrid, 12\nParis, 30', 'City, 2023\nMadrid,12\nParis,30', 'Name,Rent\n"Paris, north",30\nRome,12'])('a heading with a space after its comma is still a heading', (text) => {
  expect(readPaste(text).table[0].map((c) => c.trim())).toEqual(text.split('\n')[0].split(',').map((c) => c.trim()))
  expect(readPaste(text).title).toBe('')
})

test('a stack stops where one of its layers is missing', () => {
  const table = [['Year', 'A', 'B'], ['2018', '5', '4'], ['2019', '6', '5'], ['2020', '7', ''], ['2021', '6', '5'], ['2022', '7', '6']], s = draft(table, 'area-stacked')
  const layers = (svg: string) => [...svg.matchAll(/<path d="([^"]*)" fill="#[0-9a-f]{6}"\/>/g)].map((m) => m[1].split('M').length - 1)
  expect(layers(render(s))).toEqual([2, 2])
  expect(runChecks(s).find((c) => c.id === 'missing')?.text).toContain('stops there')
  // A layer that starts later adds nothing before it, which is true.
  expect(layers(render({ ...s, table: table.map((r, i) => (i === 3 ? ['2020', '7', '5'] : i === 1 ? ['2018', '5', ''] : r)) }))).toEqual([1, 1])
})

test('more than eight lines get a small chart each', () => {
  const table = (n: number) => [['Year', ...Array.from({ length: n }, (_, i) => `City ${i + 1}`)], ...[2020, 2021, 2022, 2023].map((y) => [String(y), ...Array.from({ length: n }, (_, i) => String(20 + ((y * (i + 3)) % 17)))])]
  expect(draft(table(12), 'line').panels).toBe(true)
  expect(draft(table(6), 'line').panels).toBe(false)
})

test('answers that people could combine are not offered as slices', () => {
  expect(suggestTypes([['Reason', 'Share'], ['Price', '80%'], ['Time', '70%'], ['Place', '65%']])).not.toContain('donut')
  expect(suggestTypes([['Reason', 'Share'], ['Price', '50%'], ['Time', '30%'], ['Place', '20%']])).toContain('donut')
})

test('a date with one reading is written out, and one with two stays as typed', () => {
  expect(sayCats(['13/01/2024', '14/01/2024'], 'typed', 'en-US')).toEqual(['13 Jan 2024', '14 Jan 2024'])
  expect(sayCats(['03/01/2024', '03/02/2024', '03/03/2024'], 'typed', 'en-US')[0]).toMatch(/2024/)
})

test('neighbours keep the same points on the border they share', () => {
  const border = Array.from({ length: 41 }, (_, i) => `10,${(i / 4).toFixed(1)}`), left = `M0,0L${border.join('L')}L0,10Z`, right = `M20,0L20,10L${[...border].reverse().join('L')}Z`
  const on = (d: string) => (d.match(/\b10,[\d.]+/g) ?? []).sort(), [a, b] = thinned([left, right])
  expect(on(a)).toEqual(on(b))
  expect(on(a).length).toBeLessThan(25)
  expect(a.length).toBeLessThan(left.length)
})

test('an enormous number is written short', () => {
  expect(render(draft([['Star', 'Size'], ['A', '1e300'], ['B', '4e299']], 'bar'))).not.toMatch(/0{3},000,000/)
})

test('colors have names', () => {
  expect(['#0b84a5', '#c4351f', '#6e6e6e', '#1b3a8a', '#f3a712'].map(said)).toEqual(['teal', 'red', 'grey', 'dark blue', 'yellow'])
})
