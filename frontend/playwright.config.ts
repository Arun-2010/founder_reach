import { defineConfig, devices } from '@playwright/test'

const python = process.platform === 'win32' ? '.venv\\Scripts\\python.exe' : './.venv/bin/python'
const channel = process.env.PLAYWRIGHT_CHANNEL

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 40_000,
  use: { ...devices['Desktop Chrome'], channel, baseURL: 'http://127.0.0.1:8910', trace: 'retain-on-failure' },
  webServer: {
    command: python + ' -m tests.browser_server',
    cwd: '../backend',
    url: 'http://127.0.0.1:8910/api/health',
    timeout: 60_000,
    reuseExistingServer: false,
  },
})
