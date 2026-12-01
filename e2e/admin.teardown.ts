import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { E2E_SLUG_PREFIX, E2E_TAG, RUN_FILE, STORAGE_DIR, dbClient, type RunInfo } from "./admin-helpers";

/*
 * 관리자 E2E global teardown: setup이 만든 세션(과 사용자), 테스트 글, 이번 실행에서 생긴 이미지 행·로컬 파일을 지운다.
 * 이미지 판별: 테스트 글에 연결된 이미지 + setup 시각 이후 생성된 이미지(취소·실패 잔여물 포함).
 */
export default async function globalTeardown() {
  if (process.env.IMAGE_STORAGE !== "local") return;
  let run: RunInfo;
  try {
    run = JSON.parse(await readFile(RUN_FILE, "utf8")) as RunInfo;
  } catch {
    return;
  }

  const client = await dbClient();
  try {
    const images = await client.query<{ id: string; variants: { key: string }[] }>(
      `SELECT i.id, i.variants FROM "Image" i
       WHERE i."createdAt" >= $1
          OR EXISTS (SELECT 1 FROM "_ImageToPost" ip JOIN "Post" p ON p.id = ip."B" WHERE ip."A" = i.id AND p.slug LIKE $2)`,
      [run.startedAt, `${E2E_SLUG_PREFIX}%`],
    );
    await client.query('DELETE FROM "Post" WHERE slug LIKE $1', [`${E2E_SLUG_PREFIX}%`]);
    await client.query(
      `DELETE FROM "Tag" t WHERE t.name = $1 AND NOT EXISTS (SELECT 1 FROM "_PostToTag" pt WHERE pt."B" = t.id)`,
      [E2E_TAG],
    );
    if (images.rows.length > 0) {
      await client.query('DELETE FROM "Image" WHERE id = ANY($1)', [images.rows.map((r) => r.id)]);
    }
    for (const img of images.rows) {
      for (const v of img.variants) {
        const file = path.join(STORAGE_DIR, v.key);
        await rm(file, { force: true });
        await rm(`${file}.meta.json`, { force: true });
      }
    }
    await client.query('DELETE FROM "session" WHERE id = $1', [run.sessionId]);
    if (run.createdUser) await client.query('DELETE FROM "user" WHERE id = $1', [run.userId]);
  } finally {
    await client.end();
  }
  await rm(RUN_FILE, { force: true });
}
