import { expect, test } from './fixtures'

test('emphasize a line from the sheet, then undo', async ({ editor, page }) => {
  await editor.sheet.locator('text', { hasText: /^Centre$/ }).click()
  await editor.panel.getByRole('switch', { name: 'Emphasize Centre' }).click()
  await editor.expectChart({ highlight: ['Harbour', 'Centre'] })
  await page.keyboard.press('ControlOrMeta+z')
  await editor.expectChart({ highlight: ['Harbour'] })
})

test('rewriting the title is one undo step', async ({ editor, page }) => {
  await editor.sheet.locator('[data-part=title]').dblclick()
  await page.keyboard.type('Bikes win')
  await page.keyboard.press('Enter')
  await editor.expectChart({ title: 'Bikes win' })
  await page.keyboard.press('ControlOrMeta+z')
  await editor.expectChart({ title: 'Cycling took off in the Harbour district' })
})

test('search jumps to a setting', async ({ editor, page }) => {
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('decimal')
  await page.keyboard.press('Enter')
  await editor.panel.getByRole('radio', { name: '1', exact: true }).check()
  await editor.expectChart({ format: { decimals: '1' } })
})

test('drag a note, then delete it with the keyboard', async ({ editor, page }) => {
  await editor.openPart('Notes')
  await page.getByRole('button', { name: 'Add a note' }).click()
  await page.getByLabel('Note 1', { exact: true }).fill('New lanes open')
  const box = (await editor.sheet.locator('[data-part^="note:"]').boundingBox())!
  await page.mouse.move(box.x + 20, box.y + 8)
  await page.mouse.down()
  await page.mouse.move(box.x - 60, box.y - 50, { steps: 5 })
  await page.mouse.up()
  const moved = (await editor.sheet.locator('[data-part^="note:"]').boundingBox())!
  expect(moved.x).toBeLessThan(box.x - 50)
  await page.keyboard.press('Delete')
  await editor.expectChart({ notes: [] })
})

test('target lines are added and removed', async ({ editor, page }) => {
  await editor.openPart('Lines and ranges')
  await page.getByRole('button', { name: 'Target', exact: true }).click()
  await page.keyboard.type('20')
  await page.getByLabel('Name of line 1').fill('City goal')
  await editor.sheet.locator('text', { hasText: 'City goal' }).click()
  await page.keyboard.press('Delete')
  await editor.expectChart({ lines: [] })
})

test('editing data keeps styling when a column is renamed', async ({ editor, page }) => {
  await editor.tool('Data')
  await page.locator('[data-cell="0-1"]').fill('Port')
  await editor.expectChart({ highlight: ['Port'] })
  await page.locator('[data-cell="9-1"]').press('Enter')
  await expect(page.locator('[data-cell="10-1"]')).toBeFocused()
})

test('resize by dragging the edge and by typing', async ({ editor, page }) => {
  const grip = (await page.locator('.grip.e').boundingBox())!
  await page.mouse.move(grip.x + 6, grip.y + 100)
  await page.mouse.down()
  const left = (await editor.sheet.boundingBox())!.x
  await page.mouse.move(grip.x - 54, grip.y + 100, { steps: 4 })
  // The edge stays under the pointer and the opposite one stays put.
  await expect.poll(async () => { const b = (await editor.sheet.boundingBox())!; return Math.abs(b.x + b.width - (grip.x - 54)) }).toBeLessThan(10)
  expect(Math.abs((await editor.sheet.boundingBox())!.x - left)).toBeLessThan(1)
  await page.mouse.up()
  await page.getByLabel('Sheet width in pixels').fill('640')
  await page.keyboard.press('Enter')
  await editor.expectChart({ width: 640 })
})

test('one style on every chart, undone in one step', async ({ editor, page }) => {
  await editor.tool('Theme')
  await page.getByRole('button', { name: 'Journal' }).click()
  await page.keyboard.press('Escape')
  await editor.openPart('Fonts and colors')
  await page.getByRole('button', { name: 'Use on all charts' }).click()
  const backgrounds = async () => new Set((await editor.saved())?.charts.map((c) => c.style.background)).size
  await expect.poll(backgrounds).toBe(1)
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(backgrounds).toBeGreaterThan(1)
})

test('a deleted chart comes back with undo', async ({ editor, page }) => {
  await editor.charts.first().hover()
  await page.locator('.strip .more').first().click()
  await page.getByRole('menuitem', { name: 'Delete', exact: true }).click()
  await expect(editor.charts).toHaveCount(8)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(editor.charts).toHaveCount(9)
})

test('an axis end that would hide data is refused and explained', async ({ editor, page }) => {
  await editor.openPart('Vertical axis')
  await page.getByLabel('End at').fill('20')
  await expect(editor.panel.getByText('Not used, it would hide 26%')).toBeVisible()
  await page.getByLabel('End at').fill('40')
  await expect(editor.sheet.getByText('40%')).toBeVisible()
  await expect(editor.panel.locator('.error')).toHaveCount(0)
})

test('one panel per series', async ({ editor, page }) => {
  await editor.openPart('Lines and points')
  await page.getByRole('switch', { name: 'One panel per series' }).click()
  await editor.expectChart({ panels: true })
  await expect(editor.sheet.getByText('2017', { exact: true })).toHaveCount(4)
})

test('a chart that could mislead says so beside the sheet', async ({ editor, page }) => {
  await editor.newChart('Place\tBalance\nMadrid\t5\nParis\t-3\nRome\t4')
  await editor.tool('Type')
  await page.getByRole('button', { name: 'Donut' }).click()
  await page.keyboard.press('Escape')
  await page.locator('.desk').getByText('below zero and left out').click()
  await editor.panel.getByRole('button', { name: 'Use columns' }).click()
  await editor.expectChart({ type: 'column' })
})

test('the card sits beside the sheet, whatever its size', async ({ editor, page }) => {
  await editor.tool('Data')
  for (const size of ['Slide', 'Story', 'Article']) {
    await editor.tool('Size')
    await page.getByRole('button', { name: size }).click()
    await page.keyboard.press('Escape')
    await editor.openPart('Lines and points')
    // Wait for the slide to end, then compare where both are.
    await expect.poll(async () => {
      const sheet = (await editor.sheet.boundingBox())!, card = (await editor.panel.boundingBox())!
      const data = (await page.locator('.dock').boundingBox())!, close = (await page.getByRole('button', { name: 'Close data' }).boundingBox())!
      return sheet.x >= 0 && card.x >= sheet.x + sheet.width && card.x + card.width <= 1440 && card.y + card.height <= 900 && close.x + close.width <= data.x + data.width
    }).toBe(true)
  }
})

test('picking a part, or nothing, leaves the sheet where it is', async ({ editor, page }) => {
  const at = async () => (await editor.sheet.boundingBox())!.x
  const start = await at()
  await editor.sheet.locator('text', { hasText: /^Centre$/ }).click()
  await page.waitForTimeout(300)
  expect(await at()).toBe(start)
  await page.keyboard.press('Escape')
  await expect(editor.panel.getByRole('heading', { name: 'Settings' })).toBeVisible()
  expect(await at()).toBe(start)
  // A second Escape closes the card.
  await page.keyboard.press('Escape')
  await expect(editor.panel).toHaveCount(0)
})

test('a note stays under the pointer when the card is closed', async ({ editor, page }) => {
  await editor.openPart('Notes')
  await page.getByRole('button', { name: 'Add a note' }).click()
  await page.getByLabel('Note 1', { exact: true }).fill('New lanes open')
  await page.getByRole('button', { name: 'Close settings' }).click()
  await page.waitForTimeout(300)
  const note = editor.sheet.locator('[data-part^="note:"]')
  const box = (await note.boundingBox())!
  await page.mouse.move(box.x + 20, box.y + 8)
  await page.mouse.down()
  await page.mouse.move(box.x + 100, box.y + 60, { steps: 5 })
  await page.waitForTimeout(300)
  const now = (await note.boundingBox())!
  expect(Math.abs(now.x - box.x - 80)).toBeLessThan(3)
  await page.mouse.up()
  await expect(editor.panel.getByRole('heading', { name: 'Notes' })).toBeVisible()
})

test('all charts can be seen, filtered and opened', async ({ editor, page }) => {
  await page.getByRole('button', { name: 'All 9 charts' }).click()
  const all = page.getByRole('dialog', { name: 'Your charts' })
  await expect(all.locator('li')).toHaveCount(9)
  await all.getByLabel('Filter charts').fill('scatter')
  await expect(all.locator('li')).toHaveCount(1)
  await all.locator('li').getByRole('button').first().click()
  await expect(all).toHaveCount(0)
  await editor.expectChart({ type: 'scatter' })
  await expect(page.locator('.paper-svg')).toBeFocused()
})

test('search finds choices by their own names', async ({ page }) => {
  for (const [typed, found] of [['smooth', 'Line shape'], ['dashed', 'Harbour'], ['delete', 'Delete this chart'], ['phone', 'Put on a website'], ['square', 'Square']]) {
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type(typed)
    await expect(page.locator('[cmdk-item]', { hasText: found }).first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('[cmdk-root]')).toHaveCount(0)
  }
})

test('a look with a logo is saved as a theme and used on another chart', async ({ editor, page }) => {
  await editor.openPart('Logo')
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  await page.getByLabel('Logo file').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: pixel })
  await expect(editor.sheet.locator('image')).toHaveCount(1)
  await editor.tool('Theme')
  await page.getByLabel('Name for your theme').fill('House style')
  await page.keyboard.press('Enter')
  await editor.charts.nth(1).locator('.tile').click()
  await expect(editor.sheet.locator('image')).toHaveCount(0)
  await page.getByRole('button', { name: 'House style', exact: true }).click()
  await expect(editor.sheet.locator('image')).toHaveCount(1)
  await page.reload()
  await editor.tool('Theme')
  await expect(page.getByRole('button', { name: 'House style', exact: true })).toBeVisible()
})

test('one click on an empty title is enough to write it', async ({ editor, page }) => {
  await editor.newChart('Place\tValue\nMadrid\t5\nParis\t3')
  await expect(page.getByRole('textbox', { name: 'Edit title' })).toBeFocused()
  await page.keyboard.press('Escape')
  await editor.sheet.getByText('Add a title').click()
  await page.keyboard.type('Madrid leads')
  await page.keyboard.press('Enter')
  await editor.expectChart({ title: 'Madrid leads' })
})

test('a range is shaded, moved and removed', async ({ editor, page }) => {
  await editor.openPart('Lines and ranges')
  await page.getByRole('button', { name: 'Range', exact: true }).click()
  await page.getByLabel('Name of range 1').fill('Works')
  await page.getByRole('combobox', { name: 'End of range 1' }).click()
  await page.getByRole('option', { name: '2024' }).click()
  await editor.expectChart({ bands: [{ to: '2024', label: 'Works' }] })
  await editor.sheet.locator('text', { hasText: 'Works' }).click()
  await page.keyboard.press('Delete')
  await editor.expectChart({ bands: [] })
})

test('every chart type can be chosen and exported', async ({ editor, page }) => {
  await editor.newChart('Year\tNorth\tSouth\tEast\n2021\t5\t3\t8\n2022\t6\t4\t7\n2023\t9\t2\t6')
  await editor.tool('Type')
  const types = page.locator('.types button')
  const typesCount = 28
  await expect(types).toHaveCount(typesCount)
  for (let i = 0; i < typesCount; i++) {
    await types.nth(i).click()
    await expect(types.nth(i)).toHaveAttribute('aria-pressed', 'true')
    expect(await editor.sheet.locator('svg').innerHTML()).not.toMatch(/NaN|undefined|Infinity/)
  }
})

test('a new chart asks for its title, on the chart', async ({ editor, page }) => {
  await editor.newChart('City\tRent\nMadrid\t21\nParis\t31')
  await expect(page.getByRole('textbox', { name: 'Edit title' })).toBeFocused()
  await page.keyboard.type('Paris costs most')
  await page.keyboard.press('Enter')
  await editor.expectChart({ title: 'Paris costs most' })
})

test('color a word of the title where it is written, and take it back', async ({ editor, page }) => {
  await editor.sheet.locator('[data-part=title]').dblclick()
  // On a Mac, Home moves the caret in Chrome only.
  await page.locator('textarea.inline-edit').evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(0, 0))
  for (let i = 0; i < 'Cycling'.length; i++) await page.keyboard.press('Shift+ArrowRight')
  const bar = page.getByRole('toolbar', { name: 'Style Cycling' })
  await bar.getByRole('button', { name: /^Color/ }).nth(1).click()
  await bar.getByRole('button', { name: 'Bold Cycling' }).click()
  await page.keyboard.press('Enter')
  await expect(editor.sheet.locator('tspan', { hasText: /^Cycling$/ })).toHaveAttribute('font-weight', '700')
  await editor.panel.getByRole('button', { name: 'Remove the style of Cycling' }).click()
  await expect(editor.sheet.locator('tspan', { hasText: /^Cycling$/ })).toHaveCount(0)
})

test('mark an event on any date, and point a note at a value that it follows', async ({ editor, page }) => {
  await editor.openPart('Lines and ranges')
  await editor.panel.getByRole('button', { name: 'Event', exact: true }).click()
  await page.keyboard.type('New bridge')
  await editor.panel.getByLabel('Date of event 1').fill('2021-06-01')
  await expect(editor.sheet.locator('text', { hasText: 'New bridge' })).toBeVisible()
  await editor.panel.getByLabel('Date of event 1').fill('1990')
  await expect(editor.panel.getByText('Not shown. Type a date from 2017 to 2025')).toBeVisible()

  await editor.openPart('Notes')
  await editor.panel.getByRole('button', { name: 'Add a note' }).click()
  await page.keyboard.type('Best year')
  await editor.panel.getByRole('switch', { name: 'Arrow', exact: true }).click()
  await editor.panel.getByRole('combobox', { name: 'Points at' }).click()
  await page.getByRole('option', { name: '2025, Harbour' }).click()
  await editor.expectChart({ notes: [{ text: 'Best year', on: { row: '2025', col: 'Harbour' } }] })
  const tip = page.locator('.aim'), before = (await tip.boundingBox())!
  await tip.press('ArrowLeft')
  await editor.expectChart({ notes: [{ on: null }] })
  expect((await tip.boundingBox())!.x).toBeLessThan(before.x)
})

test('double-click a point to label it', async ({ editor }) => {
  const point = editor.sheet.locator('[data-part="series:Harbour"] circle[data-tip^="2021"]')
  await point.dblclick({ force: true })
  await editor.expectChart({ points: [{ row: '2021', col: 'Harbour', text: '' }] })
  await editor.openPart('Lines and points')
  await editor.panel.getByRole('textbox', { name: 'Label of Harbour, 2021' }).fill('Bridge opens')
  await expect(editor.sheet.locator('text', { hasText: 'Bridge opens' })).toBeVisible()
})

test('the type picker leaves the chart in view and follows to the next chart', async ({ editor, page }) => {
  await editor.tool('Type')
  await expect(page.locator('.types').getByRole('button', { name: 'Lines', exact: true })).toBeInViewport()
  const sheet = (await editor.sheet.boundingBox())!, card = (await editor.panel.boundingBox())!
  expect(card.x).toBeGreaterThanOrEqual(sheet.x + sheet.width)
  await editor.charts.nth(1).locator('.tile').click()
  await page.locator('.types').getByRole('button', { name: 'Lollipop', exact: true }).click()
  await editor.expectChart({ type: 'bar-lollipop' })
})

test('point a note at something with an arrow', async ({ editor, page }) => {
  await editor.openPart('Notes')
  await page.getByRole('button', { name: 'Add a note' }).click()
  await page.getByLabel('Note 1', { exact: true }).fill('A new lane opened')
  await page.getByRole('switch', { name: 'Arrow', exact: true }).click()
  const tip = page.getByRole('button', { name: /^Arrow tip/ }), from = (await tip.boundingBox())!
  await page.mouse.move(from.x + 12, from.y + 12)
  await page.mouse.down()
  await page.mouse.move(from.x + 72, from.y - 28, { steps: 4 })
  await page.mouse.up()
  const to = (await tip.boundingBox())!
  expect(Math.abs(to.x - from.x - 60) + Math.abs(to.y - from.y + 40)).toBeLessThan(4)
  await expect.poll(async () => (await editor.saved())?.charts[0].notes[0].to?.bend).toBe(true)
})

test('the sheet holds still while its corner is dragged', async ({ editor, page }) => {
  const before = (await editor.sheet.boundingBox())!, grip = (await page.locator('.grip.se').boundingBox())!
  await page.mouse.move(grip.x + 10, grip.y + 10)
  await page.mouse.down()
  await page.mouse.move(grip.x - 70, grip.y - 90, { steps: 5 })
  const held = (await editor.sheet.boundingBox())!
  expect(Math.abs(held.y - before.y)).toBeLessThan(1)
  expect(Math.abs(before.y + before.height - held.y - held.height - 100)).toBeLessThan(2)
  await page.mouse.up()
})

test('a deleted theme comes back with undo, and nothing else changes', async ({ editor, page }) => {
  await page.getByLabel('Sheet width in pixels').fill('700')
  await page.keyboard.press('Enter')
  await editor.tool('Theme')
  await page.getByLabel('Name for your theme').fill('Brand')
  await page.getByRole('button', { name: 'Save theme' }).click()
  await page.getByRole('button', { name: 'Delete theme Brand' }).click()
  await expect(page.getByRole('button', { name: 'Brand', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.keyboard.press('ControlOrMeta+z')
  await editor.tool('Theme')
  await expect(page.getByRole('button', { name: 'Brand', exact: true })).toBeVisible()
  await editor.expectChart({ width: 700 })
})

test('typing after one click on a cell replaces it', async ({ editor, page }) => {
  await editor.tool('Data')
  await page.locator('[data-cell="1-1"]').click()
  await page.keyboard.type('9')
  await expect(page.locator('[data-cell="1-1"]')).toHaveValue('9')
  await page.locator('[data-cell="1-1"]').click()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.type('5')
  await expect(page.locator('[data-cell="1-1"]')).toHaveValue('95')
})

test('draw a series behind the lines as columns and undo', async ({ editor, page }) => {
  await editor.sheet.locator('text', { hasText: /^Centre$/ }).click()
  await editor.panel.getByRole('radio', { name: 'Columns', exact: true }).click()
  const bars = editor.sheet.locator('[data-part="series:Centre"] rect')
  await expect(bars).toHaveCount(9)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(bars).toHaveCount(0)
})

test('find a control from the settings overview', async ({ editor, page }) => {
  await editor.overview()
  await expect(editor.panel.getByRole('heading', { name: 'Axes and numbers' })).toBeVisible()
  await editor.panel.getByRole('button', { name: 'Find a setting' }).click()
  await page.getByPlaceholder('Search').fill('line width')
  await page.keyboard.press('Enter')
  await expect(editor.panel.getByRole('heading', { name: 'Lines and points' })).toBeVisible()
  await expect(editor.panel.getByRole('slider', { name: 'Line width' })).toBeFocused()
})

test('create a map, switch to circles and reopen it', async ({editor, page}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('New chart').click()
  await button('Try a map').click()
  await expect(button('Region map')).toHaveAttribute('aria-pressed', 'true')
  await button('Create chart').click()
  await editor.expectChart({ type: 'region-map' })
  await editor.tool('Type')
  await button('Symbol map').click()
  await editor.expectChart({ type: 'symbol-map' })
  await page.reload()
  await expect(editor.sheet.locator('circle[data-tip]')).toHaveCount(15)
  const [file] = await Promise.all([page.waitForEvent('download'), editor.exportAs('Download SVG')])
  expect(file.suggestedFilename()).toMatch(/\.svg$/)
})

test('add a moving average to a series and undo', async ({ editor, page }) => {
  await editor.sheet.locator('text', { hasText: /^Centre$/ }).click()
  await editor.panel.getByLabel('Moving average for Centre').click()
  await page.getByRole('option', { name: '7 points' }).click()
  const average = editor.sheet.locator('[data-part="series:7-point average · Centre"] path')
  await expect(average.first()).toBeAttached()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(average).toHaveCount(0)
})
