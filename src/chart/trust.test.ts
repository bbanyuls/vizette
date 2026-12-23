import { expect, test } from 'vitest'
import { parseText, readTable, readUnit } from './data'
import { draft } from './draft'
import { runChecks } from './checks'
import { facing } from './long'
import { render, totalColumn, totalRow } from './render'
import { toPage } from './page'
import { newSpec, readSpec } from './themes'

test.each([
  ['1.2 million', '850,000', 1200000, 850000, ''],
  ['1,2 millones', '850.000', 1200000, 850000, ''],
  ['€1.2 billion', '€450 million', 1200000000, 450000000, '€'],
  ['1.2 GB', '512 MB', 1200, 512, 'MB'],
  ['12 km', '850 m', 12000, 850, 'm'],
  ['1.5 kg', '750 g', 1500, 750, 'g'],
  ['45 min', '1.5 h', 45, 90, 'min'],
] as const)('compares %s with %s in the same unit', (a, b, x, y, unit) => {
  const table = [['Place', 'Value'], ['A', a], ['B', b]]
  expect(readTable(table).series[0].values).toEqual([x, y])
  const { prefix, suffix } = readUnit(table)
  expect((prefix + suffix).trim()).toBe(unit)
})

test('incompatible currencies trigger a serious warning', () => {
  const s = draft([['Team', 'Raised'], ['A', '€12m'], ['B', '$14m']])
  expect(runChecks(s)).toContainEqual(expect.objectContaining({ id: 'mixed-unit', serious: true }))
})

test('changes in percent stay separate from counts, with units in the panel', () => {
  const s = draft([['Place', 'Before', 'After', 'Change'], ['Chile', '45', '60', '+33%'], ['Peru', '30', '42', '+40%']])
  expect(s.panels && s.free).toBe(true)
  expect(render(s)).toContain('%')
})

test('an embed keeps accessible values and omits hidden and unused fields', () => {
  const s = draft([['Place', 'Public', 'InternalOnly', 'Memo'], ['A', '20', '927461', 'private-note'], ['B', '30', '527481', 'hidden-note']], 'bar')
  s.series.InternalOnly = { hidden: true }
  const page = toPage(s, '')
  expect(page).toContain('>20</td>')
  expect(page).not.toMatch(/InternalOnly|927461|private-note/)
})

test('the public table follows row limits and keeps the selected bounds', () => {
  const s = draft([['Place', 'Value', 'Low', 'High'], ['A', '20', '18', '22'], ['B', '30', '28', '32']], 'bar')
  s.marks.limit = 1
  const html = toPage(s, '')
  expect(html).toContain('>28</td>')
  expect(html).not.toContain('>18</td>')
})

test('a different unit gets its own panel even when the measure dwarfs the others', () => {
  const s = draft([['Year', 'Visits', 'Orders', 'Growth (%)'], ['2024', '90000', '11', '10'], ['2025', '82000', '12', '9']], 'line')
  expect(s.panels).toBe(true)
  expect(s.series.Visits?.hidden).toBeFalsy()
})

test('switches and widths that share a name with a choice survive a reload', () => {
  const base = newSpec(), s = { ...base, marks: { ...base.marks, line: 6 }, labels: { ...base.labels, line: false, show: false } }
  const again = readSpec(JSON.parse(JSON.stringify(s)))!
  expect([again.marks.line, again.labels.line, again.labels.show]).toEqual([6, false, false])
  expect(readSpec({ ...s, values: { ...s.values, line: 'wavy' } })!.values.line).toBe('solid')
})

test('a total that is off by rounding is still left out of the drawing', () => {
  const rows = parseText('Sector,2023,2024\nEnergy,24,26\nFood,16,17\nTransport,9,10\nTotal,50,53'), seen = facing(rows)
  expect(seen.left).toBe('Total')
  expect(draft(seen.table).table.flat()).not.toContain('Total')
  expect(totalColumn(readTable(parseText('Age,Yes,No,Unsure,Total\n18–34,47,41,11,100\n35–54,52,36,12,100\n55+,61,28,12,100')))).toBe('Total')
  expect(totalRow(readTable(parseText('Fuel,Share\nGas,33.3\nOil,33.3\nCoal,33.3\nTotal,100')))).toBe(3)
})

test('a total that is further off than rounding explains stays', () => {
  expect(totalRow(readTable(parseText('Sector,Jobs\nEnergy,24\nFood,16\nTransport,9\nTotal,61')))).toBeNull()
  expect(totalColumn(readTable(parseText('Year,Rent,Food,Total\n2023,24.1,16.2,48.9\n2024,25.3,17.4,50.2')))).toBeNull()
})

test('a semicolon table keeps its decimal commas below a title', () => {
  const rows = parseText('Ventas por región\nRegión;T1;T2;Total;Notas\nNorte;12,5;13,4;25,9;ok\nSur;9,1;8,7;17,8;')
  expect(rows.map((r) => r.length)).toEqual([5, 5, 5, 5])
  expect(rows[2].slice(0, 4)).toEqual(['Norte', '12,5', '13,4', '25,9'])
  expect(parseText('Name,Note\nA,one; two\nB,three; four')[1]).toEqual(['A', 'one; two'])
})

test('a total is found although most of its rows have a gap', () => {
  expect(totalColumn(readTable(parseText('Region\tQ1\tQ2\tQ3\tTotal\nNorth\t100\t200\t\t300\nSouth\t50\t\t70\t120\nWest\t10\t20\t30\t60')))).toBe('Total')
  // The total of a row with one number is that number, which proves nothing.
  expect(totalColumn(readTable(parseText('Region\tQ1\tQ2\tTotal\nNorth\t100\t\t100\nSouth\t\t70\t70\nWest\t10\t20\t30')))).toBeNull()
})
