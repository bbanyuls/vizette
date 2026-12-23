import { beforeAll, describe, expect, test } from 'vitest'
import { draft } from './draft'
import { parseText } from './data'
import { mapReady, mapOfWords } from './maps'
import { areasOf, focusOf, loadMap, MAPS, matchPlaces, viewOf } from './places'
import { render } from './render'
import type { ChartType, Spec } from './types'

const chart = (csv: string, type: ChartType = 'region-map', map: Partial<Spec['map']> = {}) => { const s = draft(parseText(csv), type); return { ...s, map: { ...s.map, ...map } } }

describe('maps of words', () => {
  const csv = 'State,Winner\nTexas,Red\nOhio,Blue\nUtah,Red'
  test('a table without numbers becomes a map', () => {
    expect(mapOfWords(parseText(csv))).toBe('region-map')
    expect(mapOfWords(parseText('Name,Pet\nAna,Cat\nLuis,Dog'))).toBeNull()
    const s = draft(parseText(csv))
    expect(s).toMatchObject({ type: 'region-map', marks: { tint: 'Winner' } })
    const svg = render(s)
    for (const word of ['Red', 'Blue', 'No data']) expect(svg).toContain(`>${word}</text>`)
  })
  test('the key leaves out places without data when asked', () => {
    expect(render(chart(csv, 'region-map', { missing: '' }))).not.toContain('>No data<')
    expect(render(chart('p,v\nFrance,3\nItaly,4', 'region-map', { missing: 'Sin datos' }))).toContain('>Sin datos<')
  })
})

describe('regions of a country', () => {
  test.each([
    ['fr-regions', ['Brittany', 'Occitanie', 'Île-de-France']], ['de', ['Bavaria', 'Hesse', 'Berlin']], ['it-regions', ['Lombardy', 'Sicily', 'Lazio']], ['pt', ['Lisbon', 'Porto', 'Azores']],
    ['gb', ['Scotland', 'Wales', 'London']], ['br', ['Bahia', 'São Paulo', 'Distrito Federal']], ['spain-regions', ['Cataluña', 'Galicia', 'Murcia']], ['world', ['France', 'Japan', 'Chile']],
  ])('finds %s by name', (base, cats) => expect(matchPlaces(cats)).toMatchObject({ base, missing: [] }))

  test('every map loads, and each place has land of a likely size', async () => {
    for (const { value } of MAPS) {
      if (value === 'auto') continue
      await loadMap(value)
      const { regions, height } = viewOf(value)
      expect(regions.length, value).toBeGreaterThan(4)
      // A shape wound the wrong way covers everything.
      for (const q of regions) expect(q.size, `${value}, ${q.name}`).toBeLessThan(960 * height * 0.8)
    }
  }, 30_000)
  test('the names in the index are in the order of the land', async () => {
    await loadMap('de')
    const { regions } = viewOf('de')
    expect(areasOf('de')).toEqual(regions.map((q) => q.name).toSorted((a, b) => a.localeCompare(b)))
    expect(regions[matchPlaces(['Bavaria'], 'de').rows.keys().next().value!].name).toBe('Bayern')
  })
})

describe('Spanish municipalities', () => {
  beforeAll(() => loadMap('municipalities'))
  test('are found by name, code, or both', () => {
    const { missing, rows } = matchPlaces(['Madrid', '28092 Móstoles', '08019', 'Coruña, A', 'Rafal'], 'municipalities')
    expect(missing).toEqual([])
    expect(rows.size).toBe(5)
  })
  test('the heading says what they are, and the map shows their province', async () => {
    const s = chart('Municipio,Precio\nMadrid,4100\nGetafe,2500')
    expect(s.map.base).toBe('municipalities')
    await mapReady(s)
    const focus = focusOf('', 'municipalities', [...matchPlaces(['Madrid', 'Getafe'], 'municipalities').rows.keys()])!
    expect(focus.places.length).toBeGreaterThan(170)
    expect(focus.places.length).toBeLessThan(190)
    expect(render(s)).toContain('IGN España')
  })
})

test('zooming to a place leaves out its distant lands', () => {
  const find = (want: string) => viewOf('world', 1.5, focusOf(want, 'world', [])).regions
  expect(find('France').find((q) => q.code === 'FR')!.size).toBeGreaterThan(960 * 640 * 0.2)
  expect(find('France').some((q) => q.code === 'JP')).toBe(false)
  expect(focusOf('Nowhere', 'world', [])).toBeNull()
})
