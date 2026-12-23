import { expect, test } from './fixtures'

test('an example opens as a chart to work on, and undo takes it away', async ({ editor, page }) => {
  const before = await editor.charts.count()
  await page.getByRole('button', { name: 'New chart' }).click()
  await page.getByRole('button', { name: 'Start from an example' }).click()
  const gallery = page.getByRole('dialog', { name: 'Examples' })
  await gallery.getByLabel('Filter examples').fill('election majority')
  await expect(gallery.locator('.card')).toHaveCount(1)
  await gallery.getByLabel('Filter examples').fill('confidence')
  await gallery.getByLabel('Filter examples').fill('route')
  await gallery.getByRole('button', { name: /^Curves as thick/ }).click()
  await expect(gallery).toBeHidden()
  await expect(editor.charts).toHaveCount(before + 1)
  await editor.expectChart({ type: 'route-map', title: 'London is the busiest route from Madrid' })
  await expect(editor.sheet.locator('[data-tip^="Madrid to London"]').first()).toBeAttached()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(editor.charts).toHaveCount(before)
})
