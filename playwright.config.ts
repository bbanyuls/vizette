import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: 'http://localhost:5198',
    viewport: { width: 1440, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
    // Locally the installed Chrome is used, so there is nothing to download.
    channel: process.env.CI ? undefined : 'chrome',
  },
  webServer: { command: 'npx vite --port 5198 --strictPort', port: 5198, reuseExistingServer: !process.env.CI },
})
