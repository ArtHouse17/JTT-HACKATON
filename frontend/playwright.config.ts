import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: process.env.APP_URL ?? 'http://127.0.0.1:8080',
    channel: process.env.PW_CHANNEL,
    locale: 'ru-RU',
    actionTimeout: 10_000,
    viewport: { width: 1200, height: 800 },
    screenshot: 'only-on-failure',
  },
})
