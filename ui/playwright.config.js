import {defineConfig, devices} from '@playwright/test';

// Runs against the production build, served by the mock on its own port
const baseURL = 'http://localhost:11911';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: {baseURL, trace: 'retain-on-failure'},
  projects: [{name: 'chromium', use: devices['Desktop Chrome']}],
  webServer: {command: 'node mock/server.js --port 11911', url: baseURL}
});
