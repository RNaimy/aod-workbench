import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
export default defineConfig({
  testDir: "tests",
  timeout: 90000,
  workers: 2,
  use: { baseURL: "http://127.0.0.1:4173" },
  projects: process.env.CROSS_BROWSER
    ? [
        {
          name: "Chrome",
          use: {
            browserName: "chromium",
            channel: "chrome",
            launchOptions: { executablePath: process.env.CHROME_PATH },
          },
        },
        {
          name: "Edge",
          use: {
            browserName: "chromium",
            channel: "msedge",
            launchOptions: { executablePath: process.env.EDGE_PATH },
          },
        },
        { name: "Firefox", use: { browserName: "firefox" } },
        {
          name: "WebKit",
          use: {
            browserName: "webkit",
            launchOptions: { executablePath: process.env.WEBKIT_PATH },
          },
        },
      ]
    : [
        {
          name: "Chromium",
          use: {
            browserName: "chromium",
            launchOptions: {
              executablePath: existsSync("/usr/bin/chromium")
                ? "/usr/bin/chromium"
                : undefined,
            },
          },
        },
      ],
  webServer: { command: "npm run build && node tests/serve.mjs", port: 4173 },
});
