import { expect, test } from './fixtures'

test('resting on a type or a theme shows it, and leaving brings the chart back', async ({ editor, page }) => {
  await editor.tool('Type')
  const title = page.locator('.paper-svg'), before = await title.innerHTML()
  await editor.panel.getByRole('button', { name: 'Heatmap', exact: true }).hover()
  await expect.poll(() => title.innerHTML()).not.toBe(before)
  await page.mouse.move(5, 300)
  await expect.poll(() => title.innerHTML()).toBe(before)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
})

test('holding B shows the chart as it was opened', async ({ editor, page }) => {
  const compare = page.getByRole('button', { name: 'Hold to see the chart as you opened it' })
  await expect(compare).toBeDisabled()
  await editor.tool('Type')
  await editor.panel.getByRole('button', { name: 'Heatmap', exact: true }).click()
  await editor.expectChart({ type: 'heatmap' })
  await page.keyboard.down('b')
  await expect(page.getByText('As you opened it', { exact: true })).toBeVisible()
  await expect(editor.sheet.locator('[data-part="legend"], path[fill=none]').first()).toBeVisible()
  await page.keyboard.up('b')
  await expect(page.getByText('As you opened it', { exact: true })).toBeHidden()
  await editor.expectChart({ type: 'heatmap' })
})

test('a value inside a series can be picked, labelled and left again', async ({ editor, page }) => {
  const at = async () => { const b = (await editor.sheet.locator('circle[data-tip^="2022"][data-tip*="Harbour"]').boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const }
  await page.mouse.click(...(await at()))
  const near = page.getByRole('toolbar', { name: 'Tools for what is picked' })
  await expect(near).toContainText('Harbour')
  await page.waitForTimeout(400)
  await page.mouse.click(...(await at()))
  await expect(near).toContainText('2022')
  await near.getByRole('button', { name: 'Label this value' }).click()
  await editor.expectChart({ points: [{ row: '2022', col: 'Harbour', text: '' }] })
  await near.getByRole('button', { name: 'Add a note here' }).click()
  await page.keyboard.type('The bridge opened')
  await page.keyboard.press('Tab')
  await expect.poll(async () => (await editor.saved())!.charts[0].notes[0]?.text).toBe('The bridge opened')
  // No line of the chart runs through the words, wherever they found room.
  const crossed = await editor.sheet.locator('svg').first().evaluate((svg) => {
    const words = [...svg.querySelectorAll('text')].find((t) => t.textContent === 'The bridge opened')!.getBoundingClientRect()
    const lines = [...svg.querySelectorAll<SVGPathElement>('path[fill=none]')].filter((p) => !p.closest('[data-part^="note:"]'))
    return { lines: lines.length, through: lines.filter((p) => Array.from({ length: 400 }, (_, i) => p.getPointAtLength((p.getTotalLength() * i) / 399).matrixTransform(p.getScreenCTM()!)).some((q) => q.x > words.left && q.x < words.right && q.y > words.top && q.y < words.bottom)).length }
  })
  expect(crossed.lines).toBeGreaterThanOrEqual(4)
  expect(crossed.through).toBe(0)
  await page.keyboard.press('Escape')
  await page.mouse.click(...(await at()))
  await near.getByRole('button', { name: 'Hide' }).waitFor()
  await near.getByRole('button', { name: 'Hide' }).click()
  await editor.expectChart({ series: { Harbour: { hidden: true } } })
})

test('dragging a number changes it and a click still opens it', async ({ editor, page }) => {
  await editor.openPart('Fonts and colors')
  const size = editor.panel.getByLabel('Text size value'), b = (await size.boundingBox())!, was = Number(await size.inputValue())
  await page.mouse.move(b.x + 10, b.y + 10)
  await page.mouse.down()
  await page.mouse.move(b.x + 60, b.y + 10, { steps: 6 })
  await page.mouse.up()
  expect(Number(await size.inputValue())).toBeGreaterThan(was)
  await page.keyboard.press('Meta+z')
  await expect(size).toHaveValue(String(was))
  await size.click()
  await expect(size).toBeFocused()
})

test('what the data says becomes a title and a note', async ({ editor }) => {
  await editor.openPart('Suggestions')
  await editor.panel.locator('.check', { hasText: 'Harbour overtook Centre in 2022' }).getByRole('button', { name: 'Add a note' }).click()
  await editor.expectChart({ notes: [{ text: 'Ahead of Centre', on: { row: '2022', col: 'Harbour' } }] })
  await editor.openPart('Title')
  await editor.panel.locator('.check', { hasText: 'Harbour grew the most, from 5% to 26%' }).getByRole('button').click()
  await editor.expectChart({ title: 'Harbour grew the most, from 5% to 26%' })
})

test('a calculated column follows its source and can be deleted', async ({ editor, page }) => {
  await editor.tool('Data')
  await page.getByRole('button', { name: 'Calculate' }).click()
  await page.getByRole('button', { name: 'Add column', exact: true }).click()
  const cell = page.getByLabel('2018, Harbour, % change')
  await expect(cell).toHaveValue('20%')
  await expect(cell).not.toBeEditable()
  await page.getByLabel('2018, Harbour', { exact: true }).fill('10')
  await expect(cell).toHaveValue('100%')
  await page.getByRole('button', { name: 'Delete column Harbour, % change' }).click()
  await editor.expectChart({ calcs: [] })
  await expect(cell).toHaveCount(0)
})

test('where lines cross, the picked line keeps its own points', async ({ editor, page }) => {
  await editor.newChart('Year\tSpain\tFrance\n2019\t1\t3\n2020\t-11\t-10.9\n2021\t6\t4')
  await page.getByLabel('Edit title').waitFor()
  await page.keyboard.press('Escape')
  for (const name of ['Spain', 'France']) {
    const own = editor.sheet.locator(`circle[data-tip^="2021"][data-tip*="${name}"]`), low = editor.sheet.locator(`circle[data-tip^="2020"][data-tip*="${name}"]`)
    const at = async (c: typeof own) => { const b = (await c.boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const }
    await page.mouse.click(...(await at(own)))
    const tools = page.getByRole('toolbar', { name: 'Tools for what is picked' })
    await expect(tools).toContainText(name)
    await page.waitForTimeout(400)
    await page.mouse.click(...(await at(low)))
    await expect(tools).toContainText(`${name}2020`)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    // The sheet slides back to the middle before it is measured again.
    await expect(tools).toBeHidden()
    await page.waitForTimeout(400)
  }
})

test('an empty title is typed where it will stand', async ({ editor, page }) => {
  await editor.newChart('City\tRent\nMadrid\t1200\nSoria\t500')
  const field = page.getByLabel('Edit title')
  await field.waitFor()
  await page.waitForTimeout(300)
  const before = (await field.boundingBox())!
  await field.fill('Rents')
  await page.keyboard.press('Enter')
  const after = (await editor.sheet.locator('[data-part="title"] text').first().boundingBox())!
  expect(Math.abs(before.y + before.height / 2 - (after.y + after.height / 2))).toBeLessThan(8)
})

test('a paste that cannot be read names the cell, and single answers are counted', async ({ page }) => {
  await page.goto('/app/')
  await page.getByRole('button', { name: 'New chart' }).first().click()
  const data = page.getByLabel('Your data', { exact: true }), window = page.getByRole('dialog')
  await data.fill("Name\tHeight\nAna\t5'11\nBen\t6'2")
  await expect(window).toContainText("“5'11” under Height is not a number we can read")
  await data.fill('Timestamp\tHow do you travel?\tAge\n' + ['Bus', 'Car', 'Bus', 'Bike', 'Bus', 'Car'].map((a, i) => `2024-05-0${i + 1} 10:00\t${a}\t${20 + i}`).join('\n'))
  await expect(window).toContainText('3 rows, 1 column. Answers are counted')
  await expect(page.getByLabel('Question to draw')).toContainText('How do you travel?')
})

test('a point in a small panel speaks for its own panel only', async ({ editor, page }) => {
  await editor.newChart('Year\tHotels (€)\tFlights (h)\tVisits (km)\n2021\t5\t900\t7\n2022\t6\t800\t9\n2023\t8\t700\t4')
  await page.getByLabel('Edit title').waitFor()
  await page.keyboard.press('Escape')
  await editor.sheet.locator('circle[data-tip^="2022"][data-tip*="Hotels"]').hover()
  await expect(page.locator('.tip')).toContainText('Hotels')
  await expect(page.locator('.tip')).not.toContainText('Flights')
})

test('numbers that can be read two ways are asked about before the chart is made', async ({ editor, page }) => {
  await page.goto('/app/')
  await page.getByRole('button', { name: 'New chart' }).first().click()
  await page.getByLabel('Your data', { exact: true }).fill('Provincia\tViviendas\nSoria\t12.450\nTeruel\t15.210')
  await page.getByLabel('How to read 12.450').click()
  await page.getByRole('option', { name: '12,450, in thousands' }).click()
  await page.getByRole('button', { name: 'Create chart' }).click()
  await editor.expectChart({ mark: ',' })
  await expect(editor.sheet).toContainText('15,210')
})

test('a suggested title is taken again for every chart of a set', async ({ editor, page }) => {
  await editor.newChart('Year\tLeeds\tYork\tHull\n2020\t10\t12\t18\n2021\t12\t15\t17\n2022\t18\t14\t15\n2023\t29\t14\t11')
  await page.getByLabel('Edit title').waitFor()
  await page.keyboard.press('Escape')
  await editor.openPart('Title')
  await page.getByText('Leeds grew the most, from 10 to 29').locator('..').getByRole('button', { name: 'Use as title' }).click()
  await page.keyboard.press('Meta+k')
  await page.keyboard.type('Make a set')
  await page.keyboard.press('Enter')
  const window = page.getByRole('dialog', { name: 'Make a set' })
  await expect(window.getByLabel('Title of each chart')).toHaveValue('{headline}')
  await expect(window).toContainText('Hull fell from 18 to 11')
})

test('coloring a line leaves the others alone when only a hidden line is emphasized', async ({ editor, page }) => {
  await editor.sheet.locator('text', { hasText: /^Centre$/ }).click()
  await editor.panel.getByRole('button', { name: 'Hide Harbour' }).click()
  const north = editor.sheet.locator('[data-part="series:North"] path[stroke]').first()
  const before = await north.getAttribute('stroke')
  await editor.panel.locator('.one .color').click()
  await page.getByLabel('Hex color').fill('#d31313')
  await editor.expectChart({ series: { Centre: { color: '#d31313' } } })
  expect(await north.getAttribute('stroke')).toBe(before)
})

test('recoloring a muted map pin shows the chosen color immediately', async ({ editor, page }) => {
  await editor.newChart('City,Kind\nMadrid,Office\nParis,Shop\nRome,Shop')
  await page.keyboard.press('Escape')
  await editor.sheet.locator('[data-part="series:Rome"]').first().click()
  await editor.panel.getByRole('switch', { name: 'Emphasize Rome' }).click()
  await editor.panel.locator('.series [aria-label^="Color for Paris"]').click()
  await page.getByLabel('Hex color').fill('#d31313')
  await expect(editor.sheet.locator('[data-part="series:Paris"] [fill="#d31313"]').first()).toBeVisible({ timeout: 1500 })
})

test('direct paste counts survey responses just like New chart', async ({ editor, page }) => {
  await page.evaluate(() => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', 'Respondent ID,Travel\n1,Bus\n2,Car\n3,Bus\n4,Bike\n5,Bus\n6,Car')
    // Firefox drops the supplied DataTransfer in a synthetic ClipboardEvent.
    window.dispatchEvent(Object.assign(new Event('paste'), { clipboardData }))
  })
  await expect(editor.sheet.getByText('Bus', { exact: true })).toBeVisible({ timeout: 1500 })
  await editor.expectChart({ table: [['Travel', 'Answers'], ['Bus', '3'], ['Car', '2'], ['Bike', '1']] })
})
