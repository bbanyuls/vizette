import { expect, test } from 'vitest'
import { examples } from '../examples'
import { said } from '../picture/shades'
import { runChecks } from './checks'
import { credited, daysOf, markOf, parseText, readPaste, sayCats, suggestTypes } from './data'
import { draft } from './draft'
import { findings } from './findings'
import { publicTable, toPage, widest } from './page'
import { focusOf, loadCities, matchPlaces, thinned, viewOf } from './places'
import { render } from './render'
import { placed, PLACES } from './sizes'
import { newSpec, sized } from './themes'
import type { Spec } from './types'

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

test('a semicolon table reads 18.142 as eighteen thousand, and a comma table as a decimal', () => {
  expect(markOf('Provincia;Renta\nMadrid;18.142\nSevilla;11.300')).toBe(',')
  expect(markOf('Place;Share\nMadrid;18.14\nSevilla;11.3')).toBe('auto')
  expect(markOf('Place,Share\nMadrid,18.142\nSevilla,11.300')).toBe('auto')
  expect(markOf('Name\tNote; more\nMadrid\t18.142\nSevilla\t11.300')).toBe('auto')
})

test('a footnote whose mark is on a name goes with the chart, and the others are left out', () => {
  const p = readPaste('Item\tCost\nHousing and fuel¹\t12\nFood\t9\n¹ Includes imputed rent.\n* Not final\nSource: Office')
  expect(p).toMatchObject({ source: 'Office', foot: ['¹ Includes imputed rent.'], left: ['* Not final'] })
  expect(credited(p.source, p.foot)).toBe('Office. ¹ Includes imputed rent.')
  const s = { ...draft(p.table), source: credited('', p.foot) }
  expect(render(s)).toContain('>¹ Includes imputed rent.<')
  expect(runChecks(s).some((c) => c.id === 'source')).toBe(true)
})

test('routes over one ocean do not show the whole world, and routes around it do', () => {
  const near: [number, number][] = [[-74, 40.7], [-3.7, 40.4], [12.5, 41.9]]
  expect(focusOf('', 'world', [], near)).toEqual({ places: [], points: near })
  expect(focusOf('', 'world', [], [...near, [139.7, 35.7]])).toBeNull()
  expect(focusOf('all', 'world', [], near)).toBeNull()
})

test('a continent moves closer to the places that have data', () => {
  const small = matchPlaces(['Spain', 'France', 'Italy']).rows, width = (zoom: Parameters<typeof viewOf>[2]) => { const [a, b] = [[-9, 40], [18, 40]].map(([lon, lat]) => viewOf('europe', 1.5, zoom).at(lon, lat)![0]); return b - a }
  const near = focusOf('', 'europe', [...small.keys()])
  expect(near).toMatchObject({ part: true })
  expect(width(near)).toBeGreaterThan(width(null) * 1.3)
})

test('low panels keep two numbers on their axis and write the years once in each column', () => {
  const names = 'ABCDEFGHIJKL'.split(''), table = parseText(`Year,${names.join()}\n` + [2019, 2020, 2021, 2022].map((y, i) => `${y},${names.map((_, j) => 20 + i * 7 + j).join()}`).join('\n'))
  const svg = render({ ...newSpec({ type: 'line', table, title: 'A headline that takes two lines because it says what the figures show and why', description: 'Share of people', height: 400 }), panels: true })
  const said = (t: string) => svg.split(`>${t}</text>`).length - 1
  expect(said('0')).toBe(12)
  expect(said('40') + said('50') + said('60')).toBeGreaterThanOrEqual(12)
  expect(said('2019')).toBeLessThan(12)
})

test('a note over a shaded range has an outline of that shade', () => {
  const s = newSpec({ type: 'line', table: parseText('Year,A\n2019,4\n2020,5\n2021,3\n2022,6'), bands: [{ id: 'b', from: '2019', to: '2022', label: '' }] })
  const note = { id: 'n', text: 'Here', x: 0.4, y: 0.5, wide: 0.3, color: '', bold: false, align: 'left' as const }
  const outline = (t: Spec) => /data-part="note:n".*?stroke="([^"]+)"/.exec(render(t, { edit: true }))![1]
  expect(outline({ ...s, notes: [note] as Spec['notes'], bands: [] })).toBe(s.style.background)
  expect(outline({ ...s, notes: [note] as Spec['notes'] })).not.toBe(s.style.background)
})

test('text for a link picture is large enough for a feed', () => {
  const link = PLACES.find((p) => p.name === 'LinkedIn link')!
  expect(sized(newSpec({ table: parseText('A,B\nx,1\ny,2') }), link.width, link.height, link.by).style.textSize).toBeGreaterThanOrEqual(24)
})

test('a published page has the link to its data under the chart, and grows with its column', () => {
  const page = toPage(newSpec({ table: parseText('A,B\nx,1\ny,2') }), '')
  expect(page.indexOf('<button id="show-data"')).toBeGreaterThan(page.indexOf('id="graphic"'))
  expect(widest(newSpec({ width: 720 }))).toBeGreaterThan(900)
})

test('small numbers beside very large ones keep the decimals that tell them apart', () => {
  const s = draft(parseText('Country\tGDP ($)\tPer head\tGrowth\nUS\t27720700000000\t82769\t0.029\nChina\t17794800000000\t12614\t0.052\nIndia\t3567550000000\t2481\t0.082'), 'bar'), svg = render(s)
  expect(s.panels).toBe(true)
  for (const said of ['$27.7T', '82.8K', '0.029', '0.052', '0.082']) expect(svg).toContain(`>${said}</text>`)
  for (const said of ['0.029', '0.052', '0.082']) expect(render({ ...s, type: 'table' })).toContain(`>${said}</text>`)
})

test('years of birth and death are written without a comma', () => {
  const s = draft(parseText('Person,Start,End\nAda,1939,1975\nBen,1950,2014\nCleo,1962,1999'), 'dots')
  expect(render(s)).toContain('>1940</text>')
  expect(render(s)).not.toMatch(/>1,9\d\d</)
  expect(findings(s).map((f) => f.text).join()).not.toContain('1,9')
})

test('an idea about every row needs every row', () => {
  const said = (rows: string) => findings(draft(parseText(rows), 'dots')).map((f) => f.id)
  expect(said('Item,2022,2023\nFood,10,12\nRent,20,24\nFun,5,7')).toContain('all')
  expect(said('Item,2022,2023\nFood,10,12\nRent,20,24\nFun,5,7\nSchool,,9')).not.toContain('all')
  expect(said('Place,Jobs,Share\nA,1200,34\nB,900,31\nC,700,22')).not.toContain('all')
})

test('a calendar takes days, not years or months', () => {
  expect(daysOf(['2019', '2020', '2021'])).toBeNull()
  expect(daysOf(['2024-01', '2024-02', '2024-03'])).toBeNull()
  expect(daysOf(['2024-01-01', '2024-01-08', '2024-01-15'])).toHaveLength(3)
})

test('the name of a target stands where no line passes behind it', () => {
  const s = newSpec({ type: 'line', table: parseText('Year,A,B\n' + Array.from({ length: 10 }, (_, i) => `${2015 + i},${11 + i * 0.9},${10 + i * 0.6}`).join('\n')) })
  const at = (value: string) => Number(/data-part="ref:t".*?<text x="([\d.]+)"/.exec(render({ ...s, lines: [{ id: 't', value, label: '' }] }, { edit: true }))![1])
  // At 3 the space under both lines is empty, at 12 both of them start right there.
  expect(at('3')).toBeLessThan(at('12'))
})

test('a short picture keeps the name of every row at the size of the other words', () => {
  const names = ['Housing', 'Food', 'Transport', 'Restaurants', 'Health', 'Clothing', 'Education'], s = draft(parseText('Item,2019,2024\n' + names.map((n, i) => `${n},${9000 - i * 1200},${9800 - i * 1300}`).join('\n')), 'dots')
  const made = placed({ ...s, title: 'What a household spends in a year' }, 1070, 497, 1.7), svg = render(made)
  for (const n of names) expect(svg).toMatch(new RegExp(`font-size="${made.style.textSize}"[^>]*>${n}</text>`))
  expect(made.style.textSize).toBeGreaterThan(sized(s, 1070, 497).style.textSize)
})

test('routes over an ocean are cut to that ocean', () => {
  const near: [number, number][] = [[-74, 4.7], [-3.7, 40.4], [12.5, 41.9], [-0.1, 51.5]]
  expect(focusOf('', 'world', [], near)).toEqual({ places: [], points: near })
})

test('a footnote in square brackets stays with the name that has its mark', () => {
  const p = readPaste('Item\t2022\t2023\nFood\t10\t12\nClothing [a]\t4\t5\n[a] Provisional')
  expect(p.foot).toEqual(['[a] Provisional'])
  expect(p.table).toHaveLength(3)
})
