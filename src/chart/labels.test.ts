import { describe, expect, test } from 'vitest'
import { runChecks } from './checks'
import { calendar, parseText, sayCats } from './data'
import { facing } from './long'
import { matchPlaces } from './places'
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

describe('dates on columns', () => {
  const ends = ['2022-03-31', '2022-06-30', '2022-09-30', '2022-12-31', '2023-03-31', '2023-06-30', '2023-09-30', '2023-12-31', '2024-03-31', '2024-06-30', '2024-09-30', '2024-12-31']
  /** The month written under each column, found by where it stands. */
  const under = (dates: string[], width = 720) => {
    const svg = render({ ...newSpec({ type: 'column', table: parseText('D,v\n' + dates.map((d, i) => `${d},${i + 1}`).join('\n')) }), width }, { tips: true })
    const bars = [...svg.matchAll(/<path d="M([\d.]+)[^"]*?H([\d.]+)[^>]*data-tip="(\d+ \w+ \d{4})/g)]
    expect(bars).toHaveLength(dates.length)
    const labels = [...svg.matchAll(/<text x="([\d.]+)"[^>]*>(?:\d+ )?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept|Oct|Nov|Dec)(?: \d{4})?</g)]
    return labels.map(([, x, name]) => ({ name, date: bars.map((b) => ({ d: b[3], far: Math.abs(+b[1] - +x) })).sort((p, q) => p.far - q.far)[0].d }))
  }
  test.each([['the ends of quarters', ends, 720], ['uneven days', ['2023-01-15', '2023-06-15', '2023-12-15', '2024-06-15', '2024-12-15'], 380]] as const)('%s keep their own month', (_, dates, width) => {
    const found = under([...dates], width)
    expect(found.length).toBe(dates.length)
    for (const { name, date } of found) expect(date.split(' ')[1]).toBe(name)
  })
  test('every tick is written from a date in the table', () => {
    const ts = ends.map((d) => Date.parse(d))
    for (const list of calendar(ends, ts, 'typed', 'en-US', true)) for (const q of list) expect(ts).toContain(q.t)
  })
  test('a date is not the code of a Spanish province', () => {
    expect(matchPlaces(['31/12/2023', '01/02/2024', '03-04-2024'], 'spain').rows.size).toBe(0)
    expect(matchPlaces(['28079 Madrid', '28 Madrid'], 'spain').rows.size).toBe(1)
  })
})

describe('tables keep what they show whole', () => {
  const wide = newSpec({ type: 'table', table: parseText(`M,${Array.from({ length: 12 }, (_, i) => 'Country' + i)}\n` + Array.from({ length: 6 }, (_, i) => `2024-0${i + 1}-01,${Array(12).fill(1234 + i)}`).join('\n')) })
  test('columns that do not fit are counted, and the sheet can grow for them', () => {
    const svg = render(wide), check = runChecks(wide).find((c) => c.id === 'columns')!
    expect(svg).toMatch(/and \d+ more columns/)
    expect(svg).not.toContain('…')
    expect(render(check.fix!.apply(wide))).not.toMatch(/more column/)
  })
  test('each column keeps its own unit', () => {
    const svg = render(newSpec({ type: 'table', table: parseText('Plan,Share,Price\nA,12%,"€1,200.50"\nB,8.5%,€900') }))
    expect(svg).toContain('8.5%')
    expect(svg).toContain('€900.00')
  })
})
test('an empty layer of a stacked area has no outline', () => {
  const svg = draw('area-stacked', 'M,Up,Down\nJan,10,-4\nFeb,12,-5\nMar,17,-6\nApr,,-3\nMay,9,-4')
  const lines = [...svg.matchAll(/<path d="([^"]*)" fill="none"[^>]*stroke-linejoin="round" pointer-events="none"/g)].map((m) => m[1])
  expect(lines).toHaveLength(2)
  // Both stop where one has no value, and the lower layer has no second outline along the layer above it.
  expect(lines.map((d) => d.split('M').length - 1)).toEqual([2, 2])
})
test('one column of shares is named as pointless', () => {
  expect(runChecks(newSpec({ type: 'bar-share', table: parseText('a,b\nx,3\ny,4') })).map((c) => c.id)).toContain('full')
})

describe('areas that fade out', () => {
  const area = (csv: string) => { const s = newSpec({ type: 'area', table: parseText(csv) }); return render({ ...s, marks: { ...s.marks, fade: true } }) }
  test('are clear at zero, and every chart has gradients of its own', () => {
    const [a, b] = [area('y,v\n2020,1\n2021,4'), area('y,v\n2020,1\n2021,4')], id = (svg: string) => /linearGradient id="([^"]+)"/.exec(svg)![1]
    expect(id(a)).not.toBe(id(b))
    expect(a).toContain(`fill="url(#${id(a)})"`)
    expect(a).toMatch(/offset="1.000"[^>]*stop-opacity="0.00"/)
  })
  test('are strong on both sides of zero', () => {
    expect([...area('y,v\n2020,-5\n2021,5').matchAll(/offset="([\d.]+)"[^>]*stop-opacity="([\d.]+)"/g)].map((m) => [+m[1], +m[2] > 0])).toEqual([[0, true], [0.5, false], [1, true]])
  })
})

test('emphasis in a heatmap leaves every shade as it is, because the shade is the value', () => {
  const s = newSpec({ type: 'heatmap', table: parseText('Year,A,B\n2024,1,5\n2025,3,9') })
  const shades = (highlight: string[]) => [...render({ ...s, highlight }).matchAll(/<rect[^>]* fill="(#[0-9a-f]+)"/gi)].map((m) => m[1])
  expect(shades(['A'])).toEqual(shades([]))
  expect(render({ ...s, highlight: ['A'] })).not.toBe(render(s))
})
