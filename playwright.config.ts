import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

/** Browser tests of the plan §13 flows against a throwaway database (e2e/global-setup.ts). */
const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(existsSync);

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  // One database, ordered flows: no parallelism.
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    actionTimeout: 10_000,
    launchOptions: chrome ? { executablePath: chrome } : {},
  },
});
