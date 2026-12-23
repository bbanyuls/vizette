import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.locator('#hero svg').waitFor()
})

test('a chart changed on the landing page goes on in the editor', async ({ page }) => {
  await page.locator('#hero [data-part="series:North"] text').click()
  await expect(page.getByRole('button', { name: 'North', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Color 2' }).click()
  await expect(page.locator('#hero [data-part="series:North"] path').first()).toHaveAttribute('stroke', '#f0703a')
  await page.locator('#hero [data-part=title]').click()
  await page.getByLabel('Title', { exact: true }).fill('North catches up')
  await page.getByRole('button', { name: 'Go on in the editor' }).click()
  await expect(page).toHaveURL(/\/app\/$/)
  await expect(page.locator('.paper')).toContainText('North catches up')
  await expect(page.locator('.strip li')).toHaveCount(10)
  await page.reload()
  await expect(page.locator('.paper')).toContainText('North catches up')
  await expect(page.locator('.strip li')).toHaveCount(10)
})

test('a visitor pastes a table of their own', async ({ page }) => {
  const table = page.getByLabel('Your table')
  await table.fill('Fruit sold in May\nFruit\tKilos\nApples\t120\nPears\t80\nTotal\t200\nSource: The shop')
  await expect(page.locator('#paste .sheet')).toContainText('Fruit sold in May')
  await expect(page.getByLabel('What was read')).toContainText('Total adds up the other rows')
  await expect(page.locator('#paste .sheet')).not.toContainText('Total')
  await table.fill('nothing to see')
  await expect(page.locator('#paste')).toContainText('No column of numbers yet')
})

test('each example table says what was read, and routes become a map', async ({ page }) => {
  await page.getByLabel('Your table').scrollIntoViewIfNeeded()
  await expect(page.getByLabel('What was read')).toContainText('1.204,5 is 1,204.5')
  await page.getByRole('button', { name: 'Survey' }).click()
  await expect(page.getByLabel('What was read')).toContainText('Base (n) is how many people were asked')
  await page.getByRole('button', { name: 'Flights' }).click()
  await expect(page.locator('#paste .sheet')).toContainText('Bogotá')
})

test('one look goes on every chart, and a fix can be taken back', async ({ page }) => {
  await page.locator('#looks').scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Journal' }).click()
  await expect(page.locator('#looks')).toHaveCSS('background-color', 'rgb(243, 246, 244)')
  await expect(page.locator('#looks .sheet svg')).toHaveCount(5)
  await page.locator('#checks').scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Start at zero' }).click()
  await expect(page.locator('#checks')).toContainText('six points')
  await page.getByRole('button', { name: 'Put it back' }).click()
  await expect(page.getByRole('button', { name: 'Start at zero' })).toBeVisible()
})

test('a phone gets the page without a way into an editor that does not fit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const id of ['paste', 'looks', 'checks', 'sizes']) { await page.locator('#' + id).scrollIntoViewIfNeeded(); await page.locator(`#${id} svg`).first().waitFor() }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await expect(page.getByRole('link', { name: 'Open the editor' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Send the link to your computer' })).toHaveCount(2)
})

for (const look of ['light', 'dark'] as const) test(`the landing page passes the accessibility rules, ${look}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: look, reducedMotion: 'reduce' })
  for (const id of ['paste', 'looks', 'checks', 'sizes']) { await page.locator('#' + id).scrollIntoViewIfNeeded(); await page.locator(`#${id} svg`).first().waitFor() }
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
})
