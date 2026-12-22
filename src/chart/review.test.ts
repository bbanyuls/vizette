import { describe, expect, test } from 'vitest'
import { addCalc } from './calc'
import { runChecks } from './checks'
import { parseText, readPaste, unitsOf } from './data'
import { draft } from './draft'
import { findings } from './findings'
import { facing } from './long'
import { mapReady } from './maps'
import { render } from './render'
import { newSpec } from './themes'
import type { ChartType, Spec } from './types'

const SPANISH = 'Provincia\tPoblación\tRenta media (€)\tVariación anual\nMadrid\t6.751.251\t18.142,50 €\t1,2 %\nBarcelona\t5.714.730\t16.750,10 €\t-0,4 %\nValencia\t2.589.312\t13.120,00 €\t0,8 %\nSevilla\t1.948.393\t11.870,30 €\ts/d\nAlicante\t1.881.762\t11.450,90 €\t2,1 %'
const ELECTION = 'Party\tVotes\tShare\tSeats\tChange\nPartido Popular\t8160837\t33.1%\t137\t+48\nPSOE\t7821718\t31.7%\t121\t+1\nVox\t3057000\t12.4%\t33\t-19\nSumar\t3044996\t12.3%\t31\t-7'
const CITIES = 'City\tPopulation\tChange %\nMadrid\t3300000\t1.2%\nBarcelona\t1600000\t-0.4%\nValencia\t800000\t0.8%'
const EUROSTAT = 'Unemployment by sex and age – annual data [une_rt_a]\nUnit of measure: Percentage of population in the labour force\n\nGEO (Labels)\t2015\t2019\t2023\nEuropean Union - 27 countries (from 2020)\t10.0\t6.7\t6.1\nGermany (until 1990 former territory of the FRG)\t4.6\t3.1\t3.0\nGreece\t24.9\t17.3\t11.1\nSpain\t22.1\t14.1\t12.2\n\nSource: Eurostat (une_rt_a), extracted 12/03/2024\n: = not available'

/** Where each bar goes from the line at zero, where its outline starts. */
const ways = (s: Spec, width: number) => [...render(s, { width, tips: true }).matchAll(/<path d="M([\d.-]+),[\d.-]+H[\d.-]+Q([\d.-]+)[^>]*data-tip="([^"]*)"/g)].map(([, from, to, said]) => ({ said, right: +to > +from }))

describe('bars in panels', () => {
  test.each([['Spanish', SPANISH], ['election', ELECTION], ['cities', CITIES]])('%s: positive goes right and negative goes left at every width', (_, text) => {
    const s = draft(facing(readPaste(text).full).table, 'bar')
    expect(s.panels).toBe(true)
    for (const width of [300, 360, 420, 500, 720, 1000, 1200]) {
      const bars = ways(s, width)
      expect(bars.length).toBeGreaterThan(5)
      for (const { said, right } of bars) expect(`${width} ${said} ${right ? 'right' : 'left'}`).toBe(`${width} ${said} ${/[−-]\d/.test(said.split(': ').at(-1)!) ? 'left' : 'right'}`)
    }
  })
  test('no rectangle of any chart has a negative size', () => {
    for (const text of [SPANISH, ELECTION, CITIES, EUROSTAT]) for (const type of ['bar', 'bar-stacked', 'bar-lollipop', 'dots', 'column', 'column-stacked', 'butterfly', 'line', 'area', 'slope', 'scatter', 'heatmap'] as ChartType[]) for (const width of [300, 420, 720]) for (const panels of [false, true]) {
      const svg = render({ ...draft(facing(readPaste(text).full).table, type), panels, free: panels }, { width, tips: true, edit: true })
      expect(svg, `${type} ${width}`).not.toMatch(/(width|height|r)="-|NaN/)
    }
  })
})

test('a calculated column leaves the axes of a scatter alone', () => {
  const s = { ...newSpec({ type: 'scatter', table: parseText('Shop,Sales,Costs\nA,1200,900\nB,2000,1500\nC,900,700') }) }
  const next = addCalc(s, { name: '', kind: 'growth', of: 'Sales', by: '', per: 1 }, true)
  expect(next.format).toEqual(s.format)
  expect(next.table[0]).toEqual(['Shop', 'Sales', 'Costs', 'Sales, % change'])
})
test('a calculated column that is drawn alone says what it measures', () => {
  const s = newSpec({ type: 'line', table: parseText('Year,Sales\n2020,100\n2021,150\n2022,120') })
  expect(addCalc(s, { name: '', kind: 'growth', of: 'Sales', by: '', per: 1 }, true).values.title).toBe('Sales, % change')
})

describe('one scale or several', () => {
  test('words in brackets that measure nothing are no unit', () => {
    const { table } = facing(readPaste(EUROSTAT).full)
    expect(draft(table)).toMatchObject({ type: 'line', panels: false })
    expect(unitsOf({ table: parseText('a,Pay (men),Pay (women)\nx,1,2'), mark: 'auto' }, ['Pay (men)', 'Pay (women)'])).toHaveLength(1)
    expect(unitsOf({ table: parseText('a,Rent (€/m²),Area (ha),Age (years)\nx,1,2,3'), mark: 'auto' }, ['Rent (€/m²)', 'Area (ha)', 'Age (years)'])).toHaveLength(3)
  })
  test('a price and a volume each get their own', () => {
    expect(draft(parseText('Date,Close,Volume\n2024-01-02,101,2500000\n2024-01-03,103,3100000\n2024-01-04,99,2900000'))).toMatchObject({ panels: true, free: true })
  })
})

test('an official table keeps its title, unit and source', () => {
  const read = readPaste(EUROSTAT)
  expect(read).toMatchObject({ title: 'Unemployment by sex and age – annual data', about: 'Percentage of population in the labour force', source: 'Eurostat (une_rt_a), extracted 12/03/2024' })
  expect(read.table).toHaveLength(5)
})
test('routes from one place keep where they start', () => {
  expect(facing(parseText('From,To,Passengers\nMadrid,London,10\nMadrid,Paris,8\nMadrid,Rome,7')).table[0]).toEqual(['From', 'To', 'Passengers'])
})
test('periods that may still change are periods', () => {
  expect(draft(parseText('Year,Sales\n2021/22,5\n2022/23,6\n2023/24 (est.),7')).type).toBe(draft(parseText('Year,Sales\n2021/22,5\n2022/23,6\n2023/24,7')).type)
  expect(draft(parseText('Monat,Wert\nJänner 2023,5\nFebruar 2023,6\nMärz 2023,7\nApril 2023,8')).type).toBe('line')
})
test('nothing is called close that is not', () => {
  const said = findings(newSpec({ type: 'line', free: true, panels: true, table: parseText('Year,Germany (€),Spain (%)\n2015,4.6,22.1\n2019,3.1,14.1\n2023,3.0,12.2') })).map((f) => f.text).join()
  expect(said).not.toContain('close to')
})

describe('sentences about shares', () => {
  const MONEY = 'Year,Rent,Food,Travel\n2020,600,300,100\n2021,700,250,50\n2022,900,300,300'
  test('say how large a part is, not how much money it was', () => {
    const said = findings(newSpec({ type: 'column-share', table: parseText(MONEY) })).map((f) => f.text)
    expect(said).toContain('Travel grew the most, from 10% to 20%')
    expect(said.join()).not.toMatch(/\d{3}%/)
  })
  test('leave out a year in which a part is missing', () => {
    expect(findings(newSpec({ type: 'column-share', table: parseText('Year,Rent,Food\n2020,60,40\n2021,55,45\n2022,,45\n2023,50,50') })).map((f) => f.text).join()).not.toContain('100%')
  })
})
test('sentences say on a day and in a year, and never call a coordinate the highest', () => {
  const day = 'Date,Close\n2025-04-23,10\n2025-04-24,12\n2025-04-25,40\n2025-04-26,11\n2025-04-27,12'
  expect(findings(draft(parseText(day))).map((f) => f.text).join()).toMatch(/ on [^,]*25/)
  const sites = findings(newSpec({ type: 'bar', table: parseText('Port,Latitude,Longitude,Ships\nA,41,2,10\nB,36,-5,30') })).map((f) => f.text).join()
  expect(sites).toContain('ships')
  expect(sites).not.toMatch(/itude/)
})
test('a route map keeps every route when the same places return', async () => {
  const table = parseText('From,To,Passengers\nMadrid,New York,5\nMadrid,Bogotá,4\nBarcelona,Dubai,3\nLisbon,São Paulo,2\nLondon,Madrid,1')
  expect(facing(table)).toMatchObject({ table, turned: false })
  const s = draft(table)
  await mapReady(s)
  const svg = render(s, { width: 590, height: 420 })
  for (const city of ['Madrid', 'New York', 'Bogotá', 'Barcelona', 'Dubai', 'Lisbon', 'São Paulo', 'London']) expect(svg).toContain(`>${city}</text>`)
})
test('answers to a question start as parts of a whole, and one question as bars', () => {
  expect(draft(parseText('Statement,Strongly agree,Agree,Disagree,Strongly disagree\nHousing is cheap,4,16,40,40\nTrains are good,20,30,30,20')).type).toBe('bar-share')
  expect(facing(parseText('Region,Yes,No,Other\nAll,54%,38%,8%')).table).toEqual([['', 'All'], ['Yes', '54%'], ['No', '38%'], ['Other', '8%']])
  expect(facing(parseText('City,Rent (€),Area (m²),Rooms\nMadrid,1200,60,2')).turned).toBe(false)
  expect(facing(parseText('City,Rent (€),Area (m²),Rooms\nMadrid,1200,60,2')).table[0]).toHaveLength(4)
})
test('numbers written two ways are asked about', () => {
  const s = newSpec({ type: 'bar', table: parseText('a;b\nx;1,234\ny;1.900\nz;1,500') }), ask = runChecks(s).find((c) => c.fix?.label === 'Read as thousands')
  expect(ask).toBeTruthy()
  expect(runChecks(newSpec({ type: 'bar', table: parseText('a;b\nx;1.234,5\ny;1.900\nz;500') })).some((c) => c.fix?.label === 'Read as thousands')).toBe(false)
})
test('columns in different units are shaded and written on their own', () => {
  const s = draft(parseText('Country,Income (US$),Life (years)\nNorway,87925,83.2\nIndia,2485,72.5\nChile,17000,81.1'), 'heatmap')
  expect(s.marks.each).toBe(true)
  expect(render(s)).toContain('>87,925</text>')
})
test('a column made from a stack is not drawn as a stack', () => {
  const s = newSpec({ type: 'column-stacked', table: parseText('Year,A,B\n2020,1,2\n2021,3,4\n2022,5,6') })
  expect(addCalc(s, { name: '', kind: 'growth', of: 'A', by: '', per: 1 }, true).type).toBe('column')
  expect(addCalc(s, { name: '', kind: 'growth', of: 'A', by: '', per: 1 }, false).type).toBe('column-stacked')
})
test('a bar without a value says so', () => {
  expect(render(newSpec({ type: 'bar', table: parseText('a,b\nx,5\ny,n/a\nz,0') }))).toContain('>–</text>')
})
test('one part is called the same percent in every chart of parts', () => {
  for (const type of ['donut', 'treemap', 'waffle'] as const) expect(render(newSpec({ type, table: parseText('a,b\nx,12.5\ny,37.5\nz,50') })), type).toContain('13%')
})
