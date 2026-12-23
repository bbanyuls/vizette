import { expect, test } from 'vitest'
import { guided } from './guides'
import { newSpec } from './themes'

const sheet = newSpec({ width: 720, height: 460 }), box = { left: 0, width: 100 }, edge = sheet.style.padding

test('a note is held at the margins and the middle of the sheet, and moves freely elsewhere', () => {
  expect(guided({ x: edge + 3, y: 200 }, box, [], sheet, 5)).toEqual({ x: edge, y: 200, at: { x: edge } })
  expect(guided({ x: 720 - edge - 100 - 4, y: 200 }, box, [], sheet, 5).x).toBe(720 - edge - 100)
  expect(guided({ x: 308, y: 200 }, box, [], sheet, 5)).toEqual({ x: 310, y: 200, at: { x: 360 } })
  expect(guided({ x: 200, y: 200 }, box, [], sheet, 5)).toEqual({ x: 200, y: 200, at: {} })
})
test('a note lines up with another one, at the closer of two lines', () => {
  expect(guided({ x: 203, y: 118 }, box, [{ x: 200, y: 120 }, { x: 204, y: 300 }], sheet, 5)).toEqual({ x: 204, y: 120, at: { x: 204, y: 120 } })
})
