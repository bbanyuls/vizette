import { readFile, writeFile } from 'node:fs/promises'
import writeXlsx from 'write-excel-file/node'
import { expect, test } from './fixtures'

const pasted = 'Ciudad\tPoblación\nMadrid\t3.332.035\nBarcelona\t1.655.956\nSevilla\t681.998'

test('pasted European numbers keep their format', async ({ editor }) => {
  await editor.newChart(pasted)
  await editor.expectChart({ type: 'bar', format: { locale: 'es-ES' } })
  await expect(editor.sheet.getByText('3.332.035')).toBeVisible()
})

test('Excel files open past a title row', async ({ editor, page }, info) => {
  const file = info.outputPath('rents.xlsx')
  const row = (...v: (string | number)[]) => v.map((value) => ({ value, type: typeof value === 'number' ? Number : String }))
  await writeXlsx([[{ value: 'Rents' }], row('District', '2015', '2025'), row('Centro', 12.5, 21.75), row('Usera', 8.25, 14)] as never).toFile(file)
  await page.getByRole('button', { name: 'New chart' }).click()
  await page.getByLabel('Data file').setInputFiles(file)
  await page.locator('.options').getByText('Columns').click()
  await page.getByRole('button', { name: 'Create chart' }).click()
  await editor.expectChart({ type: 'column', table: [['District', '2015', '2025'], ['Centro', '12.5', '21.75'], ['Usera', '8.25', '14']] })
})

test('images, data and pages are exported', async ({ editor, page }, info) => {
  for (const [name, ext, least] of [['Download PNG', 'png', 20_000], ['Download SVG', 'svg', 20_000], ['Download CSV', 'csv', 50]] as const) {
    const [file] = await Promise.all([page.waitForEvent('download'), editor.exportAs(name)])
    expect(file.suggestedFilename()).toBe(`cycling-took-off-in-the-harbour-district.${ext}`)
    const path = info.outputPath(`chart.${ext}`)
    await file.saveAs(path)
    expect((await readFile(path)).length).toBeGreaterThan(least)
  }
})

test('an embed works on another page, on desktop and phone', async ({ editor, page, context }) => {
  await editor.exportAs('Put on a website')
  await page.getByRole('button', { name: 'Copy embed code' }).click()
  await expect(page.locator('.toast')).toHaveText('Embed code copied')
  const code = await page.evaluate(() => navigator.clipboard.readText())

  const article = await context.newPage()
  const outside: string[] = []
  article.on('request', (r) => { if (r.url().startsWith('http') && !r.url().includes('/article')) outside.push(r.url()) })
  await article.route('**/article', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta name=viewport content="width=device-width"><link rel=icon href="data:,">${code}` }))
  await article.goto('/article')
  const frame = article.frameLocator('iframe')
  await expect(frame.locator('.w:visible')).toHaveCount(1)
  await frame.locator('.w:visible [data-tip]').last().hover()
  await expect(frame.locator('#t')).toContainText('%')
  await article.setViewportSize({ width: 390, height: 700 })
  await expect(frame.locator('.w360')).toBeVisible()
  expect(outside).toEqual([])
})

test('a backup restores next to existing charts', async ({ editor, page }, info) => {
  await page.getByText('Saved in this browser').click()
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Download a backup' }).click()])
  const path = info.outputPath('backup.json')
  await file.saveAs(path)
  await page.getByLabel('Backup file').setInputFiles(path)
  await expect(editor.charts).toHaveCount(12)
  const other = info.outputPath('other.json')
  await writeFile(other, '{"hello":1}')
  await page.getByLabel('Backup file').setInputFiles(other)
  await expect(page.locator('.toast')).toHaveText('That file is not a DataHandle backup')
})

test('units and missing headers are understood when pasting', async ({ editor }) => {
  await editor.newChart('Madrid\t12%\nParis\t30%\nRome\t9%')
  await editor.expectChart({ format: { suffix: '%' }, table: [['', 'Value'], ['Madrid', '12%'], ['Paris', '30%'], ['Rome', '9%']] })
  await expect(editor.sheet.getByText('30%')).toBeVisible()
})
