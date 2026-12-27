// Mawid browser tests (Playwright). Pages come from the repository's own static server
// (scripts/serve.mjs, started here on port 4173); set MAWID_BASE_URL to use another server instead.
// Browsers: chromium, firefox and webkit (WebKit needs its system libraries: npx playwright install --with-deps webkit).
// In CI (CI=true): 2 workers, 1 retry; a test that passes only on retry is reported as flaky, not hidden.
// @author Alaaldeen Hammad · @copyright 2026 Alaaldeen Hammad · @license Apache-2.0
import { defineConfig, devices } from '@playwright/test';

const CI = !!process.env.CI;
const PORT = Number(process.env.MAWID_PORT || 4173);
const external = process.env.MAWID_BASE_URL;
const viewport = { width: 1568, height: 860 };

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30000,
  workers: CI ? 2 : undefined,
  retries: CI ? 1 : 0,
  forbidOnly: CI,
  reporter: CI ? [['list'], ['github'], ['html', { open: 'never' }]] : [['list']],
  use: { baseURL: external || `http://localhost:${PORT}/`, viewport },
  webServer: external ? undefined : {
    command: `node scripts/serve.mjs --port ${PORT}`,
    url: `http://localhost:${PORT}/package.json`,
    reuseExistingServer: !CI,
    timeout: 10000
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport } }
  ]
});
