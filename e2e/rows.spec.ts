import { expect, test } from './fixtures'

const RENTS = 'City\tCountry\t2021\t2023\t2025\nMadrid\tSpain\t14.1\t16.8\t21.4\nLisbon\tPortugal\t11\t14.6\t16.9\nParis\tFrance\t29\t30.1\t31.8'

test('make a table from data as it was pasted, and shade a column', async ({ editor, page }) => {
  await page.getByRole('button', { name: 'New chart' }).click()
  await page.getByLabel('Your data', { exact: true }).fill(RENTS)
  await page.getByRole('group', { name: 'Charts that suit your data' }).getByRole('button', { name: 'Table', exact: true }).click()
  await page.getByRole('button', { name: 'Create chart' }).click()
  await editor.expectChart({ type: 'table', table: [['City', 'Country', '2021', '2023', '2025'], ['Madrid', 'Spain', '14.1', '16.8', '21.4'], ['Lisbon', 'Portugal', '11', '14.6', '16.9'], ['Paris', 'France', '29', '30.1', '31.8']] })
  await editor.sheet.locator('text', { hasText: '21.4' }).click()
  await page.getByRole('radio', { name: 'Shades' }).click()
  await editor.expectChart({ series: { 2025: { show: 'shade' } } })
})

test('mark a goal on each bar, and take it away again', async ({ editor, page }) => {
  await editor.newChart('Shop\tSales\tGoal\nMadrid\t84\t70\nParis\t62\t75\nRome\t58\t50')
  await editor.tool('Type')
  await page.locator('.types').getByRole('button', { name: 'Bars', exact: true }).click()
  await page.keyboard.press('Escape')
  await editor.openPart('Lines and ranges')
  await page.getByRole('button', { name: 'Mark from a column' }).click()
  await editor.expectChart({ overlays: [{ column: 'Goal' }] })
  await editor.sheet.locator('text', { hasText: 'Goal' }).click()
  await page.keyboard.press('Delete')
  await editor.expectChart({ overlays: [] })
})

test('group rows by a column of words', async ({ editor, page }) => {
  await editor.newChart('Country\tYears\tRegion\nSpain\t83.9\tEurope\nJapan\t84.5\tAsia\nItaly\t83.5\tEurope\nKorea\t83.4\tAsia')
  await editor.openPart('Bars and labels')
  await page.getByRole('combobox', { name: 'Group rows by' }).click()
  await page.getByRole('option', { name: 'Region' }).click()
  await editor.expectChart({ marks: { group: 'Region' } })
  await expect(editor.sheet.getByText('Europe', { exact: true })).toBeVisible()
})
