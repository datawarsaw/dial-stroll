import { defineConfig, devices } from '@playwright/test'

const PORT = 4179
const chrome = { launchOptions: { executablePath: process.env.CHROME_PATH, args: ['--enable-unsafe-swiftshader'] } }
// Set CHROME_PATH to use an installed Chrome instead of `npx playwright install chromium`.
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  timeout: 60_000,
  workers: 1,
  use: { baseURL: `http://127.0.0.1:${PORT}/`},
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...chrome, viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], ...chrome } },
    // Slower, so only before a release: `ALL_BROWSERS=1 npx playwright test`.
    ...(process.env.ALL_BROWSERS ? [
      { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } } },
      { name: 'safari', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
      { name: 'iphone', use: { ...devices['iPhone 15'] } },
    ] : []),
  ],
  webServer: { command: `npm run preview -- --port ${PORT} --strictPort`, url: `http://127.0.0.1:${PORT}/`, reuseExistingServer: false },
})
