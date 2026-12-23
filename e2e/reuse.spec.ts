import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { expect, test } from './fixtures'

const ASK = 'New data'

test('new data keeps the design, says what is missing and can be undone', async ({ editor, page }) => {
  await editor.tool('Data')
  await page.getByRole('button', { name: 'Replace data' }).click()
  const dialog = page.getByRole('dialog', { name: 'Replace data' })
  await dialog.getByLabel(ASK, { exact: true }).fill('Year\tWest\n2024\t9\n2025\t11')
  await expect(dialog.getByText('Not in the new data: Harbour.')).toBeVisible()
  await dialog.getByLabel(ASK, { exact: true }).fill('Year\tHARBOUR\tWest\n2024\t30\t9\n2025\t35\t11')
  await expect(dialog.getByText('Every name the design uses was found.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Replace data' }).click()
  await editor.expectChart({ highlight: ['HARBOUR'], title: 'Cycling took off in the Harbour district' })
  await page.keyboard.press('ControlOrMeta+z')
  await editor.expectChart({ highlight: ['Harbour'] })
})

test('one table becomes a shelf of charts, downloaded together', async ({ editor, page }) => {
  await editor.tool('Data')
  await page.getByRole('button', { name: 'Make a set' }).click()
  await expect(page.getByLabel('Title of each chart')).toHaveValue('Cycling took off in the {name} district')
  await page.getByLabel('Title of each chart').fill('Bikes')
  await page.getByRole('button', { name: 'Make 4 charts' }).click()
  await expect.poll(async () => (await editor.saved())?.charts.length).toBe(13)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Options for shelf Cycling took off in the Harbour district' }).click()
  await page.getByRole('menuitem', { name: 'Download as images' }).click()
  const files = unzipSync(await readFile(await (await download).path()))
  expect(Object.keys(files)).toEqual(['bikes.png', 'bikes-2.png', 'bikes-3.png', 'bikes-4.png'])
  for (const f of Object.values(files)) expect(Array.from(f.slice(1, 4))).toEqual([0x50, 0x4e, 0x47])
})

test('a saved template starts a new chart and can come back after deleting', async ({ editor, page }) => {
  await editor.openPart('Fonts and colors')
  await editor.panel.getByRole('button', { name: 'Save chart as template' }).click()
  await page.getByRole('button', { name: 'New chart' }).click()
  await page.getByLabel('Your data', { exact: true }).fill('Year\tEast\tHill\n2021\t4\t6\n2022\t8\t5')
  const kept = page.getByRole('button', { name: /^Template / })
  await page.getByRole('button', { name: /^Delete template / }).click()
  await expect(kept).toHaveCount(0)
  await page.getByRole('heading', { name: 'New chart' }).click()
  await page.keyboard.press('ControlOrMeta+z')
  await kept.click()
  await page.getByRole('button', { name: 'Create chart' }).click()
  await editor.expectChart({ title: '', type: 'line', table: [['Year', 'East', 'Hill'], ['2021', '4', '6'], ['2022', '8', '5']] })
})

test('review a linked CSV and retain the last good data after a schema change', async ({ editor, page }) => {
  await editor.newChart('Place,Visits\nNorth,12\nSouth,33')
  await page.keyboard.press('Escape')
  const url = 'https://data.example.org/visits.csv'
  let body = 'Place,Visits\nNorth,21\nWest,18'
  await page.route(url, route => route.fulfill({ contentType: 'text/csv', headers: { 'Access-Control-Allow-Origin': '*' }, body }))
  const open = async () => {
    await editor.tool('Data')
    await page.getByRole('button', { name: 'Replace data' }).click()
  }
  await open()
  await page.getByRole('radio', { name: 'Linked CSV' }).click()
  await page.getByLabel('Public CSV download link').fill(url)
  await page.getByText('Check for updates').click()
  await expect(page.getByText(/North · Visits.*12 → 21/)).toBeVisible()
  await expect(page.getByText('1 row added · 1 row removed')).toBeVisible()
  await editor.expectChart({ table: [['Place', 'Visits'], ['North', '12'], ['South', '33']] })
  await page.getByText('Apply update').click()
  const saved = { feed: { url }, table: [['Place', 'Visits'], ['North', '21'], ['West', '18']] }
  await editor.expectChart(saved)
  await page.reload()
  await open()
  body = 'Place,Sales\nNorth,60'
  await page.getByText('Check for updates').click()
  await expect(page.getByText(/Column names or order changed/)).toBeVisible()
  await expect(page.getByText('Apply update')).toBeDisabled()
  await editor.expectChart(saved)
  await page.getByText('Disconnect link').click()
  await expect.poll(async () => (await editor.saved())?.charts.find(c => c.feed)).toBeUndefined()
})
