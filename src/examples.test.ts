import { expect, test } from 'vitest'
import { runChecks } from './chart/checks'
import { loadCities } from './chart/places'
import { mapReady, siteOf } from './chart/maps'
import { dataOf } from './chart/data'
import { isMap } from './chart/types'
import { render } from './chart/render'
import { readSpec } from './chart/themes'
import { examples, SUBJECTS } from './examples'
import { SAMPLE_SOURCE } from './samples'

test('every example is a finished chart with no advice left, and says its numbers are samples', async () => {
  await loadCities()
  const all = examples()
  expect(all.length).toBeGreaterThanOrEqual(36)
  expect(new Set(all.map((e) => e.id)).size).toBe(all.length)
  expect(new Set(all.map((e) => e.shows)).size).toBe(all.length)
  expect(new Set(all.map((e) => e.subject)).size).toBe(SUBJECTS.length)
  for (const { id, spec } of all) {
    await mapReady(spec)
    expect.soft(runChecks(spec).map((c) => c.text), id).toEqual([])
    expect.soft(render(spec), id).toContain(SAMPLE_SOURCE)
    // It survives being saved.
    expect.soft(render(readSpec(JSON.parse(JSON.stringify(spec)))!).replace(/land-\d+|fade-\d+/g, ''), id).toBe(render(spec).replace(/land-\d+|fade-\d+/g, ''))
    if (isMap(spec.type)) expect.soft(siteOf(spec, dataOf(spec)).missing, id).toEqual([])
  }
})

test('titles say what the numbers say', () => {
  const find = (id: string) => dataOf(examples().find((e) => e.id === id)!.spec), col = (d: ReturnType<typeof dataOf>, n: string) => d.series.find((x) => x.name === n)!.values as number[]
  const warm = find('Every year since 1990 was warmer than usual')
  expect(warm.cats.filter((c, i) => +c >= 1990 && col(warm, 'Difference')[i] <= 0)).toEqual([])
  const july = find('A whole week of July left the usual range')
  expect(july.cats.filter((_, i) => col(july, 'This year')[i] > col(july, 'Usual high')[i] || col(july, 'This year')[i] < col(july, 'Usual low')[i])).toHaveLength(7)
  const ages = find('Two in three islanders are 40 or older'), sum = (n: number) => ages.series.flatMap((x) => x.values.slice(0, n) as number[]).reduce((a, b) => a + b, 0)
  expect(sum(5) / sum(9)).toBeCloseTo(0.65, 1)
  const shops = find('Four of six shops beat their goal')
  expect(shops.cats.filter((_, i) => col(shops, 'Sales')[i] > col(shops, 'Goal')[i])).toHaveLength(4)
})
