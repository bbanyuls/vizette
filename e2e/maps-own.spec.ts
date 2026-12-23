import { expect, test } from './fixtures'

const square = (x: number, y: number, barrio: string) => ({ type: 'Feature', properties: { barrio, code: `B${x}${y}` }, geometry: { type: 'Polygon', coordinates: [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]] } })

test('a map from a file is drawn, survives a reload and can be deleted', async ({ editor, page }) => {
  await editor.newChart('Barrio\tVisits\nCentro\t30\nRetiro\t12')
  await page.keyboard.press('Escape')
  await editor.tool('Type')
  await editor.panel.getByRole('button', { name: 'Region map' }).click()
  await editor.openPart('Map settings')
  const file = { name: 'barrios.geojson', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [square(-3, 40, 'Centro'), square(-2, 40, 'Retiro'), square(-3, 41, 'Chamberí')] })) }
  await page.getByLabel('Map file').setInputFiles(file)
  await expect(editor.panel.getByText('2 of 2 rows found on the map')).toBeVisible()
  await expect(editor.sheet.locator('[data-part="series:Centro"]').first()).toBeVisible()
  await expect(editor.sheet.getByText('No data')).toBeVisible()
  await expect.poll(async () => (await editor.saved())?.charts[0].map.base).toContain('own:')
  await page.reload()
  await expect(editor.sheet.locator('[data-part="series:Centro"]').first()).toBeVisible()
  await editor.openPart('Map settings')
  await page.getByRole('button', { name: 'Delete map barrios' }).click()
  await editor.expectChart({ map: { base: 'auto' } })
})

test('municipalities load when needed, and zoom to what is chosen', async ({ editor, page }) => {
  await editor.newChart('Municipio\tPrecio\nMadrid\t4100\nGetafe\t2500\nToledo\t1500')
  await page.keyboard.press('Escape')
  await editor.tool('Type')
  await editor.panel.getByRole('button', { name: 'Region map' }).click()
  await editor.openPart('Map settings')
  await expect(editor.panel.getByText('3 of 3 rows found on the map')).toBeVisible()
  await page.getByRole('combobox', { name: 'Zoom to' }).click()
  await page.getByRole('option', { name: 'Toledo', exact: true }).click()
  await editor.expectChart({ map: { base: 'municipalities', focus: 'Toledo' } })
  await expect(editor.sheet.locator('[data-part="series:Toledo"]').first()).toBeVisible()
})
