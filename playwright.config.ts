import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

/** With another one, two parts of the tests can run at the same time in a machine. */
const port = process.env['PORT'] ?? '3200'
const baseURL = `http://127.0.0.1:${port}`
/** Where the server leaves the credentials, for the tests. They read this same file, in other processes. */
const files = fileURLToPath(new URL(`e2e/.files/${port}`, import.meta.url))
process.env['E2E_FILES'] = files

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  // In a busy machine, checking a credential can take some seconds.
  timeout: 60_000,
  expect: { timeout: 20_000 },
  use: { baseURL, locale: 'es-ES', trace: 'retain-on-failure' },
  projects: [
    { name: 'computer', use: { ...devices['Desktop Chrome'] } },
    // The narrowest window that has to work: WCAG asks for 320, and phones start in 360.
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 320, height: 640 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    // The engine of Safari, which is also the one of all the browsers of an iPhone.
    { name: 'safari', use: { ...devices['Desktop Safari'] } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
  ],
  webServer: {
    command: 'node e2e/server.ts',
    env: { PORT: port, E2E_FILES: files },
    url: `${baseURL}/healthz`,
  },
})
