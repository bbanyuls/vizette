import { describe, expect, test } from 'vitest'
import { runChecks } from './checks'
import { facing, parseText, sayCats } from './data'
import { render } from './render'
import { newSpec } from './themes'
import type { ChartType } from './types'

const draw = (type: ChartType, csv: string) => render(newSpec({ type, table: parseText(csv) }))

describe('labels as people read them', () => {
  test('dates written for computers are rewritten, as short as they can be', () => {
    expect(sayCats(['2024-01-01', '2024-02-01'], 'typed', 'en-US')).toEqual(['Jan 2024', 'Feb 2024'])
    expect(sayCats(['2023-01-01', '2024-01-01'], 'typed', 'en-US')).toEqual(['2023', '2024'])
    expect(sayCats(['2024-01-05', '2024-02-01'], 'typed', 'en-US')).toEqual(['5 Jan 2024', '1 Feb 2024'])
    expect(sayCats(['5 Jan', '1 Feb'], 'typed', 'en-US')).toEqual(['5 Jan', '1 Feb'])
    expect(sayCats(['Spain', 'Italy'], 'month', 'en-US')).toEqual(['Spain', 'Italy'])
  })
  test.each(['bar', 'column', 'heatmap', 'butterfly', 'dots', 'column-waterfall'] as const)('%s writes them so', (type) => {
    const svg = draw(type, 'M,a,b\n2024-01-01,3,4\n2024-02-01,5,2\n2024-03-01,4,4')
    expect(svg).toContain('>Jan 2024</text>')
    expect(svg).not.toContain('>2024-01-01</text>')
  })
  test.each(['heatmap', 'butterfly'] as const)('%s wraps a long name instead of cutting it', (type) => {
    expect(draw(type, 'Job,Women,Men\nInformation and communications technicians,24,76\nPrimary school and early years teachers,81,19')).not.toContain('…')
  })
  test('a turned table drops the heading that no longer fits', () => {
    expect(facing(parseText('Country,2019,2020,2021\nSpain,1,2,3')).table[0]).toEqual(['', 'Spain'])
  })
  test('very long numbers get a suggestion to shorten them', () => {
    const s = newSpec({ type: 'bar', table: parseText('c,v\nSpain,1620000000000\nItaly,2300000000000') }), found = runChecks(s).find((c) => c.id === 'long-numbers')
    expect(render(found!.fix!.apply(s))).toContain('2.3T')
    expect(runChecks(found!.fix!.apply(s)).some((c) => c.id === 'long-numbers')).toBe(false)
  })
})
