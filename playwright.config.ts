import { defineConfig, devices } from '@playwright/test'

// Puertos propios del E2E: no chocan con el dev (5173/4000/9464).
export const E2E = { web: 5273, api: 4100, workerHealth: 9564 } as const

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['dot'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${E2E.web}`,
    locale: 'es-GT',
    trace: 'retain-on-failure',
    acceptDownloads: true,
    actionTimeout: 15_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx vite --port ${E2E.web} --strictPort`,
    url: `http://localhost:${E2E.web}`,
    reuseExistingServer: false,
    env: { API_PROXY_TARGET: `http://localhost:${E2E.api}` },
    timeout: 60_000,
  },
})
