import { describe, expect, test } from 'vitest'
import { addCalc, calculated } from './calc'
import { runChecks } from './checks'
import { dataOf, headingUnit, mixedUnit, parseText, readPaste, readTable, readUnit, skipped, toNumber, transpose, unitsOf } from './data'
import { draft } from './draft'
import { findings } from './findings'
import { aboutOf, facing } from './long'
import { mapReady, siteOf } from './maps'
import { loadCities } from './places'
import { drawn, holder, render } from './render'
import { makeSet, refit } from './reuse'
import { newNote, newSpec } from './themes'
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
  expect(addCalc(s, { name: '', kind: 'growth', of: 'Sales', by: '', per: 1 }, true)).toMatchObject({ description: 'Sales, % change', values: { title: '' } })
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

const told = (type: ChartType, csv: string, more: Partial<Spec> = {}) => findings({ ...newSpec({ type, table: parseText(csv) }), ...more }).map((f) => f.text).join('\n')
const warned = (type: ChartType, csv: string) => runChecks(newSpec({ type, table: parseText(csv) }))
describe('sentences about time', () => {
  test('follow the dates, not the order of the bars', () => {
    const s = newSpec({ type: 'column', table: parseText('Year,Sales\n2020,10\n2021,50\n2022,30\n2023,35') })
    s.marks.sort = 'desc'
    expect(findings(s).map((f) => f.text).join()).toContain('Sales rose from 10 to 35 between 2020 and 2023')
    expect(told('column', 'Year,Sales\n2022,30\n2020,10\n2021,50')).toContain('Sales rose from 10 to 30 between 2020 and 2022')
  })
  test('call nothing the most while a line has no first or last value', () => {
    expect(told('line', 'Year,Alpha,Beta,Gamma\n2019,100,50,\n2020,110,52,50\n2021,130,54,180\n2022,150,55,300')).not.toContain('the most')
    expect(told('line', 'Year,North,South,Islands\n2020,100,90,400\n2021,95,60,200\n2022,90,50,')).not.toContain('the most')
    expect(told('line', 'Year,North,South\n2020,100,90\n2021,95,60\n2022,120,50')).toContain('the most')
  })
})
test('percentages that are no parts of a hundred are not stacked in silence', () => {
  const many = 'Group,Price,Taste,Health\nMen,62%,54%,41%\nWomen,58%,61%,44%'
  for (const type of ['bar-share', 'column-stacked'] as const) {
    const s = newSpec({ type, table: parseText(many) }), ask = runChecks(s).find((c) => c.id === 'hundred')
    expect(ask).toMatchObject({ serious: true })
    expect(ask!.fix!.apply(s).type).toBe(type === 'bar-share' ? 'bar' : 'column')
  }
  expect(warned('bar-share', 'Group,Yes,No\nMen,62%,38%\nWomen,58%,42%').some((c) => c.id === 'hundred')).toBe(false)
  expect(warned('bar-share', 'Group,Rent,Food\nMen,620,380\nWomen,58,42').some((c) => c.id === 'hundred')).toBe(false)
})
describe('units', () => {
  const values = (csv: string) => readTable(parseText(csv)).series[0]?.values
  test('kelvin is a temperature and k is a thousand', () => {
    expect(values('Star,Temperature\nSun,5772 K\nSirius,9940 K')).toEqual([5772, 9940])
    expect(readUnit(parseText('Star,Temperature\nSun,5772 K\nSirius,9940 K')).suffix.trim()).toBe('K')
    expect(values('City,People\nA,800K\nB,120K')).toEqual([800000, 120000])
  })
  test('feet and inches are not one number', () => {
    expect(values("Name,Height\nAna,5'11\nBen,6'2")).toBeUndefined()
    expect(values("Ort,Leute\nBern,134'500\nZug,30'900")).toEqual([134500, 30900])
  })
  test('numbers with something said beside them are read', () => {
    expect(values('a,b\nA,–5.2\nB,3.1\nC,–1.0')).toEqual([-5.2, 3.1, -1])
    expect(values('a,b\nA,45 (12%)\nB,30 (8%)')).toEqual([45, 30])
    expect(values('a,b\nA,34 ± 2\nB,30 ± 1')).toEqual([34, 30])
    const dollars = parseText('a,b\nA,US$5.50\nB,US$7.25')
    expect(readTable(dollars).series[0].values).toEqual([5.5, 7.25])
    expect(readUnit(dollars).prefix).toBe('US$')
  })
  test('a bare zero has the unit of its column', () => {
    const t = parseText('a,b\nA,0\nB,1.5 kg\nC,2 kg')
    expect(mixedUnit(t, 1)).toBeNull()
    expect(readUnit(t).suffix.trim()).toBe('kg')
  })
})
describe('a row that holds others', () => {
  const UK = 'Area,Residents\nUnited Kingdom,67000\nEngland,56500\nNorth East,2650\nNorth West,7420\nLondon,8800\nScotland,5480\nWales,3110\nNorthern Ireland,1910'
  test('is pointed out where parts are added up, and the parts can be kept', () => {
    const s = newSpec({ type: 'treemap', table: parseText(UK) }), ask = runChecks(s).find((c) => c.id === 'parent')!
    expect(ask.text).toContain('United Kingdom is as large as England, Scotland, Wales and 1 more together')
    expect(ask.fix!.apply(s).table.map((r) => r[0])).toEqual(['Area', 'England', 'Scotland', 'Wales', 'Northern Ireland'])
  })
  test('is no part of a top three', () => expect(told('bar', UK)).not.toContain('top three'))
  test('is not seen in numbers that only happen to add up', () => {
    expect(warned('treemap', 'a,b\nA,5\nB,3\nC,2\nD,1\nE,4').some((c) => c.id === 'parent')).toBe(false)
    expect(told('treemap', 'City,People\nA,5210344\nB,1210331\nC,910223\nD,310110\nE,90034\nF,8011')).toContain('top three')
  })
})
test('footnotes under a table are no rows and make no columns', () => {
  const { table } = readPaste('Country\t2021\t2022\t2023\nSpain\t1\t2\t3\nFrance\t2\t3\t4\n(p) provisional\t\t\t\t.. not available\n[note 2] Definition changed in 2024')
  expect(table).toHaveLength(3)
  expect(table[0]).toHaveLength(4)
})
test('numbered footnotes are left out one by one, and rows that begin with a number stay', () => {
  const p = readPaste('Region\t2023\t2024\nNorth\t120\t130\nSouth\t80\t85\n¹ Includes evening visits\n2 Counted by hand\n** Not final\nNotes: rounded')
  expect(p.table).toHaveLength(3)
  expect(p.left).toEqual(['¹ Includes evening visits', '2 Counted by hand', '** Not final', 'Notes: rounded'])
  expect(readPaste('Film\tSeen\n12 Angry Men\t40\n10 Things I Hate\t30').table).toHaveLength(3)
})
test('a line for all regions is left out when it is their sum', () => {
  expect(facing(parseText('Region,Visits\nNorth,120\nSouth,80\nAll regions,200'))).toMatchObject({ left: 'All regions' })
  expect(facing(parseText('Region,Visits\nNorth,120\nSouth,80\nAll regions,90')).left).toBeUndefined()
})
test('answers of single people are counted', () => {
  const rows = ['Bus', 'Car', 'Bus', 'Bike', 'Bus', 'Car'].map((a, i) => `2024-05-0${i + 1} 10:00,${a},${20 + i}`).join('\n'), table = parseText('Timestamp,Which transport do you use most?,Age\n' + rows)
  expect(facing(table)).toMatchObject({ table: [['Which transport do you use most?', 'Answers'], ['Bus', '3'], ['Car', '2'], ['Bike', '1']], choice: { options: ['Which transport do you use most?', 'Age'] } })
  expect(facing(table, 'Age').table[1]).toEqual(['2024-05-01 10:00', '20'])
  expect(facing(parseText('Date,Close,Trend\n' + ['up', 'down', 'up', 'up', 'down', 'up'].map((t, i) => `2024-05-0${i + 1},${i + 5},${t}`).join('\n'))).choice).toBeUndefined()
})
test('an average can be about one column', () => {
  const s = newSpec({ type: 'line', table: parseText('Year,Waiting,Admitted\n2020,14000,3000\n2021,15000,3600\n2022,16000,3300') })
  s.lines = [{ id: 'a', value: 'average', label: '', of: 'Waiting' }]
  expect(render(s)).toContain('Waiting average')
  expect(render(s)).toContain('15,000')
})

describe('one cell written in another way', () => {
  const read = (csv: string, mark: 'auto' | '.' | ',' = 'auto') => readTable(parseText(csv), mark).series[0].values
  test('keeps its size', () => {
    expect(read('Party\tShare\nGreens\t18,4%\nLiberals\t22.1%\nLabour\t31.5%\nTories\t28.0%')).toEqual([18.4, 22.1, 31.5, 28])
    expect(read('a\tb\nx\t11.4\ny\t9.8\nz\t10,5')).toEqual([11.4, 9.8, 10.5])
    expect(read('a\tb\nx\t11,4\ny\t9,8\nz\t1.234,5\nw\t10.5')).toEqual([11.4, 9.8, 1234.5, 10.5])
  })
  test('does not touch thousands, in lakhs either', () => {
    expect(read('a\tb\nx\t1,234\ny\t12,34,567\nz\t1,234,567.5')).toEqual([1234, 1234567, 1234567.5])
    expect(read('a\tb\nx\t1.234\ny\t950')).toEqual([1234, 950])
    expect(read('a\tb\nx\t1,23,45\ny\t950\nz\t3')).toEqual([null, 950, 3])
  })
  test('trillions are written with a T after money only', () => {
    expect(read('a\tb\nx\t$3.21T\ny\t$1.1T')).toEqual([3.21e12, 1.1e12])
    expect(read('a\tb\nx\t3.2 T\ny\t1.1 T')).toEqual([3.2, 1.1])
  })
})
test('a calculation leaves the question about thousands open, and follows the answer', () => {
  const s = newSpec({ type: 'bar', table: parseText('Provincia;2023;2024\nSoria;12.450;13.120\nÁvila;18.305;18.990\nTeruel;15.210;15.044') })
  for (const kind of ['minus', 'rank'] as const) {
    const next = addCalc(s, { name: 'New', kind, of: '2024', by: '2023', per: 1 }, false), ask = runChecks(next).find((c) => c.id === 'mark')!
    expect(ask.text).toContain('12.450')
    expect(dataOf(next).series[0].values[0]).toBe(12.45)
    const told = calculated(ask.fix!.apply(next))
    expect(dataOf(told).series.map((x) => x.values[0])).toEqual([12450, 13120, kind === 'minus' ? 670 : 3])
    expect(runChecks(told).some((c) => c.id === 'mark')).toBe(false)
  }
})
describe('a title taken from the data', () => {
  const table = parseText('Year,Leeds,York,Hull\n2020,10,12,18\n2021,12,15,17\n2022,18,14,15\n2023,29,14,11'), s = newSpec({ type: 'line', table }), text = 'Leeds grew the most, from 10 to 29'
  const own = { ...s, title: text, claim: { text, type: 'line' as const } }
  test('is taken again for each chart of a set', () => {
    const made = makeSet(own, 'column', '{headline}', true)
    expect(made.map((c) => c.title)).toEqual(['Leeds rose from 10 to 29 between 2020 and 2023', 'York rose from 12 to 14 between 2020 and 2023', 'Hull fell from 18 to 11 between 2020 and 2023'])
  })
  test('is questioned when the data no longer says so', () => {
    expect(runChecks(own).some((c) => c.id === 'claim')).toBe(false)
    const now = { ...own, table: table.map((r) => r.map((c) => (c === '29' ? '9' : c))) }, ask = runChecks(now).find((c) => c.id === 'claim')!
    expect(ask.serious).toBe(true)
    expect(runChecks(ask.fix!.apply(now)).some((c) => c.id === 'claim')).toBe(false)
    expect(runChecks({ ...now, title: 'My own words' }).some((c) => c.id === 'claim')).toBe(false)
  })
})
test('a set shows every column with its own numbers and unit', () => {
  const s = addCalc(newSpec({ type: 'line', table: parseText('Year,Leeds,York\n2020,10,12\n2021,12,15\n2022,18,14') }), { name: '', kind: 'growth', of: 'Leeds', by: '', per: 1 }, true)
  const made = makeSet(s, 'column', '{name}', true)
  expect(made.map((c) => drawn(c).series.map((x) => [x.name, x.values.at(-1)]))).toEqual([[['Leeds', 18]], [['York', 14]], [['Leeds, % change', 50]]])
  expect(made.map((c) => c.format.suffix)).toEqual(['', '', '%'])
})
test('a tie has no single winner', () => {
  const all = told('bar', 'District,Answers\nCentro,3\nUsera,3\nChamberí,2\nRetiro,1')
  expect(all).toContain('The most answers: Centro and Usera, each 3')
  expect(all).not.toContain('times')
})
test('titles, sources and notes of official tables come in any order', () => {
  const p = readPaste('Table 4: Unemployment rate by region\n\nRegion\t2023\t2024\nNorth\t4.1\t4.4\nSouth\t5.0\t5.2\nSource: Invented Office\n[p] Provisional')
  expect(p).toMatchObject({ title: 'Unemployment rate by region', source: 'Invented Office' })
  expect(p.table).toHaveLength(3)
  expect(readPaste('Country Name\tSeries Name\t2020\t2021\nSpain\tGDP growth\t1\t2\nFrance\tGDP growth\t2\t3\n\nData from database: World Development Indicators\nLast Updated: 12/16/2025').table).toHaveLength(3)
})
test('two moments of one thing stand on one line, without the change between them', () => {
  const s = draft(parseText('Region,Oct-Dec 2023,Oct-Dec 2024,Change\n' + 'North,4.1,4.4,0.3\nSouth,5.0,5.2,0.2\nEast,4.4,4.0,-0.4\nWest,3.9,4.2,0.3'))
  expect(s.type).toBe('dots')
  expect(drawn(s).series).toHaveLength(2)
})
test('a city that may be another one is asked about', async () => {
  const uk = newSpec({ type: 'symbol-map', table: parseText('City,Shops\nManchester,12\nBirmingham,18\nLeeds,9\nDurham,2\nNewcastle,7') })
  render(uk); await loadCities(); await mapReady(uk)
  const ask = runChecks(uk).find((c) => c.id === 'which')!
  expect(ask.text).toContain('Durham is placed in United States')
  expect(ask.text).toContain('add columns named Latitude and Longitude')
  expect(runChecks(ask.dismiss!.apply(uk)).some((c) => c.id === 'which')).toBe(false)
  const spain = newSpec({ type: 'symbol-map', table: parseText('City,Shops\nMadrid,12\nBarcelona,18\nValencia,9\nSevilla,2\nParis,7') })
  await mapReady(spain)
  expect(runChecks(spain).some((c) => c.id === 'which')).toBe(false)
})

describe('a poll', () => {
  const POLL = "\tVery satisfied\tFairly satisfied\tNeither\tFairly dissatisfied\tVery dissatisfied\tDon't know\tBase (n)\nAll adults\t12%\t34%\t18%\t21%\t13%\t2%\t2,014\n18–34\t9%\t31%\t22%\t23%\t14%\t1%\t512\n55+\t17%\t38%\t13%\t18%\t11%\t3%\t801"
  test('opens as parts of a hundred, without the number of people asked', () => {
    const s = draft(parseText(POLL))
    expect(s.type).toBe('bar-share')
    expect(drawn(s).series.map((x) => x.name)).not.toContain('Base (n)')
    expect(s.table[0]).toContain('Base (n)')
    expect(s.format.suffix).toBe('%')
  })
})
test('an axis names the low end it has, and nothing is minus zero', () => {
  const s = draft(parseText('Month\tRent (€)\tInflation (%)\nJan 2024\t1,120\t3.4\nFeb 2024\t1,135\t2.8\nMar 2024\t1,150\t3.2\nApr 2024\t1,149\t-0.3\nMay 2024\t1,190\t3.6\nJun 2024\t1,210\t3.4')), svg = render(s)
  expect(svg).not.toContain('−0%')
  expect(svg).toContain('−0.3%')
})
test('the country beside a city says which one it is', async () => {
  const s = newSpec({ type: 'symbol-map', table: parseText('City,Country,Visitors\nMadrid,Spain,5\nValencia,Venezuela,2\nSevilla,Spain,1') })
  await loadCities(); await mapReady(s)
  expect(siteOf(s, dataOf(s)).spots!.find((q) => q.name === 'Valencia')!.lon).toBeLessThan(-60)
  expect(runChecks(s).some((c) => c.id === 'which')).toBe(false)
})
test('footnotes that are left out are told', () => {
  expect(readPaste('Type\t2023\t2024\nCulture*\t1\t2\nSport\t2\t3\n* Includes museums\nNote: Rounded').left).toEqual(['* Includes museums', 'Note: Rounded'])
})
test('a table draws a trend only through moments of one thing', () => {
  expect(render(newSpec({ type: 'table', table: parseText('Dept,Budget 2024,Actual 2024,Variance\nA,5,6,1\nB,7,6,-1') }))).not.toContain('Budget 2024 to')
  expect(render(newSpec({ type: 'table', table: parseText('Dept,2022,2023,2024\nA,5,6,1\nB,7,6,1') }))).toContain('2022 to 2024')
})

test('published shares are said as they were published', () => {
  const POLL = 'Age,Support,Oppose,Unsure\n18-29,61%,29%,9%\n30-49,54%,33%,12%\n65+,38%,51%,10%', s = newSpec({ type: 'bar-share', table: parseText(POLL) })
  s.marks.numbers = 'on'; s.format.suffix = '%'
  const svg = render(s, { tips: true })
  for (const n of ['61%', '29%', '9%', '54%', '51%']) expect(svg).toContain(`: ${n}"`)
  expect(svg).not.toContain('62%')
  expect(svg).toContain('>61%</text>')
  const parts = newSpec({ type: 'donut', table: parseText('Answer,Share\nYes,61%\nNo,29%\nUnsure,9%') })
  parts.format.suffix = '%'
  for (const type of ['donut', 'treemap', 'waffle'] as const) { const shown = render({ ...parts, type }, { tips: true }); expect(shown, type).toContain('61%'); expect(shown, type).not.toContain('62%') }
})
test('rows that hold others are known by their names too', () => {
  const of = (csv: string) => holder(newSpec({ table: csv.split('\n').map((r) => r.split(',')) }))
  expect(of('a,b\nUnited Kingdom,28000\nEngland,23000\nScotland,3000\nWales,2000')).toBe('United Kingdom')
  expect(of('a,b\nUnited Kingdom,28\nFrance,23\nItaly,30')).toBeNull()
  expect(of('a,b\nHousehold waste,600\nof which recycled,240\nCommercial,220')).toBe('Household waste')
  expect(of('a,b\nEngland,56\n  London,9\n  North,15\nWales,3')).toBe('England')
  expect(warned('donut', 'a,b\nUK,28\nEngland,23\nWales,5').some((c) => c.id === 'parent')).toBe(true)
})
test('years with a sign after them are years across the top', () => {
  for (const mark of ['*', 'p', '[p]', 'e', ' (p)']) {
    const { full, named } = readPaste(`Airline\t2021\t2022\t2023${mark}\nIberia\t5\t6\t7\nVueling\t4\t5\t9\nRyanair\t8\t9\t10`)
    expect(named, mark).toBe(false)
    expect(draft(facing(full).table).type, mark).toBe('line')
  }
})
test('the number of a table is no part of its title', () => {
  expect(readPaste('Table 3.1 Unemployment rate by region\n\nRegion\t2023\t2024\nNorth\t4\t5\nSouth\t5\t6').title).toBe('Unemployment rate by region')
  expect(readPaste('Tables and chairs sold\n\nRegion\t2023\t2024\nNorth\t4\t5\nSouth\t5\t6').title).toBe('Tables and chairs sold')
})
test('the row with the number of people asked is left out and told', () => {
  const p = readPaste('\tYes\tNo\nMen\t60%\t40%\nWomen\t55%\t45%\nUnweighted base\t1,002\t998')
  expect(p.table).toHaveLength(3)
  expect(p.left[0]).toContain('Unweighted base')
})
test('Arabic digits are digits', () => {
  expect(readTable(parseText('a\tb\nx\t١٢٫٥\ny\t٣')).series[0].values).toEqual([12.5, 3])
})

test('a word after a comma is no unit', () => {
  for (const [a, b] of [['Unemployment, men', 'Unemployment, women'], ['Trust, UK', 'Trust, France'], ['Exports, EU', 'Exports, rest of world']]) {
    const s = draft(parseText(`Country\t${a}\t${b}\nSpain\t9.8\t13.1\nItaly\t6.2\t8.1\nGreece\t7.4\t13.9`))
    expect(s.panels, a).toBe(false)
  }
  expect(['Rent, €/m²', 'Share of GDP, %', 'Weight, kg', 'Smokers, men', 'Aid, US'].map(headingUnit)).toEqual(['€/m²', '%', 'kg', '', ''])
})
test('sizes after money are read in every spacing and case', () => {
  const size: Record<string, number> = { k: 1e3, K: 1e3, M: 1e6, m: 1e6, mn: 1e6, B: 1e9, b: 1e9, bn: 1e9, T: 1e12, tn: 1e12, ' million': 1e6, ' billion': 1e9 }
  for (const sign of ['$', '€', '£', 'US$']) for (const gap of ['', ' ', '\u00a0']) for (const [word, by] of Object.entries(size)) {
    const got = readTable([['a', 'b'], ['x', `${sign}1.2${gap}${word}`], ['y', `${sign}3${gap}${word}`]]).series[0]?.values
    expect(got?.[1], `${sign}3${gap}${word}`).toBeCloseTo(3 * by, 0)
  }
  expect(readTable(parseText('a\tb\nx\t1.2 B\ny\t2.4 B')).series[0].values).toEqual([1.2e9, 2.4e9])
  expect(readTable(parseText('a\tb\nx\t0.4 b\ny\t2.4 p')).series[0].values).toEqual([0.4, 2.4])
})
test('a share of the total knows which row is the total', () => {
  const s = newSpec({ type: 'bar', description: 'Population (m)', table: parseText('Region,Population (m)\nAfrica,1400\nAsia,4700\nEurope,740\nAmericas,1030\nOceania,45\nWorld,7915') }), next = addCalc(s, { name: '', kind: 'share', of: 'Population (m)', by: '', per: 1 }, true)
  const got = dataOf(next).series[1].values
  expect(got[1]).toBeCloseTo(59.38, 1)
  expect(got[5]).toBe(100)
  expect(next.description).toBe('Population (m), % of its total')
})
test('a rank says that it is one, and is no highest value', () => {
  const s = newSpec({ type: 'bar', description: 'Average rent (€)', table: parseText('City,Average rent (€)\nMadrid,1540\nBarcelona,1610\nSevilla,830') }), next = addCalc(s, { name: '', kind: 'rank', of: 'Average rent (€)', by: '', per: 1 }, true)
  expect(next.description).toBe('Average rent (€), rank')
  expect(findings(next)).toEqual([])
  expect(addCalc({ ...s, description: 'My own words' }, { name: '', kind: 'rank', of: 'Average rent (€)', by: '', per: 1 }, true).description).toBe('My own words')
})
test('nothing is the lowest while a cell cannot be read', () => {
  expect(told('bar', 'Metal,Level\nLead,<5\nZinc,120\nIron,300\nCopper,45')).toBe('')
  expect(told('bar', 'Metal,Level\nLead,n/a\nZinc,120\nIron,300\nCopper,45')).toContain('Copper')
})
test('a unit in the heading is said in sentences', () => {
  expect(told('dots', 'City,Rent 2020 (€),Rent 2024 (€)\nMadrid,1080,1610\nSoria,400,450')).toContain('€1,080 against €1,610')
})
test('one column of numbers is enough', () => {
  const p = readPaste('Score\n12\n15\n9\n22\n17\n14')
  expect(p.table.slice(0, 2)).toEqual([['', 'Score'], ['Row 1', '12']])
  expect(draft(p.table).type).toBe('histogram')
})
test('new data takes its own heading along', () => {
  const s = newSpec({ type: 'bar', description: 'Average pay (€)', table: parseText('City,Average pay (€)\nMadrid,1540\nSevilla,830') })
  expect(refit(s, parseText('City,Average pay ($)\nMadrid,2900\nSevilla,1900')).spec.description).toBe('Average pay ($)')
})
test('on a phone a note under the chart says what it is about', () => {
  const s = newSpec({ type: 'bar', table: parseText('City,Rent\nMadrid,1540\nValencia,830') })
  s.notes = [newNote({ id: 'n', text: 'Fastest rise', on: { row: 'Valencia', col: 'Rent' } })]
  expect(render(s, { listed: true, width: 360 })).toContain('Valencia: Fastest rise')
})

describe('totals, units and years as people write them', () => {
  const make = (text: string, type?: ChartType) => { const p = readPaste(text), f = facing(p.full); return draft(f.table, type) }
  const said = (s: Spec) => [...render(s, { tips: true }).matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]*>/g, ''))
  test('a row that sums the ones above it closes a waterfall, whatever it is called', () => {
    for (const [text, last] of [['Item\t2024\nRevenue\t820\nStaff\t-410\nRent\t-95\nOther costs\t-140\nProfit\t175', '175'], ['Step\tStaff\nJanuary 2024\t340\nHired\t62\nRetired\t-18\nLeft\t-29\nJanuary 2025\t355', '355']]) {
      const s = make(text, 'column-waterfall'), words = said(s)
      expect(words).toContain(last)
      expect(words).not.toContain('Total')
      expect(words).not.toContain('+' + last)
      const note = runChecks(s).find((c) => c.id === 'closing')!
      expect(said(note.fix!.apply(s))).toContain('Total')
    }
  })
  test('a subtotal in the middle is not added again', () => {
    const words = said(make('Item\t2024\nRevenue\t820\nMaterials\t-410\nGross profit\t410\nStaff\t-100\nRent\t-60', 'column-waterfall'))
    expect(words).toContain('410'); expect(words).toContain('Total'); expect(words).toContain('250')
  })
  test('a count with its share in brackets stays a count', () => {
    const p = readPaste('Symptom\tDrug, n (%)\tPlacebo, n (%)\nHeadache\t45 (12.3%)\t30 (8.1%)\nNausea\t28 (7.7%)\t26 (7.0%)\nFatigue\t61 (16.7%)\t33 (8.9%)'), s = draft(p.table)
    expect(findings(s).length).toBeGreaterThan(0)
    for (const f of findings(s)) expect(f.text).not.toMatch(/%/)
    expect(readTable(readPaste('Sex\tPatients, n (%)\nMen\t120 (48.0)\nWomen\t130 (52.0)').table).series[0].values).toEqual([120, 130])
  })
  test('the line that says what the numbers are is kept', () => {
    for (const unit of ['Thousands of households', '£ million', 'Thousands', '(in millions of euros)', 'Per cent']) {
      const p = readPaste(`Table 4.2: Homes by who owns them\n${unit}\nTenure\t2022\t2023\nOwned\t2,611\t2,640\nRented\t1,204\t1,260`)
      expect(p.title).toBe('Homes by who owns them')
      expect(p.about.toLowerCase()).toBe(unit.replace(/[()]/g, '').toLowerCase())
    }
    expect(readPaste('Thousands march in Madrid\nDay\tPeople\nMon\t20\nTue\t30').title).toBe('Thousands march in Madrid')
  })
  test('the unit stands beside what the numbers are', () => {
    const p = readPaste('Spending in 2024\n€ million\nItem\t2024\nStaff\t290\nRent\t95')
    expect(aboutOf({ about: '2024' }, p)).toBe('€ million')
    expect(aboutOf({ about: 'Budget' }, p)).toBe('Budget, € million')
    expect(aboutOf({ about: 'Budget' }, { title: 'Budget', about: '' })).toBe('Budget')
  })
  test('a slope of years runs from year to year', () => {
    const s = make('Party\t2019\t2023\nReds\t34\t29\nBlues\t28\t33\nGreens\t12\t18\nPinks\t9\t5', 'slope')
    expect(readTable(s.table)).toMatchObject({ cats: ['2019', '2023'], series: [{ name: 'Reds', values: [34, 29] }, { name: 'Blues' }, { name: 'Greens' }, { name: 'Pinks' }] })
    const old = { ...s, table: transpose(s.table) }, turn = runChecks(old).find((c) => c.id === 'ends')!
    expect(turn.fix!.apply(old).table).toEqual(s.table)
  })
  test('a share of all columns is worked out row by row', () => {
    const s = make('Year\tHarbour\tCentre\tNorth\n2022\t25\t50\t25\n2023\t43\t40\t17'), next = addCalc(s, { name: '', kind: 'part', of: 'Harbour', by: '', per: 1 }, true)
    expect(readTable(next.table).series.at(-1)!.values).toEqual([25, 43])
  })
  test('small ways to write numbers and bases', () => {
    expect(toNumber('(0.4)%', '.')).toBe(-0.4); expect(toNumber('2=', '.')).toBe(2)
    const p = readPaste('Answer\tMen\tWomen\nBase: all adults\t2,014\t1,900\nYes\t40%\t45%\nNo\t60%\t55%')
    expect(readTable(p.table).cats).toEqual(['Yes', 'No']); expect(p.left.join()).toContain('Base: all adults')
    expect(skipped({ table: [['Area', 'A', 'B'], ['x', '1', 'c'], ['y', '2', 'c'], ['z', '3', '4']], mark: 'auto' })?.name).toBe('B')
  })
  test('rows that are only counted take their names from the next column', () => {
    const p = readPaste('Sales by region\n\tRegion\tSales\n1\tNorth\t"$1,200"\n2\tSouth\t$680\n\tTotal\t"$1,880"'), d = draft(p.table)
    expect(p.table[0]).toEqual(['Region', 'Sales'])
    expect(dataOf(d).cats.slice(0, 2)).toEqual(['North', 'South'])
    // Places in a ranking have a name for their column, so they are kept.
    expect(readPaste('Rank\tTeam\tPoints\n1\tReds\t30\n2\tBlues\t24').table[0]).toHaveLength(3)
    expect(readPaste('#\tMen\tWomen\n1\t30\t12\n2\t24\t18').table[0]).toHaveLength(3)
  })
})

test('a loss without its currency does not split a table of money into panels with scales of their own', () => {
  const t = parseText('Region\tQ1\tQ2\tQ3\nNorth\t$1,200.50\t$1,310\tn/a\nEurope\t$900\t(120)\t$950\nAsia\t–\t$450\t$470')
  expect(readUnit(t)).toMatchObject({ prefix: '$' })
  expect(mixedUnit(t, 2)).toBeNull()
  expect(draft(t).free).toBeFalsy()
})

test('a total beside its parts is left out of the bars and of what is said about them', () => {
  const s = draft(parseText('Region\tQ1\tQ2\tQ3\tQ4\tTotal\nEMEA\t12\t13\t14\t15\t54\nAPAC\t8\t10\t10\t11\t39\nAmericas\t22\t21\t23\t25\t91'), 'bar')
  expect(s.series.Total).toEqual({ hidden: true })
  expect(findings(s).map((f) => f.text).join()).not.toMatch(/Total|91/)
})

test('a number with a note in brackets is still a number, and one that cannot be read does not hide the total', () => {
  expect(['13 (est.)', '13 (estimate)', '13 (Provisional)', '1,204 (forecast)', '13 est.'].map((c) => toNumber(c, '.'))).toEqual([13, 13, 13, 1204, 13])
  expect(draft(parseText('Region\tQ1\tQ2\tTotal\nEMEA\t12\t13\t25\nAPAC\t8\tten\t18\nAfrica\t5\t6\t11'), 'bar').series.Total).toEqual({ hidden: true })
})
