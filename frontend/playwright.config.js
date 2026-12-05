import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const backendDir = path.join(repoRoot, "backend");

const apiOrigin = process.env.E2E_API_ORIGIN || "http://127.0.0.1:8000";
const webOrigin = process.env.E2E_BASE_URL || "http://127.0.0.1:5173";
const pythonBin =
  process.env.E2E_PYTHON_BIN ||
  (process.platform === "win32"
    ? path.join(backendDir, ".venv", "Scripts", "python.exe")
    : path.join(backendDir, ".venv", "bin", "python"));

const useChannel =
  process.env.PLAYWRIGHT_CHANNEL === "none"
    ? undefined
    : process.env.PLAYWRIGHT_CHANNEL || "chrome";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.spec.js",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 12_000,
  },
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL: webOrigin,
    ...(useChannel ? { channel: useChannel } : {}),
    headless: true,
    viewport: { width: 1366, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  ...(process.env.E2E_SKIP_WEBSERVER === "1"
    ? {}
    : {
        webServer: [
          {
            command: `"${pythonBin}" -m uvicorn app.main:app --host 127.0.0.1 --port 8000`,
            cwd: backendDir,
            url: `${apiOrigin}/openapi.json`,
            reuseExistingServer: true,
            timeout: 45_000,
            env: {
              ...process.env,
              TELEGRAM_DRY_RUN: "true",
            },
          },
          {
            command: "npm run dev -- --host 127.0.0.1 --port 5173",
            cwd: __dirname,
            url: webOrigin,
            reuseExistingServer: true,
            timeout: 45_000,
            env: {
              ...process.env,
              VITE_API_BASE_URL: `${apiOrigin}/api/v1`,
            },
          },
        ],
      }),
});
