import { describe, expect, test } from 'vitest'
import { parseText } from './data'
import { render } from './render'
import { makeSet, refit, splitsOf, template } from './reuse'
import { newSpec } from './themes'
import type { Spec } from './types'

const table = (s: string) => parseText(s)
const base = (over: Partial<Spec> = {}): Spec => ({
  ...newSpec({ type: 'line' }), table: table('Year\tNorth\tSouth\n2021\t5\t8\n2022\t9\t7\n2023\t12\t6'), highlight: ['North'],
  points: [{ row: '2022', col: 'North', text: 'Up' }], ...over,
})

describe('new data in a finished chart', () => {
  test('names written differently keep their look', () => {
    const { spec, lost } = refit(base(), table('Year\tSOUTH\tnorth \n2022\t3\t4\n2023\t5\t6'))
    expect(spec.highlight).toEqual(['north'])
    expect(spec.points[0]).toMatchObject({ row: '2022', col: 'north' })
    expect(lost).toEqual([])
  })
  test('a renamed column takes the place of the old one', () => {
    expect(refit(base(), table('Year\tEast\tSouth\n2022\t3\t4\n2023\t5\t6')).spec.highlight).toEqual(['East'])
  })
  test('tells what is no longer there', () => {
    expect(refit(base(), table('Year\tSouth\n2024\t3\n2025\t5')).lost.sort()).toEqual(['2022', 'North'])
  })
  test('the unit follows the data', () => {
    expect(refit(base(), table('Year\tNorth\tSouth\n2022\t3%\t4%')).spec.format.suffix).toBe('%')
  })
  test('a unit typed by hand stays when the data has none', () => {
    const s = base()
    expect(refit({ ...s, format: { ...s.format, suffix: ' km' } }, table('Year\tNorth\tSouth\n2022\t3\t4')).spec.format.suffix).toBe(' km')
  })
  test('a template takes the unit of the data it is given', () => {
    const s = base(), t = template({ ...s, format: { ...s.format, suffix: '%' } })
    expect(refit(t, table('Year\tNorth\tSouth\n2022\t3\t4')).spec.format.suffix).toBe('')
    expect(refit(t, table('Year\tNorth\tSouth\n2022\t€3\t€4')).spec.format.prefix).toBe('€')
  })
  test('a template leaves out what was said about the old data', () => {
    expect(template(base({ title: 'Mine' }))).toMatchObject({ title: '', points: [], notes: [], highlight: ['North'] })
  })
})

describe('a set of charts', () => {
  test('one for each column, on one scale', () => {
    const made = makeSet(base(), 'column', 'Rents in {name}: {value}', true)
    expect(made.map((c) => c.title)).toEqual(['Rents in North: 12', 'Rents in South: 6'])
    expect(new Set(made.map((c) => `${c.values.min} ${c.values.max}`)).size).toBe(1)
    expect(made[1]).toMatchObject({ points: [], notes: [] })
    for (const c of made) expect(render(c)).toContain('<svg')
  })
  test('one for each word, without the column of words', () => {
    const s = { ...newSpec({ type: 'bar' }), table: table('City\tRegion\tVisits\nA\tEast\t1\nB\tEast\t2\nC\tWest\t3\nD\tWest\t4') }
    expect(splitsOf(s)[0]).toMatchObject({ id: 'word:Region', count: 2 })
    expect(makeSet(s, 'word:Region', '{name}', false).map((c) => c.table)).toEqual([[['City', 'Visits'], ['A', '1'], ['B', '2']], [['City', 'Visits'], ['C', '3'], ['D', '4']]])
  })
  test('one for each row', () => {
    expect(makeSet(base(), 'row', '{name}', false).map((c) => c.title)).toEqual(['2021', '2022', '2023'])
  })
  test('a part reads its numbers as the whole table does', () => {
    const s = base({ table: table('Year\tNorth\tSouth\n2021\t1,5\t1,234\n2022\t2,5\t2,345') })
    expect(makeSet(s, 'column', '{value}', false).map((c) => c.mark)).toEqual([',', ','])
  })
})
