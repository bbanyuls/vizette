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
