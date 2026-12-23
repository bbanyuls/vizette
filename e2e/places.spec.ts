import { expect, test } from './fixtures'

test('pasted routes and cities become maps of their own', async ({ editor, page }) => {
  await editor.newChart('From,To,Trips\nMadrid,Paris,40\nMadrid,Rome,20')
  await page.keyboard.press('Escape')
  await editor.expectChart({ type: 'route-map' })
  // The middle of a curve is not the middle of its box, and the sheet still settles after the window closes.
  await expect(async () => {
    const [x, y] = await editor.sheet.locator('[data-tip^="Madrid to Rome"]').first().evaluate((el: SVGPathElement) => { const p = el.getPointAtLength(el.getTotalLength() / 2), m = el.getScreenCTM()!; return [p.x * m.a + m.e, p.y * m.d + m.f] })
    await page.mouse.move(x, y, { steps: 3 })
    await expect(page.locator('.tip')).toContainText('Trips: 20', { timeout: 500 })
  }).toPass()
  await editor.openPart('Map settings')
  await editor.panel.getByRole('switch', { name: 'Arrows' }).click()
  await editor.expectChart({ marks: { arrow: true } })
})

test('a place on a locator map gets a marker of its own', async ({ editor, page }) => {
  await editor.newChart('City,Kind\nMadrid,Office\nParis,Shop\nRome,Shop')
  await page.keyboard.press('Escape')
  await editor.expectChart({ type: 'locator-map', marks: { tint: 'Kind' } })
  const rome = editor.sheet.locator('[data-part="series:Rome"]').first()
  await rome.click()
  await page.getByRole('combobox', { name: 'Marker for Rome' }).click()
  await page.getByRole('option', { name: 'Star' }).click()
  await editor.expectChart({ series: { Rome: { marker: 'star' } } })
})

test('two elections stand side by side with their seats added up', async ({ editor, page }) => {
  await editor.newChart('State,2020,2024\nTexas,Red,Red\nOhio,Blue,Red\nUtah,Blue,Blue')
  await page.keyboard.press('Escape')
  await editor.openPart('Map settings')
  await editor.panel.getByRole('switch', { name: 'Maps side by side' }).click()
  await editor.panel.getByRole('combobox', { name: 'Add up the words' }).click()
  await page.getByRole('option', { name: 'Number of places' }).click()
  await editor.expectChart({ panels: true, map: { tally: 'places' } })
  await expect(editor.sheet.locator('[data-part="series:2024"]')).toBeVisible()
  await expect(editor.sheet.locator('[data-tip^="Red"][data-tip$="2 of 3"]')).toHaveCount(1)
})

test('recoloring a muted route brings it into focus', async ({ editor, page }) => {
  await editor.newChart('From,To,Trips\nMadrid,Paris,40\nLisbon,Rome,20')
  await page.keyboard.press('Escape')
  await editor.openPart('Colors and emphasis')
  await editor.panel.getByRole('button', { name: 'Emphasize Madrid' }).click()
  await editor.panel.locator('.series [aria-label^="Color for Lisbon"]').click()
  await page.getByLabel('Hex color').fill('#d31313')
  await expect(editor.sheet.locator('[data-part="series:Lisbon"] path[stroke="#d31313"]').first()).toBeVisible()
})
