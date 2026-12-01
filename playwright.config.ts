import { defineConfig, devices } from "@playwright/test";

/**
 * 공개 페이지 E2E. 프로덕션 빌드(next build) 결과를 next start로 띄워 실제 사용자 흐름을 확인한다.
 * - 이미 떠 있는 서버가 있으면 재사용한다(E2E_BASE_URL로 다른 주소 지정 가능).
 * - 서버는 DB(.env의 DATABASE_URL)를 읽는다. 먼저 `npm run build`가 필요하다.
 */
const port = 3200;
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    {
      name: "mobile",
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: `npx next start -p ${port}`, url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
