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
