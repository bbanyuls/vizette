import { expect, test } from 'vitest'
import { samples } from '../samples'
import { contrast } from './color'
import { bothWays, inDark } from './dark'
import { parseText } from './data'
import { draft } from './draft'
import { publicTable, toPage } from './page'
import { render } from './render'
import { refit, renamed } from './reuse'
import { readSpec } from './themes'
import { sparkline } from './told'

const s = draft(parseText('City,Rent,People,Mayor\nRome,16,2800,Ana\nOslo,20,700,Bo'), 'bar')
const base = { ...s, series: { People: { hidden: true } } }
const tips = (x: typeof s) => [...render(x, { tips: true }).matchAll(/data-tip="([^"]*)"/g)].map((m) => m[1])
const own = (text: string, more: Partial<typeof s.tip> = {}) => ({ ...base, tip: { ...s.tip, show: 'own' as const, text, ...more } })

test('a tooltip says what its author wrote, with the values of its row', () => {
  expect(tips(own('{name}: {value} euros, {People} people, mayor {Mayor}'))).toContain('Rome: 16 euros, 2,800 people, mayor Ana')
})
test('more columns are listed under the usual words, and none says nothing', () => {
  expect(tips({ ...base, tip: { ...s.tip, with: ['People', 'Mayor'] } })).toContain('Oslo\nRent: 20\nPeople: 700\nMayor: Bo')
  expect(tips({ ...base, tip: { ...s.tip, show: 'none' } })).toEqual([])
})
test('a braced word that is no column leaves nothing behind', () => {
  expect(tips(own('{name}{Nope}'))).toContain('Rome')
})
test('a page holds the columns its tooltips show, and no other hidden one', () => {
  expect(publicTable(base)[0]).toEqual(['City', 'Rent'])
  expect(publicTable({ ...base, tip: { ...s.tip, with: ['People'] } })[0]).toEqual(['City', 'Rent', 'People'])
  expect(publicTable(own('{Mayor}'))[0]).toEqual(['City', 'Rent', 'Mayor'])
})
test('tooltips follow a renamed column and drop one that is gone', () => {
  const x = own('{People}', { with: ['People'] })
  expect(renamed(x, 'People', 'Residents').tip).toMatchObject({ text: '{Residents}', with: ['Residents'] })
  expect(refit(x, parseText('City,Rent\nRome,17\nOslo,21')).spec.tip.with).toEqual([])
  expect(readSpec(JSON.parse(JSON.stringify(x)))!.tip).toEqual(x.tip)
})
test('years across the top draw a small line for each row, with room for gaps', () => {
  const y = draft(parseText('City,2021,2022,2023\nRome,1,2,4\nOslo,3,,1'), 'table')
  expect(render({ ...y, tip: { ...y.tip, trend: true } }, { tips: true })).toContain('data-spark="1,2,4"')
  expect(sparkline('3,,1', 106, 26)).toBe('3.0,3.0 103.0,23.0')
})

test('every sample has a dark version that lines up with the light one and can be read', () => {
  for (const x of samples()) {
    const light = toPage(x, ''), both = toPage({ ...x, dark: true }, '')
    const dark = inDark(x)
    expect(contrast(dark.style.text, dark.style.background)).toBeGreaterThan(7)
    for (const c of dark.style.palette) expect(contrast(c, dark.style.background)).toBeGreaterThan(3)
    if (dark === x) expect(both).toBe(light)
    else expect(both).toContain('@media (prefers-color-scheme:dark){:root{--c0:')
  }
})
test('only colors that differ become variables, and pages that differ in more stay light', () => {
  expect(bothWays('<style></style><b c="#111111" d="#222222">', '<style></style><b c="#eeeeee" d="#222222">')).toBe('<style>:root{--c0:#111111}@media (prefers-color-scheme:dark){:root{--c0:#eeeeee}}</style><b c="var(--c0)" d="#222222">')
  expect(bothWays('#111111', '#222222 #333333')).toBe('#111111')
})
