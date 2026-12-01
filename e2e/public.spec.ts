import { expect, test, type Page } from "@playwright/test";

/*
 * 공개 페이지 사용자 흐름 E2E.
 * 글·태그 데이터는 DB에 따라 달라지므로 특정 글 이름 대신 화면에 보이는 첫 링크를 따라간다.
 */

const SITE_NAME = "맘묘의 작업대";

/** 콘솔 에러·페이지 에러를 모아 테스트 끝에 0건인지 확인한다 */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

async function expectNoHorizontalOverflow(page: Page) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
}

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = watchErrors(page);
});
test.afterEach(() => {
  expect(errors, "콘솔·페이지 에러가 없어야 한다").toEqual([]);
});

test("홈: 블로그 이름, 인트로, 글 목록이 보이고 가로 넘침이 없다", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(new RegExp(SITE_NAME));
  await expect(page.getByRole("link", { name: SITE_NAME })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator('main a[href^="/posts/"]').first()).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("헤더: 태그·소개 메뉴로 이동하고 로고로 홈에 돌아온다", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "주 메뉴" });

  await nav.getByRole("link", { name: "태그" }).click();
  await expect(page).toHaveURL(/\/tags$/);
  await expect(nav.getByRole("link", { name: "태그" })).toHaveAttribute("aria-current", "page");

  await nav.getByRole("link", { name: "소개" }).click();
  await expect(page).toHaveURL(/\/about$/);

  await page.getByRole("link", { name: SITE_NAME }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("태그 알약: 누르면 /tags/[tag]로 이동해 선택 상태가 되고, 전체로 돌아온다", async ({ page }) => {
  await page.goto("/");
  const pills = page.getByRole("navigation", { name: "태그" });
  const tagLink = pills.locator('a[href^="/tags/"]').first();
  const href = await tagLink.getAttribute("href");
  expect(href).toBeTruthy();

  await tagLink.click();
  await expect(page).toHaveURL(new RegExp(`${href!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
  await expect(pills.locator(`a[href="${href}"]`)).toHaveAttribute("aria-current", "page");
  await expect(page.locator('main a[href^="/posts/"]').first()).toBeVisible();

  // 새로고침해도 같은 태그가 유지된다 (G6)
  await page.reload();
  await expect(pills.locator(`a[href="${href}"]`)).toHaveAttribute("aria-current", "page");

  await pills.getByRole("link", { name: "전체" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("글 상세: 목록에서 들어가 제목·본문·코드 블록·이어 읽기를 확인한다", async ({ page, context, browserName }, testInfo) => {
  await page.goto("/");
  const first = page.locator('main a[href^="/posts/"]').first();
  const href = await first.getAttribute("href");
  await first.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page).toHaveTitle(new RegExp(SITE_NAME));

  // 인라인 코드에 백틱이 보이지 않는다 (P0)
  const inlineCode = page.locator("#post-body :not(pre) > code").first();
  if (await inlineCode.count()) {
    const before = await inlineCode.evaluate((el) => getComputedStyle(el, "::before").content);
    expect(before === "none" || before === "normal" || before === '""').toBeTruthy();
  }

  // 코드 블록이 있으면 shiki 강조와 복사 버튼이 동작한다
  const block = page.locator(".code-block").first();
  if (await block.count()) {
    if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await expect(block.locator("pre")).toHaveAttribute("tabindex", "0");
    const copy = block.getByRole("button", { name: "코드 복사" });
    await copy.click();
    await expect(copy).toHaveAttribute("data-copied", "");
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip.length).toBeGreaterThan(0);
  } else {
    testInfo.annotations.push({ type: "note", description: "첫 글에 코드 블록 없음" });
  }

  await expectNoHorizontalOverflow(page);

  // 이어 읽기: 다른 글로 1클릭 이동 (G7)
  const next = page.getByRole("region", { name: "이어 읽기" }).locator('a[href^="/posts/"]').first();
  if (await next.count()) {
    const nextHref = await next.getAttribute("href");
    await next.click();
    await expect(page).toHaveURL(new RegExp(`${nextHref}$`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
});

test("테마 전환: 다크로 바꾸면 새로고침 후에도 유지된다", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
  const wasDark = await html.evaluate((el) => el.classList.contains("dark"));

  await page.getByRole("button", { name: "테마 전환" }).click();
  await expect(html).toHaveClass(wasDark ? /^(?!.*\bdark\b)/ : /\bdark\b/);

  await page.reload();
  const isDark = await html.evaluate((el) => el.classList.contains("dark"));
  expect(isDark).toBe(!wasDark);
});

test("키보드: 첫 Tab은 '본문으로 건너뛰기'이고 Enter로 본문에 포커스가 간다", async ({ page, isMobile }) => {
  test.skip(isMobile, "키보드 시나리오는 데스크톱에서만");
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "본문으로 건너뛰기" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});

test("소개: 이름, 경력(블루솔루션 2025.08 – 2026.08), 연락 링크가 보이고 전화번호는 없다", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1, name: "민성윤" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "(주)블루솔루션" })).toBeVisible();
  await expect(page.getByText("2025.08 – 2026.08")).toBeVisible();
  await expect(page.getByRole("link", { name: "GitHub" }).first()).toHaveAttribute("href", "https://github.com/SeongYoonMin");
  await expect(page.getByRole("link", { name: "Velog" })).toHaveAttribute("href", "https://velog.io/@villain_uni");
  expect(await page.content()).not.toMatch(/010-\d{3,4}-\d{4}/);
  await expectNoHorizontalOverflow(page);
});

test("404: 없는 주소는 404 상태와 돌아갈 링크를 보여준다", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "페이지를 찾을 수 없습니다" })).toBeVisible();
  await expect(page.locator('main a[href="/"]').first()).toBeVisible();
  errors = errors.filter((e) => !/404|Not Found/i.test(e)); // 404 응답 자체의 콘솔 로그는 제외
});

test("모바일 태그 알약: 가로 스크롤이고 처음·끝 모두 좌우 여백 16px", async ({ page, isMobile }) => {
  test.skip(!isMobile, "모바일 전용");
  await page.goto("/");
  const pills = page.getByRole("navigation", { name: "태그" });
  const box = await pills.boundingBox();
  const first = await pills.locator("a").first().boundingBox();
  expect(box && first).toBeTruthy();
  expect(Math.round(first!.x - box!.x)).toBe(16);

  const scrollable = await pills.evaluate((el) => el.scrollWidth > el.clientWidth);
  if (scrollable) {
    await pills.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
    await page.waitForTimeout(300);
    const last = await pills.locator("a").last().boundingBox();
    expect(Math.round(box!.x + box!.width - (last!.x + last!.width))).toBeGreaterThanOrEqual(16);
  }
});
