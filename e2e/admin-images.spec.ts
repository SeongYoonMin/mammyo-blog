import { expect, test, type Page } from "@playwright/test";
import { E2E_SLUG_PREFIX, E2E_TAG, dbClient, randomId, withExif } from "./admin-helpers";

/*
 * 관리자 이미지 업로드 E2E (docs/image-upload/01-plan.md 2.13). IMAGE_STORAGE=local + 관리자 storageState로 실행한다.
 * 저장소는 로컬 가짜(/api/dev-storage), DB는 Neon dev 브랜치. 만든 글·이미지는 admin.teardown.ts가 지운다.
 */

const DEV_STORAGE = "/api/dev-storage/";

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = watchErrors(page);
});
test.afterEach(() => {
  expect(errors, "콘솔·페이지 에러가 없어야 한다").toEqual([]);
});

/** 브라우저 canvas로 그린 테스트 이미지 바이트 */
async function drawImage(page: Page, width: number, height: number, type: "image/jpeg" | "image/png") {
  const bytes = await page.evaluate(
    async ({ width, height, type }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      const g = ctx.createLinearGradient(0, 0, width, height);
      g.addColorStop(0, "#aa9281");
      g.addColorStop(1, "#2f4858");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#fff";
      ctx.font = `${Math.round(height / 6)}px sans-serif`;
      ctx.fillText("E2E", width / 10, height / 2);
      const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), type, 0.9));
      return [...new Uint8Array(await blob.arrayBuffer())];
    },
    { width, height, type },
  );
  return Buffer.from(bytes);
}

const content = (page: Page) => page.locator("#content");
const uploadedUrl = (size: string) => new RegExp(`\\]\\((http://[^)]+${DEV_STORAGE}p/\\d{4}/\\d{2}/[a-z0-9]+-${size}\\.webp)\\)`);

async function openNewPost(page: Page) {
  await page.goto("/admin/posts/new");
  await expect(page.getByRole("heading", { level: 1, name: "새 글" })).toBeVisible();
}

test("파일 선택·드래그로 올린 이미지가 본문에 들어가고, 저장 뒤 공개 글에서 크기·lazy·srcset과 함께 보인다", async ({
  page,
  request,
}) => {
  await openNewPost(page);
  const slug = `${E2E_SLUG_PREFIX}${randomId(4)}`;
  await page.getByLabel("제목").fill(`E2E 이미지 업로드 ${slug}`);
  await page.locator("#description").fill("이미지 업로드 E2E");
  await page.locator("#slug").fill(slug);
  await page.locator("#tags").fill(E2E_TAG);
  await content(page).fill("이미지 업로드 테스트 본문\n");
  await content(page).press("ControlOrMeta+End");

  // 1) 파일 선택: EXIF 회전(Orientation 6)·GPS가 든 1600x900 JPEG → 회전 반영 900x1600, 작은 변형 810x1440
  const original = withExif(await drawImage(page, 1600, 900, "image/jpeg"));
  expect(original.includes(Buffer.from("Exif"))).toBe(true);
  await page.getByLabel("본문 이미지 파일").setInputFiles({ name: "IMG_집앞.jpg", mimeType: "image/jpeg", buffer: original });
  await expect(content(page)).toHaveValue(uploadedUrl("900x1600"));
  const value = await content(page).inputValue();
  const largeUrl = uploadedUrl("900x1600").exec(value)![1];
  expect(value).not.toContain("#upload-");
  expect(value).not.toContain("집앞"); // 파일명은 키·alt에 쓰지 않는다

  // alt 자리가 선택된 상태 → 바로 입력하면 설명이 바뀐다
  const selected = await content(page).evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd));
  expect(selected).toBe("이미지 설명");
  await page.keyboard.type("회전된 사진");

  // EXIF 제거: 두 변형 모두 WebP이고 Exif·GPS 흔적이 없다
  const smallUrl = largeUrl.replace("-900x1600.webp", "-810x1440.webp");
  for (const url of [largeUrl, smallUrl]) {
    const res = await request.get(url);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/webp");
    expect(res.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
    const body = await res.body();
    expect(body.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(body.subarray(8, 12).toString("ascii")).toBe("WEBP");
    expect(body.includes(Buffer.from("Exif"))).toBe(false);
    expect(body.includes(Buffer.from("EXIF"))).toBe(false);
  }

  // 2) 드래그 앤 드롭: 600x400 PNG → 변형 1개(600x400)
  await content(page).press("ControlOrMeta+End");
  const png = await drawImage(page, 600, 400, "image/png");
  await content(page).evaluate((el, bytes) => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(bytes)], "drop.png", { type: "image/png" }));
    el.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, [...png]);
  await expect(content(page)).toHaveValue(uploadedUrl("600x400"));
  await page.keyboard.type("드롭한 그림");

  // 3) 커버 업로드 → URL 칸이 채워지고 카드 미리보기에 이미지가 보인다
  await page.getByLabel("커버 이미지 파일").setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: await drawImage(page, 1920, 1200, "image/png") });
  await expect(page.locator("#coverImage")).toHaveValue(new RegExp(`${DEV_STORAGE}p/\\d{4}/\\d{2}/[a-z0-9]+-1920x1200\\.webp$`));
  await expect(page.locator('section img[src*="-1920x1200.webp"]')).toBeVisible();

  // 4) 공개로 저장
  await page.getByText("초안으로 저장됩니다").click();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);

  // DB: 글에 이미지 3개(본문 2 + 커버 1)가 연결된다
  const db = await dbClient();
  try {
    const linked = await db.query(
      `SELECT count(*)::int AS n FROM "_ImageToPost" ip JOIN "Post" p ON p.id = ip."B" JOIN "Image" i ON i.id = ip."A"
       WHERE p.slug = $1 AND i.status = 'READY'`,
      [slug],
    );
    expect(linked.rows[0].n).toBe(3);
  } finally {
    await db.end();
  }

  // 5) 공개 글: width/height·lazy·async·srcset, 실제로 로드되고 가로 넘침 없음, og:image
  await page.goto(`/posts/${slug}`);
  const rotated = page.locator('#post-body img[alt="회전된 사진"]');
  await expect(rotated).toHaveAttribute("width", "900");
  await expect(rotated).toHaveAttribute("height", "1600");
  await expect(rotated).toHaveAttribute("loading", "lazy");
  await expect(rotated).toHaveAttribute("decoding", "async");
  await expect(rotated).toHaveAttribute("srcset", `${smallUrl} 810w, ${largeUrl} 900w`);
  await expect(rotated).toHaveAttribute("sizes", "(min-width: 760px) 680px, 100vw");

  const dropped = page.locator('#post-body img[alt="드롭한 그림"]');
  await expect(dropped).toHaveAttribute("width", "600");
  await expect(dropped).toHaveAttribute("height", "400");
  await expect(dropped).toHaveAttribute("loading", "lazy");
  await expect(dropped).not.toHaveAttribute("srcset", /.+/);

  for (const img of [rotated, dropped]) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    const box = await img.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(680 + 1);
  }
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);

  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /-1440x900\.webp$/);
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute("content", "1440");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
});

test("업로드 실패 주입: PUT 500이면 자동 재시도 뒤 오류와 '재시도' 버튼을 보이고, 재시도하면 성공한다", async ({ page }) => {
  await openNewPost(page);
  let puts = 0;
  let failing = true;
  await page.route(`**${DEV_STORAGE}**`, async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    puts++;
    return failing ? route.fulfill({ status: 500, body: "InternalError" }) : route.continue();
  });

  await content(page).fill("");
  const png = await drawImage(page, 800, 500, "image/png");
  await page.getByLabel("본문 이미지 파일").setInputFiles({ name: "fail.png", mimeType: "image/png", buffer: png });

  const item = page.getByRole("list", { name: "이미지 업로드" }).getByRole("listitem");
  await expect(item.getByRole("alert")).toContainText("업로드하지 못했습니다");
  expect(puts).toBe(2); // 첫 시도 + 자동 재시도 1회 (변형 1개)
  await expect(content(page)).toHaveValue(/#upload-/); // 재시도할 수 있으므로 자리표시는 남는다
  await expect(page.getByRole("button", { name: "저장", exact: true })).toBeDisabled();

  failing = false;
  await item.getByRole("button", { name: "재시도" }).click();
  await expect(content(page)).toHaveValue(uploadedUrl("800x500"));
  await expect(item).toHaveCount(0);
  await expect(page.getByRole("button", { name: "저장", exact: true })).toBeEnabled();

  // 주입한 500 응답이 남긴 브라우저 콘솔 로그만 제외한다
  errors = errors.filter((e) => !/status of 500/.test(e));
});

test("업로드 취소: 진행 중에 취소하면 자리표시와 목록 항목이 사라진다", async ({ page }) => {
  await openNewPost(page);
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route(`**${DEV_STORAGE}**`, async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    await held;
    await route.abort().catch(() => {});
  });

  await content(page).fill("");
  await page.getByLabel("본문 이미지 파일").setInputFiles({ name: "slow.png", mimeType: "image/png", buffer: await drawImage(page, 640, 480, "image/png") });
  await expect(content(page)).toHaveValue(/#upload-/);
  const list = page.getByRole("list", { name: "이미지 업로드" });
  await expect(list.getByText("업로드 중")).toBeVisible();
  await list.getByRole("button", { name: "slow.png 업로드 취소" }).click();
  await expect(content(page)).toHaveValue("");
  await expect(list).toHaveCount(0);
  release();
});

test("거부: SVG와 로그인 만료(비관리자) 업로드는 오류 안내를 보이고 본문에 남지 않는다", async ({ page, context }) => {
  await openNewPost(page);
  await content(page).fill("");

  await page.getByLabel("본문 이미지 파일").setInputFiles({
    name: "diagram.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>'),
  });
  await expect(page.getByRole("alert").filter({ hasText: "SVG는 올릴 수 없습니다" })).toBeVisible();
  await expect(content(page)).toHaveValue("");

  // 세션 쿠키를 지운 뒤(비관리자) 업로드 → 서버 액션이 거부하고 로그인 링크를 보여준다
  await context.clearCookies();
  await page.getByLabel("본문 이미지 파일").setInputFiles({ name: "anon.png", mimeType: "image/png", buffer: await drawImage(page, 320, 200, "image/png") });
  const alert = page.getByRole("alert").filter({ hasText: "로그인이 만료되었습니다" });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("link", { name: "로그인" })).toHaveAttribute("href", "/admin/login");
  await expect(content(page)).toHaveValue("");
});

test("저장소·정리 라우트: 서명 위조 PUT은 403, Cron은 비밀값 없이 401이고 오래된 PENDING을 지운다", async ({ request }) => {
  const forged = await request.put(`${DEV_STORAGE}p/2026/12/${"a".repeat(32)}-10x10.webp?exp=9999999999&ct=image%2Fwebp&sig=${"0".repeat(64)}`, {
    headers: { "Content-Type": "image/webp" },
    data: Buffer.from("x"),
  });
  expect(forged.status()).toBe(403);

  expect((await request.get("/api/cron/images")).status()).toBe(401);
  expect((await request.get("/api/cron/images", { headers: { Authorization: "Bearer wrong" } })).status()).toBe(401);

  const id = randomId(16);
  const db = await dbClient();
  try {
    await db.query(
      `INSERT INTO "Image" (id, status, mime, width, height, bytes, variants, "createdAt", "updatedAt")
       VALUES ($1, 'PENDING', 'image/webp', 10, 10, 1, $2, now() - interval '2 days', now() - interval '2 days')`,
      [id, JSON.stringify([{ key: `p/2026/11/${id}-10x10.webp`, width: 10, height: 10, bytes: 1 }])],
    );
    const res = await request.get("/api/cron/images", { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
    expect(res.status()).toBe(200);
    const left = await db.query('SELECT 1 FROM "Image" WHERE id = $1', [id]);
    expect(left.rowCount).toBe(0);
  } finally {
    await db.query('DELETE FROM "Image" WHERE id = $1', [id]);
    await db.end();
  }
});
