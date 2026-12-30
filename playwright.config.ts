import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const port = 5100;
// Cloud workspaces ship Chromium here; everywhere else Playwright uses its own download.
const bundledChromium = "/opt/pw-browsers/chromium";

export default defineConfig({
  testDir: "tests/browser",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 3,
  timeout: 60_000,
  expect: { timeout: 20_000 },
  reporter: "list",
  outputDir: "node_modules/.cache/playwright",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    locale: "de-DE",
    reducedMotion: "reduce",
    serviceWorkers: "block",
    launchOptions: existsSync(bundledChromium) ? { executablePath: bundledChromium } : {},
  },
  webServer: {
    command: `npx vite dev --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/auth`,
    timeout: 120_000,
    stderr: "ignore", // Blocked backend calls are expected and would bury the results.
    env: {
      // A made-up project: these tests can never reach real accounts or data.
      // Keep the synthetic auth backend independent of the tracked production selection.
      // The exact independent backend and PKCE selection are checked separately in unit tests.
      VITE_ALO_AUTH_BACKEND: "lovable",
      VITE_SUPABASE_URL: "https://alo-browser-test.invalid",
      VITE_SUPABASE_PUBLISHABLE_KEY: "browser-test-key",
      VITE_SUPABASE_PROJECT_ID: "alo-browser-test",
      SUPABASE_URL: "https://alo-browser-test.invalid",
      SUPABASE_PUBLISHABLE_KEY: "browser-test-key",
      SUPABASE_PROJECT_ID: "alo-browser-test",
    },
  },
});
