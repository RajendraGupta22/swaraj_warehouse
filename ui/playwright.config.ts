import { defineConfig, devices } from "@playwright/test";

// Local servers must not go through a corporate proxy.
const bypass = "127.0.0.1,localhost,::1";
process.env.NO_PROXY = [process.env.NO_PROXY, bypass].filter(Boolean).join(",");
process.env.no_proxy = process.env.NO_PROXY;

const baseURL: string =
  process.env.UI_BASE_URL ?? process.env.BASE_URL ?? "http://127.0.0.1:3000";

// The evaluator starts the UI and API; no `webServer` block on purpose.
export default defineConfig({
  testDir: "./tests",
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1, // tests share one warehouse; serial keeps location choice deterministic
  retries: 0,
  reporter: [
    ["list"],
    ["json", { outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_FILE ?? "test-results/report.json" }],
  ],
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
