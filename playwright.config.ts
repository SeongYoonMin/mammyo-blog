import { defineConfig, devices } from "@playwright/test";

/**
 * 공개 페이지 E2E. 프로덕션 빌드(next build) 결과를 next start로 띄워 실제 사용자 흐름을 확인한다.
 * - 이미 떠 있는 서버가 있으면 재사용한다(E2E_BASE_URL로 다른 주소 지정 가능).
 * - 서버는 DB(.env의 DATABASE_URL)를 읽는다. 먼저 `npm run build`가 필요하다.
 */
const port = 3200;
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

/**
 * 관리자 이미지 업로드 E2E (docs/image-upload): IMAGE_STORAGE=local일 때만 켠다.
 * 서버(next start)도 같은 환경변수로 떠야 하므로 빌드·실행·테스트를 모두 IMAGE_STORAGE=local로 한다.
 * global setup이 DB에 관리자 세션을 만들고, teardown이 테스트 글·이미지·세션을 지운다.
 */
const adminE2E = process.env.IMAGE_STORAGE === "local";
if (adminE2E) {
  process.env.R2_PUBLIC_BASE_URL ??= `${baseURL}/api/dev-storage`;
  process.env.CRON_SECRET ??= "e2e-cron-secret-local-only";
}
const ADMIN_SPEC = /admin-.*\.spec\.ts$/;

export default defineConfig({
  testDir: "./e2e",
  testIgnore: ["**/admin-helpers.ts", "**/admin.setup.ts", "**/admin.teardown.ts"],
  globalSetup: adminE2E ? "./e2e/admin.setup.ts" : undefined,
  globalTeardown: adminE2E ? "./e2e/admin.teardown.ts" : undefined,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      testIgnore: ADMIN_SPEC,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "mobile",
      testIgnore: ADMIN_SPEC,
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    },
    ...(adminE2E
      ? [
          {
            name: "admin",
            testMatch: ADMIN_SPEC,
            use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, storageState: "playwright/.auth/admin.json" },
          },
        ]
      : []),
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: `npx next start -p ${port}`, url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
