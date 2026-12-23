import { defineConfig } from '@playwright/test'

// Another port lets a second checkout be tested beside the first.
const port = Number(process.env.PORT ?? 5198)

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 1440, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
    // Locally the installed Chrome is used, so there is nothing to download.
    channel: process.env.CI ? undefined : 'chrome',
  },
  webServer: { command: `npx vite --port ${port} --strictPort`, port, reuseExistingServer: !process.env.CI },
})
