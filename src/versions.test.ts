import { expect, test } from 'vitest'
import { newSpec } from './chart/themes'
import { changes, deleted, type Version } from './versions'

const spec = { ...newSpec(), type: 'line' as const }
const version = (chart: string, at: number): Version => ({ id: `${chart}${at}`, chart, at, name: '', kept: false, spec })

test('says what is different between two versions', () => {
  expect(changes(spec, { ...spec, edited: 5 })).toBe('')
  expect(changes(spec, { ...spec, title: 'New' })).toBe('Title changed')
  expect(changes(spec, { ...spec, title: 'New', type: 'bar' })).toBe('Type and title changed')
  expect(changes(spec, { ...spec, title: 'New', type: 'bar', width: 900, table: [['Year', 'A'], ['2020', '3']] })).toBe('Data, type and 2 more changed')
})

test('offers the last version of each chart that is gone', () => {
  const list = [version('a', 9), version('b', 8), version('a', 7), version(spec.id, 6)]
  expect(deleted(list, [spec]).map((v) => v.id)).toEqual(['a9', 'b8'])
})
