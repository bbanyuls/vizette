import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => { await page.goto('/app/'); await page.locator('.paper-svg svg').waitFor() })

test('the desk comes closer to the pointer, moves, and shows the whole chart again', async ({ page }) => {
  const sheet = page.locator('.paper'), title = page.locator('.paper-svg [data-part=title] text').first(), before = (await sheet.boundingBox())!, at = (await title.boundingBox())!
  await page.mouse.move(at.x + 2, at.y + 2)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -200)
  await page.keyboard.up('Control')
  await expect.poll(async () => (await sheet.boundingBox())!.width).toBeGreaterThan(before.width * 1.2)
  // What was under the pointer is still there.
  const near = (await title.boundingBox())!
  expect(Math.abs(near.x - at.x)).toBeLessThan(4)
  expect(Math.abs(near.y - at.y)).toBeLessThan(4)
  await page.mouse.wheel(60, 0)
  await expect.poll(async () => (await title.boundingBox())!.x).toBeCloseTo(near.x - 60, 0)
  await page.getByRole('button', { name: /show the whole chart/ }).click()
  await expect.poll(async () => (await sheet.boundingBox())!.width).toBeCloseTo(before.width, 0)
})

test('parts are picked and changed while the desk is close, and another chart starts whole', async ({ page }) => {
  const zoom = page.getByRole('group', { name: 'Zoom' }), whole = await zoom.innerText()
  await page.locator('.paper-svg').focus()
  await page.keyboard.press('+')
  await expect(zoom).not.toHaveText(whole)
  await page.keyboard.press('0')
  await expect(zoom).toHaveText(whole)
  await zoom.getByRole('button', { name: 'Zoom in' }).click()
  await page.locator('.paper-svg [data-part=title] text').first().click()
  await expect(page.getByRole('toolbar')).toBeVisible()
  await page.locator('.strip li').nth(1).getByRole('button').first().click()
  await expect(zoom).toHaveText(whole)
})
