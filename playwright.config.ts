import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:4182",
    channel: "chrome",
    hasTouch: true,
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  webServer: {
    command: "npm exec -- vite preview --port 4182 --strictPort",
    url: "http://127.0.0.1:4182",
  },
});
