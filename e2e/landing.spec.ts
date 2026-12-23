import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// A toolbar that still moves makes Playwright scroll it to an edge, which takes the row to another chart.
test.use({ contextOptions: { reducedMotion: 'reduce' } })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.locator('#hero [data-on] .sheet svg').first().waitFor()
})

test('a chart changed on the landing page goes on in the editor', async ({ page }) => {
  await page.locator('#hero [data-part="series:North"] text').first().click()
  await expect(page.getByRole('toolbar')).toContainText('North')
  await page.getByRole('button', { name: 'Color orange' }).click()
  await expect(page.locator('#hero [data-part="series:North"] path').first()).toHaveAttribute('stroke', '#f0703a')
  await page.locator('#hero [data-on] [data-part=title]').click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.type('North catches up')
  await page.getByRole('button', { name: 'Continue in the editor' }).click()
  await expect(page).toHaveURL(/\/app\/$/)
  await expect(page.locator('.paper')).toContainText('North catches up')
  await expect(page.locator('.strip li')).toHaveCount(10)
  await page.reload()
  await expect(page.locator('.paper')).toContainText('North catches up')
  await expect(page.locator('.strip li')).toHaveCount(10)
})

test('another chart on the desk comes to the middle and changes on its own', async ({ page }) => {
  const middle = page.locator('#hero li[data-on]')
  await page.getByRole('button', { name: 'Chart after' }).click()
  await expect(middle).toContainText('Lisbon climbed')
  await page.getByRole('button', { name: 'Heatmap' }).click()
  await page.locator('.dock').getByRole('button', { name: 'Paper' }).click()
  await expect(middle.locator('.sheet')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await page.getByRole('button', { name: 'Chart before' }).click()
  await expect(middle).toContainText('Cycling took off')
  // The sizes further down show the chart that was changed.
  await page.locator('#sizes').scrollIntoViewIfNeeded()
  await expect(page.locator('#sizes')).toContainText('Lisbon climbed')
})

test('starting over removes the discarded title from the export', async ({ page }) => {
  await page.locator('#hero li[data-on] [data-part=title]').click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.type('Discard this headline')
  await page.keyboard.press('Escape')
  const sizes = page.locator('#sizes')
  await sizes.scrollIntoViewIfNeeded()
  await expect(sizes).toContainText('Discard this headline')
  await page.reload()
  await sizes.scrollIntoViewIfNeeded()
  await expect(sizes).toContainText('Discard this headline')
  await page.getByRole('button', { name: 'Start over' }).click()
  await expect(sizes).toContainText('Cycling took off')
  await expect(sizes).not.toContainText('Discard this headline')
})

test('shortening a window keeps the chart and its export controls apart', async ({ page }) => {
  const stage = page.locator('#sizes .stage')
  await stage.scrollIntoViewIfNeeded()
  await stage.locator('.sheet svg').first().waitFor()
  await page.setViewportSize({ width: 1440, height: 720 })
  await expect.poll(() => stage.evaluate((el) => el.querySelector('.pulled')!.getBoundingClientRect().bottom <= el.querySelector('.dock')!.getBoundingClientRect().top)).toBe(true)
  await expect(page.locator('#hero [data-on] .sheet')).toHaveCSS('height', '320px')
})

test('the parts of the chart are reached and changed from the keyboard', async ({ page }) => {
  const middle = page.locator('#hero li[data-on]')
  await page.getByRole('link', { name: 'Open the editor' }).first().focus()
  for (let i = 0; i < 3 && !(await middle.locator('.sheet').evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab')
  await page.keyboard.press('Escape')
  for (const name of ['title', 'description', 'source']) { await page.keyboard.press('ArrowRight'); await expect(middle.getByRole('status')).toHaveText(name) }
  await page.keyboard.press('Enter')
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.type('City office')
  await expect(middle).toContainText('Source: City office')
  await page.keyboard.press('Escape')
  await expect(middle.locator('.sheet')).toBeFocused()
  // Going on with Tab stays with this chart.
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
  await expect(middle).toContainText('City office')
})

test('typing goes on when a title needs another line, on a phone too', async ({ page }) => {
  const long = 'Bikes are back in town and nobody saw it coming, not even the people who ride them every day of the week'
  for (const width of [390, 1600]) {
    await page.setViewportSize({ width, height: 900 })
    await page.keyboard.press('Escape')
    await page.locator('#hero li[data-on] [data-part=title]').click()
    // The colored word keeps its color while the title is on two lines.
    if (width === 390) await expect(page.locator('.echo span')).toHaveText('Harbour')
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.type(long)
    await expect(page.getByLabel('Title', { exact: true })).toBeFocused()
    await expect(page.getByLabel('Title', { exact: true })).toHaveValue(long)
  }
})

test('a click in the title puts the caret between the letters', async ({ page }) => {
  const title = page.locator('#hero li[data-on] [data-part=title] text').first(), box = (await title.boundingBox())!
  await page.mouse.click(box.x + box.width - 1, box.y + box.height / 2)
  await page.keyboard.type('s')
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Cycling took off in the Harbour districts')
  await page.keyboard.press('Escape')
  await page.mouse.click(box.x + 4, box.y + box.height / 2)
  await page.keyboard.type('Bi')
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('BiCycling took off in the Harbour districts')
})

test('the tools stay where they are while the type changes', async ({ page }) => {
  const table = page.locator('.dock').getByRole('button', { name: 'Table' }), at = (await table.boundingBox())!.x
  for (const name of ['Columns', 'Heatmap', 'Ranking']) { await page.locator('.dock').getByRole('button', { name }).click(); expect((await table.boundingBox())!.x).toBe(at) }
})

test('the tools beside a part hide no data and no words', async ({ page }) => {
  const sheet = page.locator('#hero li[data-on] .sheet')
  for (const type of ['Lines', 'Columns', 'Ranking', 'Slope', 'Heatmap', 'Table']) {
    await page.locator('.dock').getByRole('button', { name: type }).click()
    await sheet.focus()
    const parts = await sheet.evaluate((s) => new Set([...s.querySelectorAll('[data-live]')].map((e) => e.getAttribute('data-part'))).size)
    for (let i = 0; i < parts; i++) {
      await page.keyboard.press('ArrowRight')
      expect(await sheet.evaluate((s) => {
        const tools = s.querySelector('.near')?.getBoundingClientRect(), name = s.querySelector('.said')!.textContent!
        if (!tools || ['title', 'description', 'source'].includes(name)) return []
        return [...s.querySelectorAll('[data-part^="series:"] :is([data-tip], text), [data-part=title] text, [data-part=description] text')].filter((e) => {
          const r = e.getBoundingClientRect(), in_ = e.matches('circle[fill=transparent]') ? r.width / 2 - 3 : 0
          return r.left + in_ < tools.right && r.right - in_ > tools.left && r.top + in_ < tools.bottom && r.bottom - in_ > tools.top
        }).map(() => name)
      }), type).toEqual([])
    }
  }
})

test('the tools stay off the circles and the lines of a ranking', async ({ page }) => {
  await page.getByRole('button', { name: 'Chart after' }).click()
  const sheet = page.locator('#hero li[data-on] .sheet')
  await expect(sheet).toContainText('Lisbon climbed')
  for (const name of ['Lisbon', 'Paris', 'Madrid', 'Berlin', 'Rome']) {
    await sheet.locator(`[data-part="series:${name}"] text`).last().click()
    await expect(page.getByRole('toolbar')).toContainText(name)
    expect(await sheet.evaluate((s) => { const t = s.querySelector('.near')!.getBoundingClientRect(); return [...s.querySelectorAll('[data-part^="series:"] circle:not([fill=transparent])')].filter((c) => { const r = c.getBoundingClientRect(); return r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top }).length }), name).toBe(0)
  }
})

test('shares that do not add up are not put on top of each other', async ({ page }) => {
  const stacked = page.locator('.dock').getByRole('button', { name: 'Stacked' })
  await expect(stacked).toHaveCount(0)
  await page.getByRole('button', { name: 'Chart before' }).click()
  await expect(stacked).toHaveAttribute('aria-pressed', 'true')
})

test('a changed chart is still there after a look at the editor', async ({ page }) => {
  await page.locator('#hero li[data-on]').getByRole('button', { name: 'Color purple' }).click()
  await page.getByRole('button', { name: 'Continue in the editor' }).click()
  await expect(page.locator('.paper')).toContainText('Cycling took off')
  await page.goBack()
  await expect(page.locator('#hero li[data-on] [data-part="series:Harbour"] path').first()).toHaveAttribute('stroke', '#6a4ce2')
  await page.getByRole('button', { name: 'Start over' }).click()
  await page.reload()
  await expect(page.locator('#hero li[data-on] [data-part="series:Harbour"] path').first()).toHaveAttribute('stroke', '#f0703a')
})

test('the page keeps its place while the first chart loads', async ({ page }) => {
  for (const [width, height] of [[390, 844], [820, 1100], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    const top = () => page.locator('.paste').evaluate((el) => el.getBoundingClientRect().top + scrollY)
    await page.route('**/main.tsx*', (r) => r.abort())
    await page.reload()
    const before = await top()
    await page.unroute('**/main.tsx*')
    await page.reload()
    await page.locator('#hero li[data-on] svg').first().waitFor()
    expect(Math.abs((await top()) - before), `${width}`).toBeLessThan(4)
  }
})

test('every sheet stays inside its picture', async ({ page }) => {
  for (const width of [360, 390, 412, 820, 1080, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    for (const id of ['paste', 'looks', 'checks', 'sizes']) { await page.locator('#' + id).scrollIntoViewIfNeeded(); await page.locator(`#${id} svg`).first().waitFor() }
    await expect.poll(() => page.locator('.advice, .bar .picks, .stage .dock').evaluateAll((rows) => rows.every((r) => r.scrollWidth <= r.clientWidth + 1)), `${width} controls`).toBe(true)
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('#paste .sheet, #looks .sheet, #checks .sheet, #sizes .sheet')].filter((s) => { const a = s.getBoundingClientRect(), b = (s.closest('.tile, .stage') ?? s.parentElement!).getBoundingClientRect(); return a.width > 0 && (a.left < b.left || a.right > b.right + 0.5) }).length), `${width}`).toBe(0)
  }
})

test('the end of the row keeps the focus', async ({ page }) => {
  const after = page.getByRole('button', { name: 'Chart after' })
  await after.focus()
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(100) }
  await expect(after).toBeFocused()
  await expect(after).toHaveAttribute('aria-disabled', 'true')
})

test('only tools that change the picture are offered', async ({ page }) => {
  const middle = page.locator('#hero li[data-on]'), tools = middle.getByRole('toolbar')
  await expect(tools).toContainText('Harbour')
  await page.getByRole('button', { name: 'Heatmap' }).click()
  await middle.locator('[data-part="series:Centre"]').first().click()
  await expect(tools.getByRole('button', { name: 'Color teal' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Lines' }).click()
  await middle.locator('[data-part=values] text').first().click()
  const before = await middle.locator('.sheet svg').first().innerHTML()
  await tools.getByRole('button', { name: 'Smooth lines' }).click()
  expect(await middle.locator('.sheet svg').first().innerHTML()).not.toBe(before)
})

/** The middle of the lower part of a picture, where it has the depth of its color. */
const painted = (page: Page, of: string) => page.locator(`${of} .art`).evaluate((c: HTMLCanvasElement) => [...c.getContext('2d')!.getImageData(c.width * 0.06, c.height * 0.94, 1, 1).data])

test('the picture is painted in the color of the line, at the end of the page too', async ({ page }) => {
  const ground = async () => { const [r, g, b] = await painted(page, '#hero'); return r > b + 60 && g < r - 60 ? 'orange' : r > b + 60 ? 'yellow' : b > r ? 'blue' : 'other' }
  await expect.poll(ground).toBe('orange')
  await page.locator('#hero li[data-on] [data-part="series:Centre"] text').first().click()
  await expect.poll(ground).toBe('orange')
  await page.getByRole('button', { name: 'Color yellow' }).click()
  await expect.poll(ground).toBe('yellow')
  await page.getByRole('button', { name: 'Color teal' }).click()
  await expect.poll(ground).toBe('blue')
  await page.locator('#end').scrollIntoViewIfNeeded()
  await expect.poll(async () => { const [r, , b] = await painted(page, '#end'); return b > r }).toBe(true)
  await page.getByRole('button', { name: 'Start over' }).click()
  await expect.poll(ground).toBe('orange')
})

test('the tools can be read on light and dark colors', async ({ page }) => {
  for (const color of ['Color teal', 'Color yellow', 'Color pink']) {
    await page.getByRole('button', { name: color }).click()
    const found = await new AxeBuilder({ page }).include('.dock').include('.near').withRules(['color-contrast']).analyze()
    expect(found.violations).toEqual([])
  }
})

test('a visitor pastes a table of their own', async ({ page }) => {
  const table = page.getByLabel('Your table')
  await table.fill('Fruit sold in May\nFruit\tKilos\nApples\t120\nPears\t80\nTotal\t200\nSource: The shop')
  await table.blur()
  await expect(page.locator('#paste .sheet')).toContainText('Fruit sold in May')
  await expect(page.getByLabel('What was read', { exact: true })).toContainText('Not drawn: total')
  await expect(page.locator('#paste .sheet')).not.toContainText('Total')
  await table.fill('Region\t2023\t2024\nNorth\t120\t130\nSouth\t80\t85\n¹ Includes evening visits\n2 Counted by hand')
  await table.blur()
  await expect(page.getByLabel('What was read', { exact: true }).getByText('Footnote')).toHaveCount(2)
  await page.reload()
  await expect(table).toHaveValue(/Counted by hand/)
  await table.fill('nothing to see')
  await expect(page.locator('#paste')).toContainText('No column of numbers yet')
})

test('a table of their own is still there after looking at an example', async ({ page }) => {
  await page.getByLabel('Your table').fill('Region\tMale\tFemale\tTotal\nNorth\t120\t130\t250\nSouth\t90\t95\t185')
  await page.getByRole('button', { name: 'Budget' }).click()
  await expect(page.locator('#paste .sheet')).toContainText('What households spend')
  await page.getByRole('button', { name: 'Paste your own' }).click()
  await expect(page.getByLabel('What was read', { exact: true })).toContainText('Not drawn: total')
  await expect(page.locator('#paste .sheet')).toContainText('Female')
})

test('a sum is marked where it stands, also when the years go across', async ({ page }) => {
  await page.getByLabel('Your table').fill('Region\tQ1 2024\tQ2 2024\tQ3 2024\nNorth\t120\t130\t140\nSouth\t80\t85\t90\nTotal\t200\t215\t230')
  await page.getByLabel('Your table').blur()
  await expect(page.getByLabel('What was read', { exact: true }).getByRole('row', { name: /^Total/ })).toContainText('Not drawn: total')
})

test('a total that is off by rounding is left out and marked too', async ({ page }) => {
  await page.getByLabel('Your table').fill('Sector\t2023\t2024\nEnergy\t24\t26\nFood\t16\t17\nTransport\t9\t10\nTotal\t50\t53')
  await page.getByLabel('Your table').blur()
  await expect(page.getByLabel('What was read', { exact: true }).getByRole('row', { name: /^Total/ })).toContainText('Not drawn: total')
  await expect(page.locator('#paste .sheet')).toContainText('Transport')
  await expect(page.locator('#paste .sheet')).not.toContainText('Total')
})

test('charts are dark for a visitor in dark mode, and the editor gets them as they are', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('#paste .sheet')).toHaveCSS('background-color', 'rgb(23, 24, 27)')
  await page.getByRole('button', { name: 'Open this chart in the editor' }).click()
  await page.waitForURL('**/app/**')
  await expect.poll(() => page.evaluate(() => JSON.stringify(Object.entries(localStorage)))).toContain('Are the buses on time')
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage)))).not.toContain('#17181b')
})

test('the words of a sheet that is made small can still be read', async ({ page }) => {
  await page.locator('#sizes').scrollIntoViewIfNeeded()
  await page.locator('.corner').focus()
  for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowLeft')
  const smallest = () => page.evaluate(() => Math.min(...[...document.querySelectorAll('.pulled svg text')].map((t) => parseFloat(getComputedStyle(t).fontSize) * (t as SVGTextElement).getScreenCTM()!.a)))
  await expect.poll(smallest).toBeGreaterThanOrEqual(9)
})

test('what was read is in view on every example', async ({ page }) => {
  for (const width of [1600, 820, 390]) {
    await page.setViewportSize({ width, height: 900 })
    for (const name of ['Budget', 'Survey', 'Flights']) {
      await page.getByRole('button', { name, exact: true }).click()
      const [box, tags] = await page.evaluate(() => [document.querySelector('.seen')!.getBoundingClientRect().right, [...document.querySelectorAll('.tag[data-kind]')].map((t) => t.getBoundingClientRect().right)] as const)
      expect(tags.length).toBeGreaterThan(1)
      for (const right of tags) expect(right).toBeLessThanOrEqual(box + 1)
    }
  }
})

test('the corner of a sheet follows the pointer and the arrow keys', async ({ page }) => {
  await page.locator('#sizes').scrollIntoViewIfNeeded()
  const sheet = page.locator('.pulled'), corner = page.locator('.corner')
  await page.getByRole('button', { name: 'Instagram story' }).click()
  await expect(page.locator('#sizes output')).toHaveText('1080 × 1920')
  await corner.scrollIntoViewIfNeeded()
  const from = (await corner.boundingBox())!, size = (await sheet.boundingBox())!
  await page.mouse.move(from.x + 22, from.y + 22)
  await page.mouse.down()
  await page.mouse.move(from.x + 122, from.y + 2, { steps: 4 })
  await page.mouse.up()
  expect((await sheet.boundingBox())!.width).toBeCloseTo(size.width + 200, 0)
  await corner.focus()
  await page.keyboard.press('ArrowLeft')
  expect((await sheet.boundingBox())!.width).toBeCloseTo(size.width + 176, 0)
})

test('each example table says what was read, and routes become a map', async ({ page }) => {
  await page.getByLabel('Your table').scrollIntoViewIfNeeded()
  await expect(page.getByLabel('What was read', { exact: true })).toContainText('Not drawn: people asked')
  await page.getByRole('button', { name: 'Budget' }).click()
  await expect(page.getByLabel('What was read', { exact: true })).toContainText('Decimal commas')
  await page.getByRole('button', { name: 'Flights' }).click()
  await expect(page.locator('#paste .sheet')).toContainText('Tokyo')
})

test('one look goes on every chart, and a fix can be taken back', async ({ page }) => {
  await page.locator('#looks').scrollIntoViewIfNeeded()
  await page.locator('#looks').getByRole('button', { name: 'Journal' }).click()
  await expect(page.locator('#looks')).toHaveCSS('background-color', 'rgb(196, 226, 255)')
  const charts = page.locator('#looks .sheet svg')
  await expect(charts).toHaveCount(3)
  for (const chart of await charts.all()) await expect(chart).toHaveAttribute('font-family', /Source Serif/)
  await page.locator('#checks').scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Start at zero' }).click()
  await expect(page.locator('#checks')).toContainText('six points')
  await page.locator('#checks').getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'Start at zero' })).toBeVisible()
})

test('the start of the axis is moved by hand, and the words say what that does', async ({ page }) => {
  await page.locator('#checks').scrollIntoViewIfNeeded()
  const says = page.locator('.looks-like'), axis = page.getByRole('slider', { name: 'Axis starts at' })
  await expect(says).toContainText('drawn 3.0 times as tall')
  await axis.fill('20')
  await expect(says).toContainText('drawn 1.3 times as tall')
  await axis.fill('0')
  await expect(says).toContainText('drawn 1.1 times as tall')
  await expect(page.locator('.axis')).toContainText('six points')
})

test('a pasted total is left out of the chart and its title, and a cell that is no number is named', async ({ page }) => {
  await page.locator('#paste').scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Paste your own' }).click()
  await page.getByLabel('Your table').fill('Region\tQ1\tQ2\tQ3\tTotal\nEMEA\t12\t13 (est.)\t14\t39\nAPAC\t8\t10\tten\t28\nAmericas\t22\t21\t23\t66')
  await page.getByLabel('Your table').blur()
  const made = page.locator('.made .sheet')
  await expect(page.locator('.seen')).toContainText('Not drawn: not a number')
  await expect(page.locator('.seen')).toContainText('Not drawn: total')
  await expect(made).not.toContainText(/Total|66/)
})

test('every size is shown as it is saved', async ({ page }) => {
  await page.locator('#sizes').scrollIntoViewIfNeeded()
  for (const [name, size] of [['Instagram story', '1080 1330'], ['LinkedIn post', '1200 1200'], ['Presentation', '1600 900']]) {
    await page.getByRole('button', { name }).click()
    await expect(page.locator('#sizes .sheet svg')).toHaveAttribute('viewBox', `0 0 ${size}`)
  }
})

test('a phone gets the page without a way into an editor that does not fit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const id of ['paste', 'looks', 'checks', 'sizes']) { await page.locator('#' + id).scrollIntoViewIfNeeded(); await page.locator(`#${id} svg`).first().waitFor() }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await expect(page.getByRole('link', { name: 'Open the editor' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Send the link to your computer' })).toHaveCount(2)
})

for (const look of ['light', 'dark'] as const) test(`the landing page passes the accessibility rules, ${look}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: look, reducedMotion: 'reduce' })
  for (const id of ['paste', 'looks', 'checks', 'sizes']) { await page.locator('#' + id).scrollIntoViewIfNeeded(); await page.locator(`#${id} svg`).first().waitFor() }
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
})

test('quick clicks on the arrow all count, and the chart that was changed is there after a visit to the editor', async ({ page }) => {
  const after = page.getByRole('button', { name: 'Chart after' })
  await after.dispatchEvent('click')
  await after.dispatchEvent('click')
  await expect(page.getByRole('group', { name: 'Chart 4 of 4' })).toHaveCount(1)
  await page.locator('.dock').getByRole('button', { name: 'Columns' }).click()
  await page.locator('#end').scrollIntoViewIfNeeded()
  await expect(page.locator('#end .sheet').first()).toContainText('Nearly half of all homes')
  await page.reload()
  await expect(page.getByRole('group', { name: 'Chart 4 of 4' })).toHaveCount(1)
})

test('the tools for a key stand beside it and hide no words', async ({ page }) => {
  await page.locator('.dock').getByRole('button', { name: 'Heatmap' }).click()
  await page.locator('#hero li[data-on] [data-part=legend]').click()
  const bar = (await page.locator('.near').boundingBox())!, key = (await page.locator('#hero li[data-on] [data-part=legend]').boundingBox())!
  expect(Math.abs(bar.y + bar.height / 2 - key.y - key.height / 2)).toBeLessThan(12)
  expect(bar.x - key.x - key.width).toBeLessThan(24)
})

test('a visitor can take the chart along as a picture, or read its values on the exported page', async ({ page }) => {
  await page.locator('#sizes').scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Instagram post' }).click()
  const picture = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save PNG' }).click()
  expect((await picture).suggestedFilename()).toBe('solar-overtook-wind-in-three-years-instagram-post.png')
  await page.getByRole('button', { name: 'Web page' }).click()
  const site = page.frameLocator('#sizes iframe')
  await site.locator('[data-tip]:visible').first().hover()
  await expect(site.locator('#t')).toContainText('2020')
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save page' }).click()
  expect((await file).suggestedFilename()).toBe('solar-overtook-wind-in-three-years.html')
})

test('advice about a table without numbers fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.getByLabel('Your table').fill('only words here')
  await page.locator('.empty').waitFor()
  const [text, tile] = await page.evaluate(() => ['.empty', '.made'].map((s) => document.querySelector(s)!.getBoundingClientRect())).then((r) => r.map((x) => [x.left, x.right]))
  expect(text[0]).toBeGreaterThanOrEqual(tile[0])
  expect(text[1]).toBeLessThanOrEqual(tile[1])
})

test('all export formats fit beside a phone chart without covering its handle', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const stage = page.locator('#sizes')
  await stage.scrollIntoViewIfNeeded()
  await stage.locator('.sheet svg').first().waitFor()
  const clear = () => stage.evaluate((el) => el.querySelector('.corner')!.getBoundingClientRect().bottom <= el.querySelector('.dock')!.getBoundingClientRect().top)
  await expect.poll(clear).toBe(true)
  const format = stage.getByRole('combobox', { name: 'Export format' })
  for (const label of ['Presentation', 'LinkedIn post', 'Instagram post', 'Instagram story', 'Web page']) {
    await format.selectOption({ label })
    await expect.poll(clear).toBe(true)
  }
  await expect(stage.locator('iframe')).toBeVisible()
  const file = page.waitForEvent('download')
  await stage.getByRole('button', { name: 'Save page' }).click()
  expect((await file).suggestedFilename()).toMatch(/\.html$/)
})

test('pasted chart titles preserve place names and omit unused text columns', async ({ page }) => {
  await page.locator('#paste').scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Paste your own' }).click()
  const table = page.getByLabel('Your table')
  await table.fill('Year\tRome\tParis\tNotes\n2019\t8\t8\tApple\n2020\t10\t10\tPear')
  await table.blur()
  await expect(page.locator('.made .sheet')).toContainText('Rome and Paris by year')
})

test('a pasted table stays in its tab until opened in the editor', async ({ page, context }) => {
  const title = 'Tree census'
  await page.getByLabel('Your table').fill(title + '\nPark\tOaks\nJasper Grove\t9327\nLakeview\t235')
  await page.getByLabel('Your table').blur()
  await expect(page.locator('.made .sheet')).toContainText('Jasper Grove')
  const other = await context.newPage()
  await other.goto('/')
  await other.locator('#paste').scrollIntoViewIfNeeded()
  await expect(other.getByLabel('Your table')).toHaveValue(/Are the buses on time/)
  await page.getByRole('button', { name: 'Open this chart in the editor' }).click()
  await expect(page.locator('.paper')).toContainText(title)
  await page.goto('/')
  await other.goto('/app/')
  await expect(other.locator('.paper')).toContainText('Jasper Grove')
})
