import { defineConfig, devices } from '@playwright/test';
import { browserTargets } from './e2e/targets.mjs';

const { frontend } = browserTargets();

export default defineConfig({
  testDir: './e2e', timeout: 180000, expect: { timeout: 15000 }, workers: 1, retries: 0, forbidOnly: Boolean(process.env.CI),
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: frontend, timezoneId: 'UTC', actionTimeout: 15000, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
