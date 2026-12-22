import { beforeAll, describe, expect, test } from 'vitest'
import { parseText } from './data'
import { draft } from './draft'
import { isRoutes, mapOfWords, mapReady, markerOf, sidesOf, siteOf } from './maps'
import { loadCities } from './places'
import { dataOf } from './data'
import { render } from './render'
import { readSpec } from './themes'
import type { ChartType, Spec } from './types'

const make = async (csv: string, type?: ChartType, patch: (s: Spec) => void = () => {}) => { const s = draft(parseText(csv), type); patch(s); await mapReady(s); return s }
const spot = (s: Spec, name: string) => siteOf(s, dataOf(s)).spots!.find((q) => q.name === name)!
beforeAll(loadCities)

describe('cities', () => {
  test('a name shared by several cities goes to the one near the others', async () => {
    const list = await make('City,Kind\nMadrid,A\nValencia,B\nSeville,A', 'locator-map')
    expect(spot(list, 'Valencia').lon).toBeCloseTo(-0.4, 0)
    const far = await make('City,Kind\nCaracas,A\nValencia,B\nMaracaibo,A', 'locator-map')
    expect(spot(far, 'Valencia').lon).toBeCloseTo(-68, 0)
  })
  test('a country or a state after the name says which one', async () => {
    const s = await make('City,Kind\n"Portland, Maine",A\n"Portland, Oregon",B\n"Valencia, Spain",A', 'locator-map')
    expect([spot(s, 'Portland, Maine').lon, spot(s, 'Portland, Oregon').lon, spot(s, 'Valencia, Spain').lat].map(Math.round)).toEqual([-70, -123, 39])
  })
  test('names in other languages are found', async () => {
    const s = await make('Ciudad,Tipo\nSevilla,A\nLondres,B\nMúnich,A', 'locator-map')
    expect(siteOf(s, dataOf(s)).missing).toEqual([])
  })
  test('what is not a city is reported', async () => {
    const s = await make('City,Kind\nMadrid,A\nNowhereville,B\nParis,A', 'locator-map')
    expect(siteOf(s, dataOf(s)).missing).toEqual(['Nowhereville'])
  })
  test('cities get a locator map, and countries keep their region map', () => {
    expect(mapOfWords(parseText('City,Kind\nMadrid,A\nBarcelona,B'))).toBe('locator-map')
    expect(mapOfWords(parseText('Country,Kind\nSpain,A\nFrance,B'))).toBe('region-map')
  })
})

describe('routes', () => {
  const csv = 'From,To,Trips\nMadrid,Paris,40\nMadrid,Rome,20\nParis,Madrid,10'
  test('pairs of places become routes', async () => {
    expect(isRoutes(parseText(csv))).toBe(true)
    const s = await make(csv), svg = render(s, { width: 720, height: 460, tips: true })
    expect(s.type).toBe('route-map')
    expect(svg).toContain('Madrid to Rome\nTrips: 20')
    expect(svg).toContain('Paris to Madrid\nTrips: 10')
  })
  test('both ends can share a cell', async () => {
    const s = await make('Route,Trips\nMadrid → Paris,40\nMadrid → Rome,20', 'route-map')
    expect(siteOf(s, dataOf(s)).links.map((x) => [x.from, x.to])).toEqual([['Madrid', 'Paris'], ['Madrid', 'Rome']])
  })
  test('countries can be joined as well', async () => {
    const s = await make('From,To,Trade\nGermany,China,40\nBrazil,Germany,20')
    expect(siteOf(s, dataOf(s)).missing).toEqual([])
  })
})

describe('maps side by side', () => {
  test('two elections share their words, and each adds up its own', async () => {
    const s = await make('State,2020,2024\nTexas,Red,Red\nOhio,Blue,Red\nUtah,Blue,Blue', 'region-map', (s) => { s.panels = true; s.map.tally = 'places'; s.marks.tint = '2020' })
    expect(sidesOf(s)).toEqual({ words: true, names: ['2020', '2024'] })
    const svg = render(s, { width: 900, height: 460, tips: true })
    expect(svg).toContain('Blue\n2 of 3')
    expect(svg).toContain('Red\n2 of 3')
  })
  test('numbers share one scale unless told otherwise', async () => {
    const s = await make('Country,2000,2020\nSpain,1,100\nFrance,5,50\nItaly,2,80', 'region-map', (s) => { s.panels = true })
    const keys = (x: Spec) => (render(x, { width: 900, height: 460 }).match(/data-part="legend"|>No data</g) ?? []).length
    expect(keys(s)).toBeLessThan(keys({ ...s, free: true }))
  })
})

test('markers survive a backup, and a row wins over its word', async () => {
  const s = await make('City,Kind\nMadrid,Office\nParis,Shop\nRome,Shop', 'locator-map', (s) => { s.series = { Shop: { marker: 'food' }, Rome: { marker: 'star' } } })
  const again = readSpec(JSON.parse(JSON.stringify(s)))!
  expect([markerOf(again, 'Paris', 'Shop'), markerOf(again, 'Rome', 'Shop'), markerOf(again, 'Madrid', 'Office')]).toEqual(['food', 'star', 'pin'])
  expect(readSpec({ ...JSON.parse(JSON.stringify(s)), series: { Rome: { marker: 'x' } } })!.series.Rome).toEqual({})
})
