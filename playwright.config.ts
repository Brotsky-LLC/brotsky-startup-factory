import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests (`npm run test:e2e` or `bun run test:e2e`). They start `next dev` with sign-in off
 * against a separate database, E2E_DATABASE_URL (default: the local docker compose Postgres, database
 * factory_e2e). Before the server starts, e2e/prepare-db.ts creates that database if needed and loads
 * the demo company into it, dropping whatever was there, so never point it at data you want to keep.
 * Tests reset the approvals they change (see e2e/db.ts).
 */
const PORT = Number(process.env.E2E_PORT ?? 3100)
const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgres://factory:factory@localhost:5432/factory_e2e'

export default defineConfig({
  testDir: './e2e',
  // One database for every test, so tests run one at a time.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off', ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } },
  webServer: {
    command: `npx tsx e2e/prepare-db.ts && npx next dev --port ${PORT}`,
    url: `http://localhost:${PORT}/approvals`,
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
    env: { DATABASE_URL: E2E_DATABASE_URL, FACTORY_AUTH: 'off', NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: '', CLERK_SECRET_KEY: '' },
  },
})
