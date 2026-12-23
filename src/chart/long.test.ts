import { describe, expect, test } from 'vitest'
import { runChecks } from './checks'
import { dataOf, dayOrder, isTime, readPaste, readTable, readUnit, sayCats, suggestTypes, timesOf } from './data'
import { draft } from './draft'
import { facing } from './long'
import { matchPlaces } from './places'
import { colorOf, drawn, render, spotsOf } from './render'
import { newSpec } from './themes'

const seen = (text: string, pick?: string) => facing(readPaste(text).full, pick)
const ids = (text: string) => runChecks(draft(facing(readPaste(text).table).table)).map((c) => c.id)
const day = (t: number) => new Date(t).toISOString().slice(0, 10)

describe('dates with the month or the day first', () => {
  test('the order that runs on evenly is the right one', () => {
    const us = ['9/1/2012', '10/1/2012', '11/1/2012', '12/1/2012', '1/1/2013', '2/1/2013', '3/1/2013']
    expect(timesOf(us)!.map(day)).toEqual(['2012-09-01', '2012-10-01', '2012-11-01', '2012-12-01', '2013-01-01', '2013-02-01', '2013-03-01'])
    const eu = ['1/9/2012', '1/10/2012', '1/11/2012', '1/12/2012', '1/1/2013']
    expect(timesOf(eu)!.map(day)).toEqual(['2012-09-01', '2012-10-01', '2012-11-01', '2012-12-01', '2013-01-01'])
    expect(dayOrder(us)).toEqual({ dayFirst: false, sure: true })
    expect(dayOrder(us.toReversed())).toEqual({ dayFirst: false, sure: true })
  })
  test('a day above 12 settles it, and dots always put the day first', () => {
    expect(dayOrder(['1/2/2024', '1/13/2024'])).toEqual({ dayFirst: false, sure: true })
    expect(dayOrder(['1.2.2024', '1.3.2024'])).toEqual({ dayFirst: true, sure: true })
  })
  test('when both run evenly the editor asks, and the answer stays', () => {
    const spec = draft(readPaste('Date,V\n1/1/2024,1\n1/2/2024,2\n1/3/2024,3\n1/4/2024,4').table), check = runChecks(spec).find((c) => c.id === 'dates')!
    expect(check.text).toBe('“1/2/2024” is read as 1 February. Is it 2 January?')
    const fixed = check.fix!.apply(spec), kept = check.dismiss!.apply(spec)
    expect(fixed.table[2][0]).toBe('2024-01-02')
    expect(kept.table[2][0]).toBe('2024-02-01')
    expect(runChecks(fixed).some((c) => c.id === 'dates')).toBe(false)
  })
})

describe('periods of statistics offices', () => {
  test.each([
    [['2023T1', '2023T4'], ['2023-01-01', '2023-10-01']], [['T1 2023', 'T2 2023'], ['2023-01-01', '2023-04-01']], [['1T 2023', '2T 2023'], ['2023-01-01', '2023-04-01']],
    [['2024M03', '2024M12'], ['2024-03-01', '2024-12-01']], [['2023-S1', '2023-S2'], ['2023-01-01', '2023-07-01']], [['2023-Q3', '2023-Q4'], ['2023-07-01', '2023-10-01']],
    [['2º trimestre 2023', '3º trimestre 2023'], ['2023-04-01', '2023-07-01']],
  ])('%j', (cats, days) => expect(timesOf(cats)!.map(day)).toEqual(days))
  test('newest first runs from left to right', () => {
    expect(seen('Periodo\tTasa\n2023T4\t11,8\n2023T3\t11,9\n2023T2\t11,7').table.map((r) => r[0])).toEqual(['Periodo', '2023T2', '2023T3', '2023T4'])
  })
  test('a treatment is not a quarter', () => expect(isTime(['T1', 'T2', 'T3'])).toBe(false))
})

describe('numbers with a mark', () => {
  test('footnotes and flags are not part of the number', () => {
    const { series } = readTable(readPaste('Country,Rate,Share\nSpain,19.9*,12 (1)\nItaly,9.3 (e),13 p\nFrance,4.5¹,14\nMalta,3.1 b,15 [2]').table)
    expect(series.map((s) => s.values)).toEqual([[19.9, 9.3, 4.5, 3.1], [12, 13, 14, 15]])
  })
  test('units stay units, and brackets around a number are a minus', () => {
    expect(readUnit([['', 'V'], ['a', '12 kg'], ['b', '13 kg']]).suffix).toBe('\u00a0kg')
    expect(readUnit([['', 'V'], ['a', '12 m²'], ['b', '13 m²']]).suffix).toBe('\u00a0m²')
    expect(readTable([['', 'V'], ['a', '(12)'], ['b', '3e2']]).series[0].values).toEqual([-12, 300])
  })
  test('a column that cannot be read is named', () => {
    const text = 'City,Rent,Range\nMadrid,1200,10–20\nLeon,900,20–30\nVigo,800,5–8'
    expect(runChecks(draft(readPaste(text).table)).find((c) => c.id === 'skipped')?.text).toBe('Range is left out. “10–20” is not a number.')
    expect(ids('City,Rent,Region\nMadrid,1200,Centre\nLeon,900,North')).not.toContain('skipped')
  })
  test('a whole number beside 3.920 already says that the dot is for thousands', () => {
    const table = readPaste('City\tPeople\nA\t3.920\nB\t2.710\nC\t790').table
    expect(ids('City\tPeople\nA\t3.920\nB\t2.710\nC\t790')).not.toContain('mark')
    expect(readTable(table).series[0].values).toEqual([3920, 2710, 790])
  })
})

describe('tables that hold more than one chart', () => {
  test('two numbers for each place and year', () => {
    const text = 'Entity,Year,Births,Deaths\nSpain,2020,341,493\nSpain,2021,337,450\nItaly,2020,404,740\nItaly,2021,400,709'
    expect(seen(text)).toMatchObject({ table: [['Year', 'Spain', 'Italy'], ['2020', '341', '404'], ['2021', '337', '400']], about: 'Births', choice: { options: ['Births', 'Deaths'], value: 'Births' } })
    expect(seen(text, 'Deaths').table[1]).toEqual(['2020', '493', '740'])
  })
  test('one place leaves the year and its numbers', () => {
    expect(seen('Entity,Year,Births,Deaths\nSpain,2020,341,493\nSpain,2021,337,450\nSpain,2022,329,464\nSpain,2023,322,435').table[1]).toEqual(['2020', '341', '493'])
  })
  test('two sets of names with years across the top', () => {
    const text = 'Country,Subject,2020,2021,2022\nSpain,Growth,-11,6,5\nSpain,Debt,120,118,113\nItaly,Growth,-9,7,4\nItaly,Debt,155,150,144'
    expect(seen(text)).toMatchObject({ table: [['', 'Spain', 'Italy'], ['2020', '-11', '-9'], ['2021', '6', '7'], ['2022', '5', '4']], choice: { label: 'Subject', options: ['Growth', 'Debt'] } })
    expect(seen(text, 'Debt').table[1]).toEqual(['2020', '120', '155'])
  })
  test('SDMX as Eurostat writes it', () => {
    const rows = ['ES', 'IT'].flatMap((geo, i) => ['2021', '2022', '2023'].map((t, k) => `ESTAT:UNE_RT_A(1.0),12/12/24 23:00:00,A,PC_ACT,T,${geo},${t},${10 + i * 5 + k}.5,${k === 2 ? 'p' : ''},`))
    expect(seen('DATAFLOW,LAST UPDATE,freq,unit,sex,geo,TIME_PERIOD,OBS_VALUE,OBS_FLAG,CONF_STATUS\n' + rows.join('\n'))).toEqual({ table: [['TIME_PERIOD', 'ES', 'IT'], ['2021', '10.5', '15.5'], ['2022', '11.5', '16.5'], ['2023', '12.5', '17.5']], turned: true, by: 'geo' })
  })
  test('INE with a sex for each province', () => {
    const rows = ['02 Albacete', '03 Alicante/Alacant'].flatMap((p) => ['Ambos sexos', 'Hombres'].flatMap((s) => ['2023', '2022'].map((y) => `${p};${s};${y};1.234`)))
    expect(seen('Provincias;Sexo;Periodo;Total\n' + rows.join('\n'))).toMatchObject({ by: 'Provincias', about: 'Ambos sexos', choice: { label: 'Sexo', options: ['Ambos sexos', 'Hombres'] }, table: [['Periodo', '02 Albacete', '03 Alicante/Alacant'], ['2022', '1.234', '1.234'], ['2023', '1.234', '1.234']] })
  })
  test('the World Bank with every country shows the latest full year', () => {
    const rows = Array.from({ length: 60 }, (_, i) => `Land ${i},L${i},GDP,NY.GDP,${i + 1},${i + 2},${i + 3},${i ? '..' : 9}`)
    const got = seen('Country Name,Country Code,Indicator Name,Indicator Code,2020 [YR2020],2021 [YR2021],2022 [YR2022],2023 [YR2023]\n' + rows.join('\n'))
    expect(got.latest).toBe('2022')
    expect(got.table.length).toBe(61)
    expect(got.table[1]).toEqual(['Land 0', '3'])
  })
  test('more places than lines can show leave the latest year, from every row', () => {
    const rows = Array.from({ length: 60 }, (_, i) => Array.from({ length: 50 }, (_, y) => `Land ${i},L${i},${1970 + y},${i + y}`)).flat()
    const got = seen('Entity,Code,Year,Life expectancy\n' + rows.join('\n'))
    expect([got.latest, got.about, got.table.length, got.table[60]]).toEqual(['2019', 'Life expectancy', 61, ['Land 59', '108']])
  })
  test('two sets of names without a date cross each other', () => {
    expect(seen('Region,Sex,Rate\nNorth,Men,1\nNorth,Women,2\nSouth,Men,3\nSouth,Women,4').table).toEqual([['Region', 'Men', 'Women'], ['North', '1', '2'], ['South', '3', '4']])
  })
  test('plain tables stay as they are', () => {
    for (const text of ['City,Rent,Age\nMadrid,1200,30\nLeon,1300,31\nVigo,1200,32\nJaen,1100,33', 'City,Kind,Rent\nMadrid,Big,1200\nLeon,Small,900\nVigo,Small,800\nJaen,Small,700', 'Month,A,B\n2024-01,1,2\n2024-02,3,4\n2024-03,3,4\n2024-04,3,4'])
      expect(seen(text)).toMatchObject({ table: readPaste(text).table, turned: false })
  })
})
test('labels keep the periods as they were written', () => expect(sayCats(['2023T1', '2023T2'], 'typed', 'es-ES')).toEqual(['2023T1', '2023T2']))
test('a flag does not stop a column', () => expect(dataOf({ table: [['', 'V'], ['a', '1 e'], ['b', '2 e']], mark: 'auto' }).series[0].values).toEqual([1, 2]))

describe('headings', () => {
  test('a row of units goes behind the names', () => expect(readPaste('Year\tGDP\tDebt\n\t€ bn\t% of GDP\n2020\t1,119\t120.3\n2021\t1,222\t116.8').table[0]).toEqual(['Year', 'GDP (€ bn)', 'Debt (% of GDP)']))
  test('names that span columns are repeated', () => expect(readPaste('\t2022\t\t2023\t\nRegion\tMen\tWomen\tMen\tWomen\nNorth\t12\t14\t11\t15\nSouth\t22\t24\t21\t25').table[0]).toEqual(['Region', '2022, Men', '2022, Women', '2023, Men', '2023, Women']))
  test('the place in a ranking is not the name of a row', () => {
    expect(seen('Rank\tCountry\tGDP\n1\tChina\t17\n2\tJapan\t4\n3\tIndia\t3').table).toEqual([['Country', 'GDP'], ['China', '17'], ['Japan', '4'], ['India', '3']])
    expect(seen('Age\tCity\tV\n1\tA\t17\n2\tB\t4').turned).toBe(false)
    expect(seen('Age\tCity\tV\n1\tA\t17\n2\tB\t4').table[0][0]).toBe('Age')
  })
  test('years in a table have no comma', () => expect(render(newSpec({ type: 'table', table: readPaste('Name,Year,V\nA,2018,3\nB,2019,4').table }))).toContain('>2018<'))
})
describe('first charts', () => {
  test('answers run from one color to the other, with grey for no answer', () => {
    const s = draft(readPaste("Q,Very good,Good,Neither,Bad,Very bad,Don't know\nAll,20%,30%,10%,20%,15%,5%\nMen,25%,25%,10%,20%,15%,5%").table), d = drawn(s), color = (n: string) => colorOf(s, d, n)
    expect(s.type).toBe('bar-share')
    expect([color('Very good'), color('Very bad')]).toEqual(s.style.palette.slice(0, 2))
    expect(new Set(d.series.map((x) => color(x.name))).size).toBe(6)
  })
  test('ages of men and women stand back to back, and notes can point at both sides', () => {
    const s = draft(readPaste('Age,Men,Women\n0-9,4,5\n10-19,5,6\n20-29,6,7\n30+,7,8').table)
    expect(s.type).toBe('butterfly')
    expect(spotsOf(s).size).toBe(8)
  })
  test('a line far above the others is left out', () => {
    expect(draft(readPaste('Date,Open,Close,Volume\n2024-01-01,10,11,900000\n2024-01-02,11,12,800000\n2024-01-03,12,11,700000').table).series.Volume?.hidden).toBe(true)
  })
})
test('places by the codes and the double names of statistics offices', () => {
  expect(matchPlaces(['ES30', 'ES61', 'ES51']).base).toBe('spain-regions')
  expect(matchPlaces(['ES', 'EL', 'UK'], 'europe').missing).toEqual([])
  expect(matchPlaces(['02 Albacete', '03 Alicante/Alacant', '12 Castellón/Castelló', 'Valencia/València'], 'spain').missing).toEqual([])
  expect(matchPlaces(['01 Andalucía', '13 Madrid, Comunidad de', '17 Rioja, La'], 'spain-regions').missing).toEqual([])
})

describe('numbers that do not belong together', () => {
  const first = (text: string) => { const f = facing(readPaste(text).full); return draft(f.table) }, has = (s: ReturnType<typeof first>, id: string) => runChecks(s).some((c) => c.id === id)
  const CITIES = 'City\tCommute (min)\tPass (€)\tPeople (million)\nParis\t52\t88\t2.1\nBerlin\t34\t58\t3.7\nMadrid\t40\t33\t3.3'
  test('columns in different units get a scale each, and stacking them is a serious problem', () => {
    const s = first(CITIES)
    expect([s.type, s.panels, s.free]).toEqual(['bar', true, true])
    expect(suggestTypes(s.table).some((t) => /stacked|share/.test(t))).toBe(false)
    expect(has(s, 'units')).toBe(false)
    const check = runChecks({ ...s, type: 'bar-stacked', panels: false }).find((c) => c.id === 'units')!
    expect(check.serious).toBe(true)
    expect(runChecks(check.fix!.apply({ ...s, type: 'bar-stacked', panels: false })).some((c) => c.serious)).toBe(false)
  })
  test('the ends of a range become error bars, or a band around a line', () => {
    const s = first('Region\tPoverty rate\t95% CI low\t95% CI high\nNorth\t21.4\t19.8\t23\nSouth\t17.2\t15.1\t19.3')
    expect(drawn(s).series.map((x) => x.name)).toEqual(['Poverty rate'])
    expect(s.overlays).toMatchObject([{ column: '95% CI low', to: '95% CI high', look: 'error' }])
    expect(first('Year\tEstimate\tLower\tUpper\n2019\t21\t19\t23\n2020\t24\t21\t27\n2021\t23\t20\t26').fills).toMatchObject([{ from: 'Lower', to: 'Upper' }])
  })
  test('rates are no parts of a whole', () => {
    const s = first('Country\tWomen in parliament (%)\nRwanda\t63.8\nCuba\t55.7\nMexico\t50.2')
    expect(suggestTypes(s.table).some((t) => /treemap|donut|waffle/.test(t))).toBe(false)
    expect(has({ ...s, type: 'treemap' }, 'rates')).toBe(true)
    expect(has({ ...first('Part\tShare (%)\nA\t60\nB\t30\nC\t10'), type: 'donut' }, 'rates')).toBe(false)
  })
  test('a row of totals is not drawn beside its parts, wherever it stands', () => {
    expect(seen('Place\tVotes\nTotal\t10\nA\t7\nB\t3')).toMatchObject({ left: 'Total', table: [['Place', 'Votes'], ['A', '7'], ['B', '3']] })
    expect(seen('Place\tVotes\nTotal\t11\nA\t7\nB\t3').left).toBeUndefined()
  })
  test('amounts in brackets with a unit are negative', () => expect(readTable([['', 'V'], ['a', '(£8.6m)'], ['b', '£4.0m']]).series[0].values).toEqual([-8.6e6, 4e6]))
  test('names win over numbers that stand for them', () => expect(seen('FIPS\tCounty\tPeople\n1001\tAutauga\t59\n1003\tBaldwin\t24').table[1]).toEqual(['Autauga', '59']))
  test('a table of one column has no small lines', () => expect(render(newSpec({ type: 'table', table: readPaste('Sector\tJobs since 2020\nA\t1\nB\t2').table }))).not.toMatch(/NaN| to Jobs/))
  test('each axis of a scatter has its own unit', () => {
    const svg = render(newSpec({ type: 'scatter', table: readPaste('S\tGrowth\tJobs\nA\t2.1%\t10\nB\t4%\t30\nC\t3%\t20').table }))
    expect(svg).toMatch(/>3(\.0)?%</)
    expect(svg).toMatch(/>30</)
  })
  test('the first chart is tall enough for every name', () => {
    const s = first('Country\tV\n' + Array.from({ length: 33 }, (_, i) => `Land ${i}\t${i + 1}`).join('\n')), svg = render(s)
    expect(Array.from({ length: 33 }, (_, i) => i).filter((i) => !svg.includes(`>Land ${i}<`))).toEqual([])
  })
})
