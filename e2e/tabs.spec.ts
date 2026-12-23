import { Editor, expect, test } from './fixtures'

test('two open tabs keep each other\'s work, also through undo', async ({ editor, page, context }) => {
  const second = await context.newPage()
  await second.goto('/')
  const other = new Editor(second)
  await other.newChart('Place\tValue\nMadrid\t5\nParis\t3')
  await other.expectChart({ type: 'bar', table: [['Place', 'Value'], ['Madrid', '5'], ['Paris', '3']] })
  await second.close()

  await expect(editor.charts).toHaveCount(7)
  await editor.tool('Data')
  await page.locator('[data-cell="0-1"]').fill('Port')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(editor.charts).toHaveCount(7)
  await page.reload()
  await expect(editor.charts).toHaveCount(7)
})

test('a tab that was left alone does not write over another', async ({ editor, page, context }) => {
  await editor.newChart('Place\tValue\nMadrid\t5\nParis\t3')
  await editor.expectChart({ type: 'bar', highlight: [] })
  const second = await context.newPage()
  await second.goto('/')
  await expect(new Editor(second).charts).toHaveCount(7)
  await page.locator('.strip .more').first().click({ force: true })
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await expect(new Editor(second).charts).toHaveCount(6)
  await second.reload()
  await second.close()
  await page.reload()
  await expect(editor.charts).toHaveCount(6)
})
