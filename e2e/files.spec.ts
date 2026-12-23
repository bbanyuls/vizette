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

test('a workbook opens on its data and offers the other sheets', async ({ editor, page }, info) => {
  const file = info.outputPath('two.xlsx')
  const text = (value: string) => ({ value, type: String }), number = (value: number) => ({ value, type: Number })
  await writeXlsx([
    { sheet: 'Notes', data: [[text('Read me')], [text('Figures are provisional')]] },
    { sheet: 'Rents', data: [[text('City'), text('Rent')], [text('Madrid'), number(1.234)], [text('Paris'), number(950)]] },
    { sheet: 'Homes', data: [[text('City'), text('Homes')], [text('Madrid'), number(10)], [text('Paris'), number(20)]] },
  ] as never).toFile(file)
  await page.getByRole('button', { name: 'New chart' }).click()
  await page.getByLabel('Data file').setInputFiles(file)
  await expect(page.getByLabel('Your data', { exact: true })).toHaveValue(/Rent/)
  await page.getByRole('combobox', { name: 'Sheet to use' }).click()
  await page.getByRole('option', { name: 'Homes' }).click()
  await page.getByRole('button', { name: 'Create chart' }).click()
  await editor.expectChart({ table: [['City', 'Homes'], ['Madrid', '10'], ['Paris', '20']] })
})

test('percentages and currencies survive an Excel file', async ({ editor, page }, info) => {
  const file = info.outputPath('percent.xlsx')
  const text = (value: string) => ({ value, type: String }), number = (value: number, format: string) => ({ value, type: Number, format })
  await writeXlsx([[text('City'), text('Growth'), text('Rent')], [text('Madrid'), number(0.123, '0.00%'), number(900, '[$€-407]#,##0')], [text('Paris'), number(0.07, '0%'), number(1200, '#,##0 "€"')]] as never).toFile(file)
  await page.getByRole('button', { name: 'New chart' }).click()
  await page.getByLabel('Data file').setInputFiles(file)
  await page.getByRole('button', { name: 'Create chart' }).click()
  await editor.expectChart({ table: [['City', 'Growth', 'Rent'], ['Madrid', '12.3%', '€900'], ['Paris', '7%', '€1200']] })
})

test('a CSV in an older encoding keeps its accents', async ({ page }) => {
  await page.getByRole('button', { name: 'New chart' }).click()
  await page.getByLabel('Data file').setInputFiles({ name: 'old.csv', mimeType: 'text/csv', buffer: Buffer.from('Ciudad;Casas\nMálaga;12\nLogroño;9', 'latin1') })
  await expect(page.getByLabel('Your data', { exact: true })).toHaveValue(/Málaga[^]*Logroño/)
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
  // One pointer event can reach the frame before it is ready, so keep moving as a person would.
  await expect(async () => {
    await article.mouse.move(0, 0)
    await frame.locator('.w:visible [data-tip]').last().hover()
    await expect(frame.locator('#t')).toContainText('%', { timeout: 300 })
  }).toPass({ timeout: 5000 })
  await article.setViewportSize({ width: 390, height: 700 })
  await expect(frame.locator('.w340')).toBeVisible()
  // A finger that is lifted leaves the value on the screen.
  const touch = (type: string) => frame.locator('.w340 [data-tip]').last().evaluate((el, type) => { const b = el.getBoundingClientRect(); (type === 'pointerleave' ? document : el).dispatchEvent(new PointerEvent(type, { bubbles: type !== 'pointerleave', pointerType: 'touch', clientX: b.x + b.width / 2, clientY: b.y + b.height / 2 })) }, type)
  await touch('pointerdown')
  await touch('pointerup')
  await touch('pointerleave')
  await expect(frame.locator('#t')).toContainText('%')
  expect(outside).toEqual([])
})

test('a backup brings back what is missing and nothing twice', async ({ editor, page }, info) => {
  await page.getByRole('button', { name: 'Vizette menu' }).click()
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Download a backup' }).click()])
  const path = info.outputPath('backup.json')
  await file.saveAs(path)
  await editor.charts.first().hover()
  await page.locator('.strip .more').first().click()
  await page.getByRole('menuitem', { name: 'Delete', exact: true }).click()
  await expect(editor.charts).toHaveCount(8)
  await page.getByLabel('Backup file').setInputFiles(path)
  await expect(editor.charts).toHaveCount(9)
  await page.getByLabel('Backup file').setInputFiles(path)
  await expect(page.locator('.toast')).toHaveText('Those charts are already here')
  await expect(editor.charts).toHaveCount(9)
  const other = info.outputPath('other.json')
  await writeFile(other, '{"hello":1}')
  await page.getByLabel('Backup file').setInputFiles(other)
  await expect(page.locator('.toast')).toHaveText('That file is not a Vizette backup')
})

test('units and missing headers are understood when pasting', async ({ editor }) => {
  await editor.newChart('Madrid\t12%\nParis\t30%\nRome\t9%')
  await editor.expectChart({ format: { suffix: '%' }, table: [['', 'Value'], ['Madrid', '12%'], ['Paris', '30%'], ['Rome', '9%']] })
  await expect(editor.sheet.getByText('30%')).toBeVisible()
})

test('the first picture holds every word, also with letters from two fonts', async ({ editor, page }) => {
  await editor.newChart('İl\tOran\nİstanbul\t15.7\nAnkara\t5.8\nİzmir\t4.5\nŞanlıurfa\t2.2')
  await page.keyboard.press('Escape')
  // Black dots in the picture: only words are that dark.
  const ink = async () => {
    const wait = page.waitForEvent('download')
    await editor.exportAs('Download PNG')
    const data = (await readFile(await (await wait).path())).toString('base64')
    return page.evaluate(async (src) => {
      const img = new Image()
      img.src = 'data:image/png;base64,' + src
      await img.decode()
      const c = document.createElement('canvas'), g = c.getContext('2d')!
      c.width = img.width; c.height = img.height
      g.drawImage(img, 0, 0)
      const d = g.getImageData(0, 0, c.width, c.height).data
      let n = 0
      for (let i = 0; i < d.length; i += 4) if (d[i] < 60 && d[i + 1] < 60 && d[i + 2] < 60) n++
      return { n, size: [img.width, img.height] }
    }, data)
  }
  const first = await ink()
  expect(first.size).toEqual([1440, 920])
  expect(first.n).toBeGreaterThan(2000)
  expect(await ink()).toEqual(first)
})

test('readers search, sort and page through only the public data', async ({ editor, page }) => {
  const rows = Array.from({ length: 28 }, (_, i) => `Site ${i + 1}\t${i === 0 ? '1.2 million' : 800000 + i}\tprivate-note`)
  await editor.newChart(['Name\tVisitors\tMemo', ...rows].join('\n'))
  await page.keyboard.press('Escape')
  await editor.exportAs('Put on a website')
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByText('Download page', { exact: true }).click()])
  expect(await readFile(await file.path(), 'utf8')).not.toContain('private-note')
  const preview = await page.context().newPage()
  await preview.setViewportSize({ width: 390, height: 700 })
  await preview.setContent(await readFile(await file.path(), 'utf8'))
  await preview.getByRole('button', { name: 'Show data' }).focus()
  await preview.keyboard.press('Shift+Tab')
  await expect(preview.locator('#graphic')).toBeFocused()
  await expect(preview.locator('#t')).toBeVisible()
  const first = await preview.locator('#announcement').textContent()
  await preview.keyboard.press('ArrowRight')
  await expect(preview.locator('#announcement')).not.toHaveText(first!)
  await preview.keyboard.press('Home')
  await expect(preview.locator('#announcement')).toHaveText(first!)
  await preview.keyboard.press('Escape')
  await expect(preview.locator('#t')).toBeHidden()
  await preview.getByRole('button', { name: 'Show data' }).click()
  await expect(preview.locator('output')).toHaveText('1–25 of 28')
  await preview.getByRole('button', { name: 'Next page' }).click()
  await expect(preview.locator('output')).toHaveText('26–28 of 28')
  await preview.getByRole('button', { name: 'Visitors' }).click()
  await expect(preview.locator('tbody td').first()).toHaveText('800001')
  await preview.getByRole('searchbox').fill('Site 28')
  await expect(preview.locator('tbody tr')).toHaveCount(1)
  await preview.getByRole('searchbox').press('Escape')
  await expect(preview.locator('.w:visible')).toHaveCount(1)
  await preview.close()
  await page.bringToFront()
  await page.getByRole('button', { name: 'Copy embed code' }).click()
  await expect(page.locator('.toast')).toHaveText('Embed code copied')
  expect(await page.evaluate(() => navigator.clipboard.readText())).not.toContain('private-note')
})

test('review range bounds and restore a separate measure before creating a chart', async ({ editor, page }) => {
  await page.getByRole('button', { name: 'New chart' }).click()
  await page.getByLabel('Your data', { exact: true }).fill('Year,Revenue,Lower,Upper,Forecast\n2023,10,9,11,13\n2024,13,12,14,15\n2025,15,14,16,19')
  await page.locator('.options').getByText('Lines').click()
  await expect(page.getByText('Range · Lower to Upper')).toBeVisible()
  await page.getByLabel('Include Forecast').check()
  await expect(page.getByText('Drawn · Revenue, Forecast')).toBeVisible()
  await page.getByRole('button', { name: 'Create chart' }).click()
  await editor.expectChart({ series: { Forecast: { hidden: false } } })
})

test('import flags unmatched map rows', async ({ page }) => {
  await page.getByRole('button', { name: 'New chart' }).click()
  await page.getByLabel('Your data', { exact: true }).fill('State,Visits\nCA,100\nTX,150\nNY,200\nXYZ,22')
  await page.locator('.options').getByText(/region map/i).click()
  await expect(page.getByText(/3 of 4 places matched/)).toBeVisible()
  await expect(page.getByText(/Unmatched or repeated · XYZ/)).toBeVisible()
})

test('recoloring a muted line reveals it on the chart and in the SVG', async ({ editor, page }) => {
  const centre = editor.sheet.locator('[data-part="series:Centre"] path[stroke]').first()
  const grey = await centre.getAttribute('stroke')
  await editor.sheet.locator('text', { hasText: /^Centre$/ }).click()
  await page.getByRole('toolbar', { name: 'Tools for what is picked' }).getByRole('button', { name: /^Color,/ }).click()
  await page.getByLabel('Hex color').fill('#d31313')
  await editor.expectChart({ series: { Centre: { color: '#d31313' } } })
  await expect(centre).toHaveAttribute('stroke', '#d31313', { timeout: 1500 })
  await page.keyboard.press('Escape')
  await editor.expectChart({ highlight: ['Harbour', 'Centre'] })
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(centre).toHaveAttribute('stroke', grey!)
  await editor.expectChart({ highlight: ['Harbour'] })
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await editor.expectChart({ highlight: ['Harbour', 'Centre'] })
  await page.reload()
  await expect(centre).toHaveAttribute('stroke', '#d31313')
  const [file] = await Promise.all([page.waitForEvent('download'), editor.exportAs('Download SVG')])
  expect(await readFile(await file.path(), 'utf8')).toContain('stroke="#d31313"')
})
