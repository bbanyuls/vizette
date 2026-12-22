import { describe, expect, test } from 'vitest'
import { runChecks } from './checks'
import { bare, isTime, readPaste, readTable, suggestTypes, timesOf } from './data'
import { facing, spread } from './long'
import { draft } from './draft'
import { matchPlaces } from './places'
import { refit } from './reuse'
import { colorOf, drawn, render } from './render'
import { newSpec } from './themes'
import type { ChartType, Spec } from './types'

const chart = (type: ChartType, csv: string, marks: Partial<Spec['marks']> = {}) => { const s = newSpec({ type, table: readPaste(csv).table }); return { ...s, marks: { ...s.marks, ...marks } } }
const ids = (s: Spec) => runChecks(s).map((c) => c.id)

describe('rows with the same name', () => {
  const csv = 'City,Rent,Country\nValencia,900,Spain\nMadrid,1300,Spain\nValencia,300,Venezuela\nCaracas,250,Venezuela'
  test('keep the color of their own word', () => {
    const s = chart('bar', csv, { tint: 'Country' }), d = drawn(s), colors = d.cats.map((c) => colorOf(s, d, c))
    expect(d.cats.map(bare)).toEqual(['Valencia', 'Madrid', 'Valencia', 'Caracas'])
    expect(colors[0]).toBe(colors[1])
    expect(colors[2]).toBe(colors[3])
    expect(colors[0]).not.toBe(colors[2])
  })
  test('fall and rise on their own in a waterfall', () => {
    const s = chart('column-waterfall', 'Step,V\nSales,100\nFees,20\nFees,-25'), d = drawn(s)
    expect(colorOf(s, d, d.cats[1])).not.toBe(colorOf(s, d, d.cats[2]))
  })
  test('are written without the sign that tells them apart', () => {
    for (const type of ['bar', 'column', 'table', 'treemap', 'donut', 'scatter'] as const) expect(render(chart(type, 'a,b,c\nx y,3,4\nx y,5,1\nz,9,2'), { tips: true })).not.toContain('\u2063')
  })
})

describe('numbers as people shorten them', () => {
  test('m is a million beside other shortened numbers', () => {
    expect(readTable(readPaste('Firm,Users\nA,3.2m\nB,800k\nC,12m').table).series[0].values).toEqual([3.2e6, 8e5, 12e6])
  })
  test('and a metre on its own', () => {
    expect(readTable(readPaste('Who,Height\nA,1.8 m\nB,1.7 m').table).series[0].values).toEqual([1.8, 1.7])
  })
  test('no zero has a tail', () => {
    expect(render(chart('bar', 'a,b\nx,0\ny,0.00042'))).not.toMatch(/>0\.0+</)
  })
})

test('the key of a symbol map holds any number', () => {
  for (const top of [1.4e9, 9e11, 3.2e14]) for (const width of [720, 1600]) expect(render({ ...chart('symbol-map', `C,Debt\nChina,${top}\nIndia,${top / 2}\nUnited States,${top / 3}`), width })).not.toContain('NaN')
})
test('places keep the letters of every script', () => {
  expect(matchPlaces(['Ελλάδα', '日本'], 'world').rows.size).toBe(0)
  expect(matchPlaces(['12 Jan 2025', '18 to 24', '35-44'], 'spain').rows.size).toBe(0)
  expect(matchPlaces(['28 Madrid', '08', '15 - A Coruña'], 'spain').rows.size).toBe(3)
})

describe('periods', () => {
  test.each([
    ['weeks', ['2024-W05', '2024-W06']], ['named weeks', ['Week 5', 'Week 6', 'Week 9']], ['fiscal years', ['FY2023', 'FY2024']], ['seasons', ['2009/10', '2010/11', '2011/12']], ['halves', ['H1 2024', 'H2 2024']],
    ['French', ['janvier', 'février', 'août', 'décembre']], ['German', ['5. Januar 2024', '9. März 2024']], ['Spanish', ['5 de enero de 2024', '6 de marzo de 2024']], ['joined', ['202401', '202402']],
    ['ordinals', ['1st Jan 2024', '22nd Feb 2024']], ['clock', ['2024-01-05 9:30 AM', '2024-01-05 1:30 PM']], ['offset', ['2024-01-05T09:30:00+02:00', '2024-01-05T10:30:00+02:00']],
  ])('%s are read in order', (_, cats) => {
    const ts = timesOf(cats)!
    expect(ts).not.toBeNull()
    expect([...ts].sort((a, b) => a - b)).toEqual(ts)
    expect(suggestTypes([['x', 'v'], ...cats.map((c, i) => [c, String(i + 1)])]).includes('column')).toBe(true)
  })
  test('weeks start on their Monday, and months are still months', () => {
    expect(timesOf(['2024-W01', '2024-W05'])!.map((t) => new Date(t).toISOString().slice(0, 10))).toEqual(['2024-01-01', '2024-01-29'])
    expect(timesOf(['2023-11', '2023-12'])!.map((t) => new Date(t).getUTCMonth())).toEqual([10, 11])
  })
  test('are written the way they were typed', () => {
    const svg = render(chart('line', 'W,v\n' + Array.from({ length: 30 }, (_, i) => `2024-W${String(i + 1).padStart(2, '0')},${i}`).join('\n')))
    expect(svg).toContain('>2024-W01<')
    expect(svg).not.toContain('>Jan<')
  })
  test('an age or a code is not a date', () => { for (const cats of [['18-24', '25-34'], ['A1', 'B2'], ['HD 10', 'HD 12'], ['half 1', 'other']]) expect(isTime(cats)).toBe(false) })
  test('lines name the closing day of a month by its own month', () => {
    const ends = Array.from({ length: 24 }, (_, i) => new Date(Date.UTC(2023, i + 1, 0)).toISOString().slice(0, 10)), svg = render(chart('line', 'D,v\n' + ends.map((d, i) => `${d},${i}`).join('\n')))
    expect(svg).not.toMatch(/>2025</)
    // The first point is 31 January 2023, so its month stands at the start of the axis.
    const x = (r: RegExp) => +r.exec(svg)![1]
    expect(Math.abs(x(/<text x="([\d.]+)"[^>]*>Jan(?: 2023)?</) - x(/fill="none" stroke="#[^>]*|d="M([\d.]+)/))).toBeLessThan(40)
  })
})

describe('tables as they are published', () => {
  test('one row for each place and year becomes a column for each place', () => {
    const table = readPaste('Entity,Code,Year,GDP\nSpain,ESP,2021,4\nSpain,ESP,2020,3\nItaly,ITA,2020,5\nItaly,ITA,2021,6').table
    expect(facing(table)).toEqual({ table: [['Year', 'Spain', 'Italy'], ['2020', '3', '5'], ['2021', '4', '6']], turned: true, by: 'Entity', about: 'GDP' })
  })
  test('unless a pair comes twice, or another grouping would be lost', () => {
    expect(spread(readPaste('Year,Place,V\n2020,A,1\n2020,A,2\n2021,A,3\n2021,B,4').table)).toBeNull()
    expect(spread(readPaste('Year,Place,Sex,V\n2020,A,f,1\n2020,B,m,2\n2021,A,m,3\n2021,B,f,4').table)).toBeNull()
  })
  test('a line through repeated dates is called out, and can be split', () => {
    const s = chart('line', 'Year,Country,GDP\n2020,Spain,3\n2020,Italy,5\n2021,Spain,4\n2021,Italy,6'), check = runChecks(s).find((c) => c.id === 'twice')!
    expect(drawn(check.fix!.apply(s)).series.map((x) => x.name)).toEqual(['Spain', 'Italy'])
  })
  test('a total is not stacked on its parts', () => {
    const table = readPaste('Region,Q1,Q2,Total\nNorth,10,20,30\nSouth,5,6,11').table
    expect(drawn(draft(table, 'bar-stacked')).series.map((x) => x.name)).toEqual(['Q1', 'Q2'])
    const plain = newSpec({ type: 'bar-stacked', table }), check = runChecks(plain).find((c) => c.id === 'sums')!
    expect(ids(check.fix!.apply(plain))).not.toContain('sums')
  })
  test('nor is a last row that adds up the others', () => {
    expect(drawn(chart('donut', 'a,b\nx,3\ny,4\nTotal,7')).cats).toEqual(['x', 'y'])
    const s = chart('bar', 'a,b\nx,3\ny,4\nTotal,7')
    expect(drawn(runChecks(s).find((c) => c.id === 'last')!.fix!.apply(s)).cats).toEqual(['x', 'y'])
  })
  test('the source under a table is not a row', () => {
    expect(readPaste('a,b\nx,3\ny,4\nSource: Eurostat,')).toMatchObject({ source: 'Eurostat', total: 2 })
  })
  test('metres and kilos do not share an axis without a word', () => {
    expect(ids(chart('column', 'Who,Height,Weight\nA,1.8 m,72 kg\nB,1.7 m,65 kg'))).toContain('units')
    expect(ids(chart('column', 'Who,A,B\nA,72 kg,72 kg\nB,65 kg,3 kg'))).not.toContain('units')
  })
  test('new data with only two dates across the top is turned like the old', () => {
    const s = newSpec({ type: 'line', table: [['Year', 'Spain', 'Italy'], ['2020', '1', '2'], ['2021', '3', '4'], ['2022', '5', '6']] })
    expect(refit(s, readPaste('Place,2023,2024\nSpain,7,8\nItaly,9,1').table).spec.table[0].slice(1)).toEqual(['Spain', 'Italy'])
  })
})
test('a name written from right to left keeps apart from its number', () => {
  expect(render(chart('donut', 'a,b\nدبي,3\nالقاهرة,4'))).toContain('\u2068دبي\u2069')
})
