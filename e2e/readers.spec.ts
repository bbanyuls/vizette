import type { BrowserContext, Page } from '@playwright/test'
import { expect, test, type Editor } from './fixtures'

/** The page a reader gets, opened on its own. */
async function published(editor: Editor, page: Page, context: BrowserContext, look?: 'dark') {
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download page' }).click()
  const stream = await (await file).createReadStream(), parts: Buffer[] = []
  for await (const x of stream) parts.push(x as Buffer)
  const reader = await context.newPage()
  await reader.emulateMedia({ colorScheme: look ?? 'light' })
  await reader.route('**/read', (r) => r.fulfill({ contentType: 'text/html', body: Buffer.concat(parts) }))
  await reader.goto('/read')
  return reader
}

test('a tooltip in the author’s words is seen in the editor and by readers', async ({ editor, page, context }) => {
  await editor.charts.nth(4).locator('.open').click()
  await editor.openPart('Tooltips')
  await editor.panel.getByRole('radio', { name: 'Own words' }).check()
  await editor.panel.getByLabel('What it says').fill('{name}:')
  await editor.panel.getByRole('button', { name: 'Population', exact: true }).click()
  await editor.expectChart({ tip: { show: 'own', text: '{name}: {Population}' } })
  await editor.sheet.locator('[data-tip^="Hills"]').first().hover()
  await expect(page.locator('.tip')).toHaveText('Hills: 22')
  await editor.exportAs('Put on a website')
  const reader = await published(editor, page, context)
  await reader.locator('.w:visible [data-tip^="Hills"]').first().hover()
  await expect(reader.locator('#t')).toHaveText('Hills: 22')
})

test('a page follows the dark mode of its reader, and the author sees both', async ({ editor, page, context }) => {
  await editor.exportAs('Put on a website')
  await page.getByRole('switch', { name: 'Follow the reader’s dark mode' }).click()
  await editor.expectChart({ dark: true })
  const seen = page.frameLocator('iframe'), background = (p: { locator: Page['locator'] }) => p.locator('body').evaluate((b) => getComputedStyle(b).backgroundColor)
  await expect.poll(() => background(seen as unknown as Page)).toBe('rgb(23, 24, 27)')
  const dark = await published(editor, page, context, 'dark')
  expect(await background(dark)).toBe('rgb(23, 24, 27)')
  expect(await dark.locator('.w:visible svg > rect').first().evaluate((r) => getComputedStyle(r).fill)).toBe('rgb(23, 24, 27)')
  await dark.emulateMedia({ colorScheme: 'light' })
  expect(await background(dark)).toBe('rgb(255, 255, 255)')
})

test('readers zoom into a map and move it', async ({ editor, page, context }) => {
  await editor.newChart('Country,Trips\nSpain,4\nFrance,9\nItaly,7\nGermany,3')
  await page.keyboard.press('Escape')
  await editor.tool('Type')
  await editor.panel.getByRole('button', { name: 'Region map', exact: true }).click()
  await expect(editor.sheet.locator('[data-part="series:Spain"]').first()).toBeVisible()
  await editor.exportAs('Put on a website')
  const reader = await published(editor, page, context)
  const spain = reader.locator('.w:visible path[data-tip^="Spain"]').first(), wide = async () => (await spain.boundingBox())!.width, before = await wide()
  await reader.locator('.w:visible').getByRole('button', { name: 'Zoom in' }).click()
  expect(await wide()).toBeGreaterThan(before * 1.7)
  const at = (await spain.boundingBox())!, map = (await reader.locator('.w:visible svg').boundingBox())!
  await reader.mouse.move(map.x + map.width / 2, map.y + map.height / 2)
  await reader.mouse.down()
  await reader.mouse.move(map.x + map.width / 2 + 40, map.y + map.height / 2, { steps: 4 })
  await reader.mouse.up()
  expect((await spain.boundingBox())!.x).toBeGreaterThan(at.x + 20)
  await reader.locator('.w:visible').getByRole('button', { name: 'Zoom out' }).click()
  expect(await wide()).toBeCloseTo(before, 0)
  await expect(reader.locator('.w:visible').getByRole('button', { name: 'Zoom out' })).toBeDisabled()
  // The buttons stay on the map when the page is wider than the chart.
  const buttons = (await reader.locator('.w:visible .zoomer').boundingBox())!
  expect(buttons.x + buttons.width).toBeLessThanOrEqual(map.x + map.width)
})

test('every mark of every chart type tells a reader its value', async ({ page, context }) => {
  test.setTimeout(120_000)
  await page.goto('/app/')
  await page.locator('.paper svg').waitFor()
  const pages = await page.evaluate(async () => {
    const load = (m: string) => import(/* @vite-ignore */ `/src/chart/${m}.ts`)
    const [{ draft }, { parseText }, { TYPES }, { mapReady }, { toPage }] = await Promise.all(['draft', 'data', 'types', 'maps', 'page'].map(load)), out: [string, string][] = []
    const things = 'Kind\tNorth\tSouth\nApples\t12\t30\nPears\t25\t11\nPlums\t18\t22\nFigs\t7\t15', days = 'Day\tVisits\n' + Array.from({ length: 40 }, (_, i) => `${new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10)}\t${20 + ((i * 7) % 13)}`).join('\n')
    const years = 'Year\tNorth\tSouth\n2020\t12\t30\n2021\t25\t11\n2022\t18\t22', places = 'Country\tTrips\nSpain\t4\nFrance\t9\nItaly\t7\nGermany\t3', cities = 'City\tTrips\nMadrid\t4\nParis\t9\nRome\t7', routes = 'From\tTo\tTrips\nMadrid\tParis\t4\nRome\tBerlin\t9'
    const given: Record<string, string> = { calendar: days, histogram: days, line: years, area: years, 'area-stacked': years, bump: years, 'region-map': places, 'symbol-map': places, 'locator-map': cities, 'route-map': routes }
    for (const { id } of TYPES) if (id !== 'table') { const s = draft(parseText(given[id] ?? things), id); await mapReady(s); out.push([id, toPage(s, '')]) }
    return out
  })
  const reader = await context.newPage(), silent: string[] = []
  let html = ''
  await reader.route('**/read', (r) => r.fulfill({ contentType: 'text/html', body: html }))
  for (const [type, body] of pages) {
    html = body
    await reader.goto('/read')
    const marks = await reader.locator('.w:visible [data-tip]').evaluateAll((all) => all.map((m) => { const b = m.getBoundingClientRect()
      // A route is a line, so its middle is on the line.
      if (m instanceof SVGPathElement && getComputedStyle(m).fill === 'none') { const q = m.getPointAtLength(m.getTotalLength() / 2).matrixTransform(m.getScreenCTM()!); return { x: q.x, y: q.y } }
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }))
    let told = 0
    for (const m of marks.slice(0, 40)) {
      await reader.mouse.move(2, 2)
      await reader.mouse.move(m.x, m.y)
      if (await reader.locator('#t').evaluate((t) => !(t as HTMLElement).hidden && /\S/.test(t.textContent ?? ''))) told++
    }
    // The middle of a ring or of a country with islands may lie beside it.
    if (!marks.length || told < Math.min(marks.length, 40) * (/donut|map/.test(type) ? 0.5 : 1)) silent.push(`${type}: ${told} of ${Math.min(marks.length, 40)}`)
  }
  expect(silent).toEqual([])
})
