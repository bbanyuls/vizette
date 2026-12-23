import { expect, test as base, type Locator, type Page } from '@playwright/test'
import type { Spec } from '../src/chart/types'

/** The editor as a user meets it, plus a way to read the saved chart. */
export class Editor {
  readonly sheet: Locator
  readonly panel: Locator
  readonly charts: Locator
  constructor(readonly page: Page) {
    this.sheet = page.locator('.paper')
    this.panel = page.locator('.inspector')
    this.charts = page.locator('.strip li')
  }

  async saved(): Promise<{ charts: Spec[]; current: string } | null> {
    return this.page.evaluate(() => JSON.parse(localStorage.getItem('datahandle.charts.v2') ?? 'null'))
  }
  /** Saving is delayed, so wait for the chart to reach the expected state. */
  async expectChart(match: Record<string, unknown>) {
    await expect.poll(async () => { const s = await this.saved(); return s?.charts.find((c) => c.id === s.current) }).toMatchObject(match)
  }
  async tool(name: string) { await this.page.locator('.tools').getByRole('button', { name, exact: true }).click() }
  async overview() {
    await this.page.locator('.desk').click({ position: { x: 5, y: 5 } })
    if (!(await this.panel.isVisible())) await this.tool('Settings')
  }
  async openPart(name: string) { await this.overview(); await this.panel.locator('.row', { hasText: name }).click() }
  async exportAs(name: string) {
    await this.page.getByRole('button', { name: 'Export' }).click()
    await this.page.getByRole('menuitem', { name, exact: true }).click()
  }
  async newChart(data: string) {
    await this.page.getByRole('button', { name: 'New chart' }).click()
    await this.page.getByLabel('Your data', { exact: true }).fill(data)
    await this.page.getByRole('button', { name: 'Create chart' }).click()
  }
}

export const test = base.extend<{ editor: Editor }>({
  editor: [async ({ page }, use) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()) })
    await page.goto('/app/')
    await page.locator('.paper svg').waitFor()
    await use(new Editor(page))
    expect(errors).toEqual([])
  }, { auto: true }],
})
export { expect }
