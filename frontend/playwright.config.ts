import { defineConfig, devices } from "@playwright/test";

// Starts the API (offline, so tests never depend on NOAA being up) and the Next app,
// or reuses ones already running locally.
export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  // the dev server compiles routes on first hit; give data-driven assertions room
  expect: { timeout: 10_000 },
  retries: 0,
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: "uv run uvicorn app.main:app --port 8000",
      cwd: "../backend",
      url: "http://127.0.0.1:8000/api/health",
      reuseExistingServer: true,
      env: { HELIO_OFFLINE: "true" },
      timeout: 60_000,
    },
    {
      command: "npm run dev",
      url: "http://localhost:3000",
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
