import { expect, test } from './fixtures'

test('the data grid is one stop, with arrows inside it', async ({ editor, page }) => {
  await editor.tool('Data')
  const cell = (id: string) => page.locator(`[data-cell="${id}"]`)
  await cell('1-1').focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  await expect(cell('2-2')).toBeFocused()
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
  expect(await page.evaluate(() => !!document.activeElement?.closest('.strip'))).toBe(true)
})

test('Tab moves to the next cell after typing', async ({ editor, page }) => {
  await editor.tool('Data')
  await page.locator('[data-cell="1-1"]').fill('77')
  await page.keyboard.press('Tab')
  await expect(page.locator('[data-cell="1-2"]')).toBeFocused()
  await editor.expectChart({ table: expect.arrayContaining([['2017', '77', '8', '5', '3']]) })
})

test('Escape keeps a title that was typed, and brings back a number', async ({ editor, page }) => {
  await editor.sheet.locator('[data-part=title]').dblclick()
  await page.keyboard.type('Oops')
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('Edit title')).toHaveCount(0)
  await editor.expectChart({ title: 'Oops' })
  await page.keyboard.press('ControlOrMeta+z')
  await expect(editor.sheet.getByText('Cycling took off')).toBeVisible()
  await editor.tool('Data')
  const cell = page.locator('[data-cell="1-1"]')
  await cell.fill('999')
  await cell.press('Escape')
  await expect(cell).toHaveValue('5')
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
})

test('parts of the chart are reached and edited without a mouse', async ({ editor, page }) => {
  await page.locator('.paper-svg').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.desk [role=status]')).toHaveText(/^Title, Cycling/)
  await page.keyboard.press('Enter')
  await page.keyboard.type('Bikes win')
  await page.keyboard.press('Enter')
  await editor.expectChart({ title: 'Bikes win' })
  await expect(page.locator('.paper-svg')).toBeFocused()
})

test('focus follows into a panel and back out', async ({ editor, page }) => {
  await editor.overview()
  const row = page.locator('[data-part-row=values]')
  await row.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Back to all settings' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(row).toBeFocused()
})

test('closing search returns to where you were', async ({ editor, page }) => {
  await editor.tool('Data')
  const cell = page.locator('[data-cell="2-1"]')
  await cell.focus()
  await page.keyboard.press('ControlOrMeta+k')
  await expect(page.getByPlaceholder('Search')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(cell).toBeFocused()
})

test('a note is written, then moved with the arrow keys', async ({ editor, page }) => {
  await editor.openPart('Notes')
  await page.getByRole('button', { name: 'Add a note' }).click()
  await page.keyboard.type('New lanes')
  await editor.expectChart({ notes: [{ text: 'New lanes' }] })
  const { x } = (await editor.saved())!.charts[0].notes[0]
  await page.locator('.paper-svg').focus()
  await page.keyboard.press('Shift+ArrowRight')
  await editor.expectChart({ notes: [{ x: expect.closeTo(x + 10 / 720, 6) }] })
})

test('search puts the best match first', async ({ editor, page }) => {
  await editor.charts.nth(1).locator('.open').click()
  for (const [typed, first] of [['sort', 'Order'], ['color', 'Color'], ['background', 'Background']]) {
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type(typed)
    await expect(page.locator('[cmdk-item][data-selected=true]')).toContainText(new RegExp(first, 'i'))
    await page.keyboard.press('Escape')
    await expect(page.locator('[cmdk-input]')).toHaveCount(0)
  }
})

test('Tab follows the chart text and Escape leaves the field with what was typed', async ({ editor, page }) => {
  await editor.newChart('Town,Visits\nNorth,12\nSouth,30')
  await page.getByLabel('Edit title').fill('Visits by town')
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Edit description')).toBeFocused({ timeout: 1500 })
  await page.keyboard.type('This year')
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Edit source')).toBeFocused()
  await page.keyboard.type('Town records')
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByLabel('Edit description')).toBeFocused()
  await page.keyboard.type('This spring')
  await page.keyboard.press('Escape')
  await editor.expectChart({ title: 'Visits by town', description: 'This spring', source: 'Town records' })
})
