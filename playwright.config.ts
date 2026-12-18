import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: { baseURL: `http://localhost:${PORT}`, trace: "on-first-retry" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  // Tests run against a production build: on-demand compilation in `next dev` made timing
  // depend on load (flaky under parallel workers) and is not what ships. E2E_DEV=1 uses the
  // dev server for a faster edit-test loop.
  webServer: {
    command: process.env.E2E_DEV
      ? `pnpm dev --port ${PORT}`
      : `pnpm build && pnpm start --port ${PORT}`,
    url: `http://localhost:${PORT}/playground`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
