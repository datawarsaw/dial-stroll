import { defineConfig, devices } from '@playwright/test'

const PORT = 4179
// Set CHROME_PATH to use an installed Chrome instead of `npx playwright install chromium`.
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  timeout: 60_000,
  workers: 1,
  use: { baseURL: `http://127.0.0.1:${PORT}/`, launchOptions: { executablePath: process.env.CHROME_PATH, args: ['--enable-unsafe-swiftshader'] } },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: { command: `npm run preview -- --port ${PORT} --strictPort`, url: `http://127.0.0.1:${PORT}/`, reuseExistingServer: false },
})
