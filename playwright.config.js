import { defineConfig } from '@playwright/test'

// End-to-end tests against a production build served by `vite preview` (in CI, the same build that gets
// deployed). The basemap style and the journey data are swapped for the ones in tests/e2e (see
// tests/e2e/test.js), and every other remote request is blocked, so the run is offline and repeatable. Set PW_CHROMIUM to use an installed Chrome instead
// of Playwright's own (npx playwright install chromium).
const PORT = 4174

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  expect: { timeout: 8_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    launchOptions: {
      executablePath: process.env.PW_CHROMIUM || undefined,
      // software WebGL so the globe renders on machines and CI runners without a GPU
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } }, testIgnore: /mobile\.spec/ },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true }, testMatch: /mobile\.spec/ },
  ],
  webServer: {
    // E2E_DIST tests a site that's already built (CI: the build that gets deployed); otherwise build one first
    command: process.env.E2E_DIST
      ? `npx vite preview --outDir ${process.env.E2E_DIST} --port ${PORT} --strictPort`
      : `npx vite build --outDir .e2e-dist --emptyOutDir --logLevel warn && npx vite preview --outDir .e2e-dist --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
