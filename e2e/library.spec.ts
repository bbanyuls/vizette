import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

const openLibrary = async (page: Page) => {
  await page.getByRole('button', { name: /^All \d+ charts$/ }).click()
  return page.getByRole('dialog', { name: 'Your charts' })
}
const on = (page: Page, shelf: string) => page.getByRole('region', { name: shelf, exact: true }).getByRole('listitem')

test('a chart is dragged to a place on another shelf, and undo puts it back', async ({ page }) => {
  await openLibrary(page)
  const solar = on(page, 'Money and energy').first()
  await solar.dragTo(on(page, 'City life').nth(1), { targetPosition: { x: 30, y: 80 } })
  await expect(on(page, 'City life')).toHaveCount(5)
  await expect(on(page, 'City life').nth(1).getByRole('button', { name: /^Solar/ })).toBeVisible()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(on(page, 'City life')).toHaveCount(4)
  await expect(on(page, 'Money and energy')).toHaveCount(2)
})

test('a new shelf is named, filled from the menu and still there after a reload', async ({ page }) => {
  await openLibrary(page)
  await page.getByRole('button', { name: 'New shelf' }).click()
  await page.keyboard.type('Spring report')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: 'Spring report' })).toContainText('Empty')
  await page.getByRole('button', { name: /^Options for Libraries/ }).press('Enter')
  await expect(page.getByRole('menuitem', { name: 'Move to' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.getByRole('menuitem', { name: 'Spring report' }).press('Enter')
  await expect(on(page, 'Spring report')).toHaveCount(1)
  await page.waitForTimeout(400)
  await page.reload()
  await openLibrary(page)
  await expect(on(page, 'Spring report')).toHaveCount(1)
})

test('shelves are renamed, moved and removed without losing charts', async ({ page }) => {
  await openLibrary(page)
  const name = page.getByRole('region', { name: 'City life' }).getByLabel('Shelf name')
  await name.fill('Culture')
  await name.press('Enter')
  await expect(on(page, 'Culture')).toHaveCount(4)
  await page.getByRole('button', { name: 'Options for shelf Culture' }).click()
  await page.getByRole('menuitem', { name: 'Move up' }).click()
  await expect(page.locator('.shelf').first()).toHaveAttribute('aria-label', 'Culture')
  await page.getByRole('button', { name: 'Options for shelf Culture' }).click()
  await page.getByRole('menuitem', { name: 'Remove shelf' }).click()
  await expect(on(page, 'Not on a shelf')).toHaveCount(4)
})

test('a chart made on a shelf stays on it, and Escape clears the filter before it closes', async ({ page, editor }) => {
  const all = await openLibrary(page)
  await page.getByRole('button', { name: 'New chart on Money and energy' }).click()
  await page.getByLabel('Your data', { exact: true }).fill('City,Rent\nMadrid,18\nParis,29')
  await page.getByRole('button', { name: 'Create chart' }).click()
  await expect(all).toHaveCount(0)
  await editor.expectChart({ shelf: 'Money and energy' })
  await openLibrary(page)
  await all.getByLabel('Filter charts').fill('getting around')
  await expect(all.getByRole('listitem')).toHaveCount(3)
  await page.keyboard.press('Escape')
  await expect(all.getByRole('listitem')).toHaveCount(10)
  await page.keyboard.press('Escape')
  await expect(all).toHaveCount(0)
})
