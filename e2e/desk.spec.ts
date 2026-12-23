import { expect, test } from './fixtures'

const RENT = 'City,Rent\nMadrid,12\nParis,30\nRome,17'

test('a double click on an empty title opens it for writing', async ({ editor, page }) => {
  await editor.newChart(RENT)
  await page.keyboard.press('Escape')
  await page.locator('.desk').click({ position: { x: 5, y: 5 } })
  await page.locator('.paper-svg [data-part=title]').dblclick()
  await expect(page.getByLabel('Edit title')).toBeFocused()
  await page.keyboard.type('Rents')
  await page.keyboard.press('Enter')
  await editor.expectChart({ title: 'Rents' })
})

test('the ring around the sheet is for people who use the keyboard', async ({ editor, page }) => {
  await editor.newChart(RENT)
  await expect(page.getByLabel('Edit title')).toBeFocused()
  await page.keyboard.type('Rents')
  await page.keyboard.press('Enter')
  const ring = () => page.locator('.paper-svg').evaluate((el) => getComputedStyle(el).outlineColor)
  await expect(page.locator('.paper-svg')).toBeFocused()
  expect(await ring()).toBe('rgba(0, 0, 0, 0)')
  await page.keyboard.press('ArrowDown')
  expect(await ring()).not.toBe('rgba(0, 0, 0, 0)')
})

test('the settings card stays in its place while parts are picked', async ({ editor, page }) => {
  await page.locator('.paper-svg [data-part=title] text').first().click()
  const top = (await editor.panel.boundingBox())!.y
  await page.locator('.paper-svg [data-part=source] text').first().click()
  await expect(editor.panel.getByRole('heading', { name: 'Source' })).toBeVisible()
  expect((await editor.panel.boundingBox())!.y).toBeCloseTo(top, 0)
})

test('the space bar and the pointer move the desk', async ({ page, editor }) => {
  const before = (await editor.sheet.boundingBox())!, picked = page.locator('.outline[data-picked], .vertex[data-picked]')
  await page.locator('.desk').click({ position: { x: 5, y: 5 } })
  await page.keyboard.down('Space')
  await page.mouse.move(before.x + before.width / 2, before.y + 40)
  await page.mouse.down()
  await page.mouse.move(before.x + before.width / 2 + 90, before.y + 100, { steps: 5 })
  await page.mouse.up()
  await page.keyboard.up('Space')
  const after = (await editor.sheet.boundingBox())!
  expect(after.x - before.x).toBeCloseTo(90, 0)
  expect(after.y - before.y).toBeCloseTo(60, 0)
  await expect(picked).toHaveCount(0)
})

test('a target is dragged to a round value, and one undo brings it back', async ({ editor, page }) => {
  await editor.newChart(RENT)
  await page.keyboard.press('Escape')
  await editor.openPart('Lines and ranges')
  await editor.panel.getByRole('button', { name: 'Target', exact: true }).click()
  await editor.panel.getByLabel('Value of line 1').fill('20')
  const line = page.locator('[data-hold]'), at = (await line.boundingBox())!, y = at.y + at.height / 2
  await page.mouse.move(at.x + at.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(at.x + at.width / 2 + 100, y, { steps: 4 })
  await expect(page.locator('.pull')).toHaveText(/^2\d$/)
  const said = await page.locator('.pull').innerText()
  await page.mouse.up()
  await editor.expectChart({ lines: [{ value: said }] })
  await page.keyboard.press('ControlOrMeta+z')
  await editor.expectChart({ lines: [{ value: '20' }] })
})

test('the space bar moves the desk also after a button was clicked', async ({ editor, page }) => {
  await page.getByRole('button', { name: 'Zoom in' }).click()
  const before = (await editor.sheet.boundingBox())!, at = { x: before.x + before.width / 2, y: before.y + 60 }
  await page.keyboard.down('Space')
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  await page.mouse.move(at.x + 80, at.y + 30, { steps: 4 })
  await page.mouse.up()
  await page.keyboard.up('Space')
  const after = (await editor.sheet.boundingBox())!
  expect(after.width).toBeCloseTo(before.width, 0)
  expect(after.x - before.x).toBeCloseTo(80, 0)
})

test('the settings card stays where it is while the sheet changes size', async ({ editor, page }) => {
  await editor.tool('Size')
  const place = async () => { const b = (await editor.panel.boundingBox())!; return [b.x, b.y] }
  await editor.panel.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
  const was = await place()
  for (const width of ['500', '1400']) {
    await page.getByLabel('Sheet width in pixels').fill(width)
    await page.keyboard.press('Enter')
    await editor.expectChart({ width: +width })
    expect(await place()).toEqual(was)
  }
  await editor.tool('Data')
  expect(await place()).toEqual(was)
})
