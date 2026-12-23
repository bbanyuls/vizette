import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

/** Every rule of WCAG 2.2 AA that a machine can check. The drawing itself is the user's and has checks of its own. */
async function clean(page: Page, where: string) {
  // Colors are read once nothing moves.
  await page.waitForTimeout(400)
  // Base UI keeps VoiceOver inside a dialog in Safari with unnamed guards that nobody can land on.
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).exclude('.paper-svg svg').exclude('[data-base-ui-focus-guard]').analyze()
  expect.soft(violations.map((v) => `${where}: ${v.id}, ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

for (const look of ['light', 'dark'] as const) test(`every screen passes the accessibility rules, ${look}`, async ({ editor, page }) => {
  test.slow()
  await page.emulateMedia({ colorScheme: look, reducedMotion: 'reduce' })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-mode', look)
  await clean(page, 'editor')
  await editor.tool('Data')
  await clean(page, 'data')
  await page.getByRole('button', { name: 'Replace data' }).click()
  await clean(page, 'replace data')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Make a set' }).click()
  await clean(page, 'make a set')
  await page.keyboard.press('Escape')
  await editor.tool('Data')
  for (const part of ['Type', 'Theme', 'Size']) { await editor.tool(part); await clean(page, part) }
  for (const part of ['Series and colors', 'Lines and points', 'Vertical axis', 'Number format', 'Title', 'Notes']) { await editor.openPart(part); await clean(page, part) }
  await page.getByRole('button', { name: 'New chart' }).click()
  await page.getByLabel('Your data', { exact: true }).fill('State\tWinner\nTX\tRed\nCA\tBlue')
  await clean(page, 'new chart')
  await page.keyboard.press('Escape')
  await page.keyboard.press('ControlOrMeta+k')
  await clean(page, 'search')
  await page.keyboard.press('Escape')
  await editor.exportAs('Sizes for posts and slides')
  await clean(page, 'sizes')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Versions' }).click()
  await clean(page, 'versions')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^All \d+ charts/ }).click()
  await clean(page, 'library')
  await page.getByRole('button', { name: 'Examples' }).click()
  await expect(page.getByRole('dialog', { name: 'Examples' })).toBeVisible()
  await clean(page, 'examples')
})

test('a new column is ready to be named', async ({ editor, page }) => {
  await editor.tool('Data')
  await page.getByRole('button', { name: 'Add a column' }).click()
  await page.keyboard.type('Forecast')
  await expect(page.locator(':focus')).toHaveValue('Forecast')
})

test('a new range is ready to be named, and a chart can be made from the keyboard', async ({ editor, page }) => {
  await editor.openPart('Lines and ranges')
  await page.getByRole('button', { name: 'Range', exact: true }).click()
  await page.keyboard.type('Rent cap')
  await expect(page.getByLabel('Name of range 1')).toHaveValue('Rent cap')
  await page.getByRole('button', { name: 'New chart' }).click()
  await page.getByLabel('Your data', { exact: true }).fill('City\tVisits\nOslo\t4\nRome\t7')
  await expect(page.getByRole('button', { name: 'Create chart' })).toBeEnabled()
  await page.keyboard.press('ControlOrMeta+Enter')
  await editor.expectChart({ table: [['City', 'Visits'], ['Oslo', '4'], ['Rome', '7']] })
})
