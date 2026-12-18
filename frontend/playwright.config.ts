import { defineConfig } from '@playwright/test';
const port = Number(process.env.PLAYWRIGHT_PORT || 5173);
export default defineConfig({
  testDir: './tests/browser',
  use: { baseURL: `http://127.0.0.1:${port}`, headless: true, channel: process.env.PLAYWRIGHT_CHANNEL },
  webServer: { command: (process.env.RECOVERY_STATIC === '1' ? 'npm run preview' : 'npm run dev') + ` -- --host 127.0.0.1 --port ${port} --strictPort`, url: `http://127.0.0.1:${port}`, reuseExistingServer: !process.env.CI },
});
