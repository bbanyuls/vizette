import { expect, test } from 'vitest'
import { draft } from './draft'
import { refresh, sourceURL } from './feed'
import { toPage } from './page'
import { template } from './reuse'
import { readSpec } from './themes'

const s = draft([['City', 'Count'], ['East', '42'], ['West', '11']])

test('linking preserves row order and flags reordering separately from changed values', () => {
  const update = refresh(s, 'City,Count\nWest,11\nEast,41')
  expect(update).toMatchObject({ reordered: true, added: 0, removed: 0, changed: 1 })
  expect(update.spec.table[1]).toEqual(['West', '11'])
  expect(s.table[1]).toEqual(['East', '42'])
})

test.each(['City,Count\nWest,1\nWest,2', 'City,Count\n,1', 'Count,City\n2,East', 'City,Count\nEast,12\nWest,broken', 'City,Count\nEast,€12\nWest,$2', 'City,Count\nEast,1,3'])('rejects invalid CSV %s', csv => {
  expect(() => refresh(s, csv)).toThrow()
})

test('retain the link in a saved chart only', () => {
  const feed = { url: 'https://example.org/stats.csv', updated: 500 }
  const chart = readSpec({ ...s, feed })!
  expect(chart.feed).toEqual(feed)
  expect(template(chart).feed).toBeUndefined()
  expect(toPage(chart, '')).not.toContain(feed.url)
  expect(sourceURL('https://user:pass@example.org/table')).toBe('')
  expect(sourceURL('http://example.org/table')).toBe('')
})
