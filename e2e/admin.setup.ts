import { mkdir, writeFile } from "node:fs/promises";
import { ADMIN_STATE, AUTH_DIR, RUN_FILE, dbClient, randomId, signSessionCookie, type RunInfo } from "./admin-helpers";

/*
 * 관리자 E2E global setup (IMAGE_STORAGE=local일 때만, docs/image-upload 2.13).
 * GitHub OAuth를 자동화하지 않고 dev DB에 ADMIN_EMAIL 사용자(없으면 테스트용으로 생성)의 세션 행을 넣은 뒤,
 * Better Auth가 읽는 서명 쿠키를 storageState로 저장한다. 인증 우회 라우트는 만들지 않는다.
 * 정리는 admin.teardown.ts가 한다.
 */
export default async function globalSetup() {
  if (process.env.IMAGE_STORAGE !== "local") return;
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!email || !secret) throw new Error("관리자 E2E에는 ADMIN_EMAIL·BETTER_AUTH_SECRET 환경변수가 필요합니다.");

  const client = await dbClient();
  try {
    const now = new Date();
    const existing = await client.query<{ id: string }>('SELECT id FROM "user" WHERE lower(email) = $1', [email]);
    let userId = existing.rows[0]?.id;
    const createdUser = !userId;
    if (!userId) {
      userId = `e2e-admin-${randomId(6)}`;
      await client.query(
        'INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") VALUES ($1, $2, $3, true, $4, $4)',
        [userId, "E2E 관리자", email, now],
      );
    }
    const sessionId = `e2e-${randomId(12)}`;
    const token = randomId(16);
    const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    await client.query(
      'INSERT INTO "session" (id, "expiresAt", token, "createdAt", "updatedAt", "userAgent", "userId") VALUES ($1, $2, $3, $4, $4, $5, $6)',
      [sessionId, expires, token, now, "playwright-e2e", userId],
    );

    // BETTER_AUTH_URL이 http면 쿠키 접두사(__Secure-)가 없다. https 설정에서도 동작하도록 둘 다 넣는다.
    const value = signSessionCookie(token, secret);
    const cookie = (name: string, secure: boolean) => ({
      name,
      value,
      domain: "localhost",
      path: "/",
      expires: Math.floor(expires.getTime() / 1000),
      httpOnly: true,
      secure,
      sameSite: "Lax" as const,
    });
    await mkdir(AUTH_DIR, { recursive: true });
    await writeFile(
      ADMIN_STATE,
      JSON.stringify({
        cookies: [cookie("better-auth.session_token", false), cookie("__Secure-better-auth.session_token", true)],
        origins: [],
      }),
    );
    const run: RunInfo = { sessionId, userId, createdUser, startedAt: now.toISOString() };
    await writeFile(RUN_FILE, JSON.stringify(run));
  } finally {
    await client.end();
  }
}
