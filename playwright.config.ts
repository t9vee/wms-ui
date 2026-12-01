import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests run against an ALREADY RUNNING UI and API (no `webServer` block:
 * the evaluator starts both). Configure with:
 *   UI_BASE_URL / BASE_URL   where the UI is served       (default http://127.0.0.1:5173)
 *   API_BASE_URL             where the API is served      (default http://127.0.0.1:8000)
 *   EVAL_{ADMIN,AUDITOR,TECHNICIAN}_{USERNAME,PASSWORD}   demo credentials (passwords required)
 *   PLAYWRIGHT_JSON_OUTPUT_FILE   JSON report path        (default test-results/results.json)
 *   PLAYWRIGHT_CHROMIUM_EXECUTABLE  optional: use an installed Chrome/Chromium instead of
 *                                   Playwright's downloaded one (local convenience only)
 */
const baseURL = process.env.UI_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:5173'
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined

export default defineConfig({
  testDir: './e2e',
  // The tests share one warehouse, so they run one at a time for deterministic state.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 7_000 },
  reporter: [
    ['list'],
    ['json', { outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_FILE || 'test-results/results.json' }],
  ],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], launchOptions: executablePath ? { executablePath } : {} },
    },
  ],
})
