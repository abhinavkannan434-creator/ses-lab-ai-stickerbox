import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:41483";
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  use: { browserName: "chromium", baseURL },
  projects: [
    { name: "compact-touch", use: { viewport: { width: 800, height: 480 }, hasTouch: true } },
    { name: "landscape", use: { viewport: { width: 1280, height: 720 } } },
    { name: "full-hd", use: { viewport: { width: 1920, height: 1080 } } },
    { name: "portrait", use: { viewport: { width: 480, height: 800 } } },
  ],
  webServer: {
    command: "node --import tsx src/server/main.ts",
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    env: { PORT: "41483", IMAGE_PROVIDER: "mock", CLOUD_ENABLED: "false", ALLOW_PAID_APIS: "false",
      PRINT_ENABLED: "false", AUTO_PRINT: "false", HISTORY_ENABLED: "false", ASR_PROVIDER: "unavailable" },
  },
});
