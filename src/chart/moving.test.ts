import { expect, test } from 'vitest'
import { draft } from './draft'
import { drawn, render } from './render'
import { publicTable } from './page'
import { readSpec } from './themes'

function ferry() {
  const s = draft([['Date', 'Daily'], ...[3, 1, 2, 4, 5, 6, 7].map(n => [`2025-06-0${n}`, n === 4 ? '' : String(n)])], 'line')
  s.series.Daily = { columns: true, moving: 3 }
  return s
}

test('rolling means follow date order and restart after empty observations', () => {
  const s = readSpec(ferry())!
  expect(drawn(s).series[1]?.values).toEqual([null, null, 2, null, null, null, 6])
  expect(publicTable(s)[3]).toEqual(['2025-06-03', '3', '2'])
  expect(render(s)).toContain('3-point average')
  s.table[1][1] = '9'
  expect(publicTable(s)[3].at(-1)).toBe('4')
  expect(s.table[0]).toHaveLength(2)
})

test('a hidden measure cannot leak through its moving average', () => {
  const s = ferry()
  s.series.Daily.hidden = true
  expect(publicTable(s)[0]).toEqual(['Date'])
  expect(drawn(s).series).toHaveLength(0)
})
