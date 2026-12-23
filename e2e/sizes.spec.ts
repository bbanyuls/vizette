import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { expect, test } from './fixtures'

/** Width and height as a PNG states them. */
const size = (png: Uint8Array) => { const v = new DataView(png.buffer, png.byteOffset); return [v.getUint32(16), v.getUint32(20)] }

test('one chart is saved at the sizes of several places, and stays as it is', async ({ editor, page }) => {
  await page.getByRole('button', { name: 'Export' }).click()
  await page.getByRole('menuitem', { name: 'Sizes for posts and slides' }).click()
  const dialog = page.getByRole('dialog', { name: 'Sizes for posts and slides' })
  await dialog.getByRole('button', { name: /^LinkedIn link/ }).click()
  await dialog.getByRole('button', { name: /^Instagram story/ }).click()
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Download 4 PNGs' }).click()
  const files = unzipSync(readFileSync(await (await download).path()))
  expect(Object.fromEntries(Object.entries(files).map(([name, f]) => [name.replace(/.*district-/, ''), size(f)]))).toEqual({
    'linkedin-post.png': [1200, 1200], 'linkedin-link.png': [1200, 627], 'instagram-post.png': [1080, 1350], 'instagram-story.png': [1080, 1920],
  })
  await expect(dialog).toBeHidden()
  await expect(page.getByLabel('Undo')).toBeDisabled()
  expect(await editor.charts.count()).toBe(9)
})

test('sizes can be added as charts of their own, in one step to undo', async ({ editor, page }) => {
  await page.getByRole('button', { name: 'Export' }).click()
  await page.getByRole('menuitem', { name: 'Sizes for posts and slides' }).click()
  await page.getByRole('button', { name: 'Add as charts' }).click()
  await expect(editor.charts).toHaveCount(11)
  await editor.expectChart({ width: 1200, height: 1200 })
  await page.keyboard.press('ControlOrMeta+z')
  await expect(editor.charts).toHaveCount(9)
})

test('a chart can stand on a picture painted from its own lines, at the same sizes', async ({ editor, page }) => {
  const open = async () => { await page.getByRole('button', { name: 'Export' }).click(); await page.getByRole('menuitem', { name: 'Sizes for posts and slides' }).click() }
  const dialog = page.getByRole('dialog', { name: 'Sizes for posts and slides' }), behind = dialog.getByRole('group', { name: 'Background' })
  await open()
  await dialog.getByRole('button', { name: /^LinkedIn post/ }).click()
  await behind.getByRole('button', { name: /^Painted in/ }).nth(1).click()
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Download PNG' }).click()
  const png = readFileSync(await (await download).path())
  expect(size(png)).toEqual([1080, 1350])
  // The picture shows around the sheet, and the sheet keeps its own color.
  const [corner, sheet] = await page.evaluate(async (data) => {
    const img = new Image()
    img.src = `data:image/png;base64,${data}`
    await img.decode()
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!
    c.width = img.width; c.height = img.height; g.drawImage(img, 0, 0)
    return [[20, 20], [540, 115]].map(([x, y]) => [...g.getImageData(x, y, 1, 1).data])
  }, png.toString('base64'))
  expect(Math.max(...corner.slice(0, 3)) - Math.min(...corner.slice(0, 3))).toBeGreaterThan(40)
  expect(sheet).toEqual([255, 255, 255, 255])
  // The choice is there again the next time, and the chart itself did not change.
  await open()
  await expect(behind.getByRole('button', { name: /^Painted in/ }).nth(1)).toHaveAttribute('aria-pressed', 'true')
  await behind.getByRole('button', { name: 'No background' }).click()
  await expect(dialog.locator('canvas')).toHaveCount(0)
  await expect(page.getByLabel('Undo')).toBeDisabled()
  expect(await editor.charts.count()).toBe(9)
})
