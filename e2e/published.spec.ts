import { expect, test } from './fixtures'

const LONG = 'Entity,Year,Births,Deaths\nSpain,2020,341,493\nSpain,2021,337,450\nSpain,2022,329,464\nItaly,2020,404,740\nItaly,2021,400,709\nItaly,2022,393,715'

test('choose which numbers of a table to draw', async ({ editor, page }) => {
  await page.getByRole('button', { name: 'New chart' }).click()
  await page.getByLabel('Your data', { exact: true }).fill(LONG)
  await page.getByLabel('Numbers to draw').click()
  await page.getByRole('option', { name: 'Deaths' }).click()
  await page.getByRole('button', { name: 'Create chart' }).click()
  await editor.expectChart({ type: 'line', description: 'Deaths', table: [['Year', 'Spain', 'Italy'], ['2020', '493', '740'], ['2021', '450', '709'], ['2022', '464', '715']] })
})

test('a date that can be read in two ways is asked about', async ({ editor, page }) => {
  await editor.newChart('Date\tV\n1/1/2024\t1\n1/2/2024\t2\n1/3/2024\t3\n1/4/2024\t2')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Is it 2 January?' }).click()
  await page.getByRole('button', { name: 'Read as 2 January' }).click()
  await editor.expectChart({ table: [['Date', 'V'], ['2024-01-01', '1'], ['2024-01-02', '2'], ['2024-01-03', '3'], ['2024-01-04', '2']] })
})

test('a word takes the color of what it names, and follows the theme', async ({ editor, page }) => {
  await editor.newChart(LONG)
  await expect(page.getByLabel('Edit title')).toBeFocused()
  await page.keyboard.type('Italy shrinks')
  await page.keyboard.press('Enter')
  await editor.expectChart({ title: 'Italy shrinks' })
  const second = (await editor.saved())!.charts.find((c) => c.type === 'line')!.style.palette[1]
  await editor.openPart('Title')
  await page.getByLabel('Words to style').fill('Italy')
  await page.keyboard.press('Enter')
  await editor.expectChart({ words: [{ text: 'Italy', color: second }] })
  await editor.tool('Theme')
  await page.getByRole('button', { name: 'Harbour', exact: true }).click()
  await editor.expectChart({ words: [{ text: 'Italy', color: '#e0592a' }] })
})

test('a note stands clear of the words around it when it points at a value', async ({ editor, page }) => {
  await editor.newChart('Club\tPoints\nNorth\t82\nSouth\t81\nEast\t52\nWest\t30')
  await page.keyboard.press('Escape')
  await editor.openPart('Notes')
  await page.getByRole('button', { name: 'Add a note' }).click()
  await page.keyboard.type('One point ahead')
  await page.getByRole('combobox', { name: 'Points at' }).click()
  await page.getByRole('option', { name: 'North', exact: true }).click()
  await editor.expectChart({ notes: [{ on: { row: 'North' } }] })
  const touching = await editor.sheet.evaluate((el) => {
    const texts = [...el.querySelectorAll<SVGTextElement>('.paper-svg svg text')], note = texts.find((t) => t.textContent === 'One point ahead')!.getBoundingClientRect()
    return texts.filter((t) => t.textContent !== 'One point ahead').filter((t) => { const r = t.getBoundingClientRect(); return r.right > note.left && r.left < note.right && r.bottom > note.top + 3 && r.top < note.bottom - 3 }).map((t) => t.textContent)
  })
  expect(touching).toEqual([])
})
