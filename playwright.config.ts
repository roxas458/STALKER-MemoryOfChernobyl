import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:3917'
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90000,
  workers: 1,
  expect: { timeout: 15000 },
  use: {
    baseURL,
    actionTimeout: 15000,
    screenshot: 'only-on-failure',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: 'node apps/server/src/start.ts',
    env: { DATABASE_URL: '', HOST: '127.0.0.1', PORT: '3917', MOC_DB: ':memory:' },
    url: baseURL + '/api/session',
    reuseExistingServer: false,
  },
})
