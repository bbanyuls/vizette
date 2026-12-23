import { describe, expect, it } from 'vitest'
import { newSpec } from './chart/themes'
import { ago, moveChart, moveShelf, place, renameShelf, shelvesOf } from './shelves'

const at = (id: string, shelf = '') => newSpec({ id, shelf })
const list = [at('a', 'One'), at('b', 'Two'), at('c', 'One'), at('d')]
const shape = (charts = list, empty: string[] = []) => shelvesOf(charts, empty).map((s) => `${s.name}:${s.charts.map((c) => c.id).join('')}`)

describe('shelves', () => {
  it('come in the order of their first charts, with empty ones on top', () => {
    expect(shape()).toEqual(['One:ac', 'Two:b', ':d'])
    expect(shape(list, ['New', 'One'])).toEqual(['New:', 'One:ac', 'Two:b', ':d'])
  })
  it('keep their order when a chart is added', () => {
    expect(shape(place(list, at('x', 'Two')))).toEqual(['One:ac', 'Two:xb', ':d'])
    expect(shape(place(list, at('x', 'Three')))[0]).toBe('Three:x')
  })
  it('take a chart in front of another or at the end', () => {
    expect(shape(moveChart(list, 'd', 'One', 'c'))).toEqual(['One:adc', 'Two:b'])
    expect(shape(moveChart(list, 'a', 'One', null))).toEqual(['Two:b', 'One:ca', ':d'])
    expect(shape(moveChart(list, 'b', 'One', null))).toEqual(['One:acb', ':d'])
  })
  it('leave everything alone when a chart is dropped on itself', () => {
    expect(moveChart(list, 'a', 'One', 'a')).toBe(list)
  })
  it('change places, and stop at the ends', () => {
    expect(shape(moveShelf(list, 'Two', -1))).toEqual(['Two:b', 'One:ac', ':d'])
    expect(moveShelf(list, 'One', -1)).toBe(list)
  })
  it('join when they get the same name', () => {
    expect(shape(renameShelf(list, 'Two', 'One'))).toEqual(['One:abc', ':d'])
  })
})

describe('time since an edit', () => {
  const now = new Date(2026, 5, 20, 12).getTime()
  it.each([[30e3, 'just now'], [24 * 6e4, '24 minutes ago'], [2 * 36e5, '2 hours ago'], [864e5, 'yesterday'], [10 * 864e5, '10 Jun'], [400 * 864e5, '16 May 2025']])('%d ms is %s', (gone, words) => {
    expect(ago(now - gone, now)).toBe(words)
  })
})
