import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import type { ImageVariant } from "@/lib/image-key";
import { getImageStorage } from "@/lib/storage";

/*
 * 고아 이미지 정리 (docs/image-upload/01-plan.md 2.8). Vercel Cron이 하루 1회 호출한다(vercel.json).
 * Vercel은 CRON_SECRET이 있으면 Authorization: Bearer <값>을 붙여 호출한다. 다르면 401.
 *
 * 1. PENDING이고 24시간 지난 행 → 객체 삭제(없으면 무시) → 행 삭제
 * 2. READY이고 어느 글에도 연결되지 않았으며 7일 지난 행 → 전체 본문·커버를 문자열로 다시 확인 → 객체·행 삭제
 * 한 번에 최대 100개. 넘으면 다음 실행으로 미룬다.
 */

const DAY = 24 * 60 * 60 * 1000;
const PENDING_TTL = DAY;
const UNUSED_GRACE = 7 * DAY;
const MAX_DELETE = 100;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
  const storage = getImageStorage();
  if (!storage) return Response.json({ error: "image storage not configured" }, { status: 500 });

  const now = Date.now();
  const stale = await db.image.findMany({
    where: { status: "PENDING", createdAt: { lt: new Date(now - PENDING_TTL) } },
    orderBy: { createdAt: "asc" },
    take: MAX_DELETE,
    select: { id: true, variants: true },
  });
  const unused = await db.image.findMany({
    where: { status: "READY", posts: { none: {} }, updatedAt: { lt: new Date(now - UNUSED_GRACE) } },
    orderBy: { updatedAt: "asc" },
    take: Math.max(0, MAX_DELETE - stale.length),
    select: { id: true, variants: true },
  });

  // 동기화 누락 방지: 연결이 없어도 본문·커버 어딘가에 id가 남아 있으면 지우지 않는다
  const stillUsed = new Set<string>();
  if (unused.length > 0) {
    const posts = await db.post.findMany({ select: { content: true, coverImage: true } });
    const text = posts.map((p) => `${p.content}\n${p.coverImage ?? ""}`).join("\n");
    for (const img of unused) if (text.includes(img.id)) stillUsed.add(img.id);
  }

  const targets = [...stale, ...unused.filter((img) => !stillUsed.has(img.id))];
  let deleted = 0;
  const failed: string[] = [];
  for (const img of targets) {
    try {
      await Promise.all((img.variants as ImageVariant[]).map((v) => storage.delete(v.key)));
      await db.image.delete({ where: { id: img.id } });
      deleted++;
    } catch {
      failed.push(img.id);
    }
  }

  const result = {
    pending: stale.length,
    unused: unused.length,
    skippedStillUsed: stillUsed.size,
    deleted,
    failed,
    limitReached: stale.length + unused.length >= MAX_DELETE,
  };
  console.log("[cron/images]", JSON.stringify(result));
  return Response.json(result);
}
