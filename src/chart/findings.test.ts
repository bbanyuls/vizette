import { expect, test } from 'vitest'
import { samples } from '../samples'
import { addCalc, calculated } from './calc'
import { dataOf, parseText } from './data'
import { draft } from './draft'
import { findings } from './findings'
import { render, spotOf, spotsOf } from './render'
import { refit, renamed } from './reuse'
import { readSpec } from './themes'
import type { Calc } from './types'

const said = (csv: string, type?: Parameters<typeof draft>[1]) => findings(draft(parseText(csv), type)).map((f) => f.text)
const calc = (kind: Calc['kind'], of: string, by = '', per = 1): Calc => ({ name: '', kind, of, by, per })
const column = (s: ReturnType<typeof draft>, name: string) => dataOf(s).series.find((x) => x.name === name)?.values

test('lines say what grew, what fell and who overtook whom', () => {
  const all = said('Year,Harbour,Centre,West\n2021,5%,9%,8%\n2022,8%,10%,7%\n2023,14%,11%,5%\n2024,20%,12%,4%', 'line')
  expect(all).toContain('Harbour grew the most, from 5% to 20%')
  expect(all).toContain('West fell the most, from 8% to 4%')
  expect(all).toContain('Harbour overtook Centre in 2023')
})
test('nothing is said about lines that hardly move or passed only for a while', () => {
  expect(said('Year,A,B\n2021,10,12\n2022,13,12\n2023,10,12\n2024,10,12', 'line').filter((t) => /grew|fell|overtook/.test(t))).toEqual([])
  expect(said('Year,Visits\n2021,100\n2022,150\n2023,101', 'line')).toContain('Visits peaked at 150 in 2022')
})
test('one column of things: the highest, the lowest and the share of the top three', () => {
  const table = 'City,Visits\nRome,60\nOslo,20\nBern,15\nRiga,5\nBonn,4\nGraz,3', all = said(table, 'bar')
  expect(all).toContain('The most visits: Rome, 60')
  // Bars do not say that they are parts of one whole.
  expect(all.join()).not.toContain('top three')
  expect(said(table, 'treemap')).toContain('The top three make up 89% of the total')
  expect(said('City,Rent (€/m²)\nRome,16\nOslo,20\nBern,15\nRiga,5\nBonn,9\nGraz,8', 'bar').join()).not.toContain('top three')
})
test('columns in different units are never measured against each other', () => {
  expect(said('Year,Exports (€bn),Growth (%)\n2021,300,2\n2022,320,6\n2023,350,9', 'line').join()).not.toMatch(/the most|overtook/)
})
test('a scatter says how two columns go together, and stays silent when they do not', () => {
  expect(said('D,Density,Cars\na,10,90\nb,20,80\nc,30,75\nd,40,60\ne,50,52\nf,60,40', 'scatter')[0]).toBe('Higher density goes with lower cars')
  expect(said('D,X,Y\na,1,5\nb,2,1\nc,3,5\nd,4,1\ne,5,5\nf,6,1', 'scatter').join()).not.toContain('goes with')
})
test('every sample has something to say, without gaps in the sentence', () => {
  for (const s of samples()) for (const f of findings(s)) expect(f.text).not.toMatch(/undefined|null|NaN|\s{2}|, $/)
})

test('growth follows the dates, whatever the order of the rows', () => {
  const s = addCalc(draft(parseText('Year,Sales\n2024,150\n2023,100\n2022,80')), calc('growth', 'Sales'), true)
  expect(column(s, 'Sales, % change')).toEqual([50, 25, null])
  expect(s.format.suffix).toBe('%')
  expect(s.series.Sales.hidden).toBe(true)
})
test('each calculation, and none where it means nothing', () => {
  const s = draft(parseText('Place,Cases,People\nA,50,1000\nB,30,0\nC,20,4000'))
  const got = (c: Calc) => dataOf(addCalc(s, c, false)).series.at(-1)!.values
  expect(got(calc('per', 'Cases', 'People', 1000))).toEqual([50, null, 5])
  expect(got(calc('share', 'Cases'))).toEqual([50, 30, 20])
  expect(got(calc('rank', 'Cases'))).toEqual([1, 2, 3])
  expect(got(calc('running', 'Cases'))).toEqual([50, 80, 100])
  expect(got(calc('minus', 'Cases', 'People'))).toEqual([-950, 30, -3980])
  expect(got(calc('versus', 'People', 'Cases'))).toEqual([1900, -100, 19900])
  expect(got(calc('index', 'Cases'))).toEqual([100, 60, 40])
})
test('a calculated column follows edits, new data and new names, and survives saving', () => {
  const s = addCalc(draft(parseText('Year,Sales\n2022,€80\n2023,€100')), calc('change', 'Sales'), false)
  expect(s.table[2][2]).toBe('€20')
  const typed = calculated({ ...s, table: s.table.map((r, i) => (i === 2 ? [r[0], '€130', r[2]] : r)) })
  expect(typed.table[2][2]).toBe('€50')
  const { spec, lost } = refit(s, parseText('Year,Sales\n2022,€80\n2023,€100\n2024,€190'))
  expect(lost).toEqual([])
  expect(spec.table.map((r) => r[2])).toEqual(['Sales, change', '', '€20', '€90'])
  expect(renamed(s, 'Sales', 'Income').calcs[0].of).toBe('Income')
  expect(readSpec(JSON.parse(JSON.stringify(s)))!.calcs).toEqual(s.calcs)
})
test('decimal commas and minus signs come out as they went in', () => {
  const s = addCalc(draft(parseText('Año\tVentas\n2022\t1.234,5\n2023\t1.200,1')), calc('change', 'Ventas'), false)
  expect(s.table[2][2]).toBe('-34,4')
  expect(column(s, 'Ventas, change')).toEqual([null, -34.4])
})

test('lines are dashed from the first forecast on, and its values say so', () => {
  const s = draft(parseText('Year,Sales\n2022,80\n2023,100\n2024,120\n2025,150'), 'line')
  const paths = (x: typeof s) => (render(x, { tips: true }).match(/stroke-dasharray/g) ?? []).length
  const later = { ...s, marks: { ...s.marks, forecast: '2024' } }
  expect(paths(later)).toBe(paths(s) + 1)
  expect(render(later, { tips: true })).toContain('2024, forecast')
  expect(render(later, { tips: true })).not.toContain('2023, forecast')
})
test('a note never moves to another column when its own is hidden', () => {
  const s = draft(parseText('Year,A,B\n2022,1,5\n2023,2,6\n2024,3,7'), 'line')
  const on = { row: '2023', col: 'A' }
  expect(spotOf(spotsOf(s), on)).toBeDefined()
  expect(spotOf(spotsOf({ ...s, series: { A: { hidden: true } } }), on)).toBeUndefined()
})
