import { chromium, defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

const systemChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const useSystemChrome = process.platform === 'darwin' && !existsSync(chromium.executablePath()) && existsSync(systemChrome)

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: true,
  use: {
    baseURL: 'http://localhost:18443',
    viewport: { width: 1440, height: 900 },
    headless: true,
    screenshot: 'only-on-failure',
    launchOptions: useSystemChrome
      ? { executablePath: systemChrome }
      : {},
  },
  webServer: {
    command: 'npm run dev:preview -- --port 18443',
    url: 'http://localhost:18443',
    reuseExistingServer: false,
  },
})
