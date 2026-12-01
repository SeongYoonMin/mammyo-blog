import { IMAGE_CACHE_CONTROL } from "@/lib/image-key";
import { isLocalStorage, readLocalObject, verifyLocalPut, writeLocalObject } from "@/lib/storage";

/*
 * 로컬 가짜 저장소 (IMAGE_STORAGE=local 전용, docs/image-upload/01-plan.md 2.13 A안).
 * PUT은 presigned URL 흉내(HMAC 서명·만료·Content-Type 일치), GET은 공개 주소 흉내.
 * IMAGE_STORAGE=local이 아니면 모든 요청이 404다.
 */

const notFound = () => new Response("Not Found", { status: 404 });

/** 로컬 PUT 본문 상한. 실제 상한 검사는 complete 단계 HEAD가 한다(R2와 같은 구조) */
const MAX_BODY = 12 * 1024 * 1024;

export async function PUT(request: Request, ctx: RouteContext<"/api/dev-storage/[...key]">) {
  if (!isLocalStorage()) return notFound();
  const key = (await ctx.params).key.join("/");
  const url = new URL(request.url);
  const contentType = request.headers.get("content-type");

  const check = verifyLocalPut(key, url.searchParams, contentType);
  if (check !== "ok") {
    return new Response(check === "expired" ? "ExpiredRequest" : "SignatureDoesNotMatch", { status: 403 });
  }
  const body = new Uint8Array(await request.arrayBuffer());
  if (body.byteLength > MAX_BODY) return new Response("EntityTooLarge", { status: 400 });

  await writeLocalObject(key, body, {
    contentType: contentType!,
    cacheControl: request.headers.get("cache-control") ?? IMAGE_CACHE_CONTROL,
  });
  return new Response(null, { status: 200 });
}

export async function GET(_request: Request, ctx: RouteContext<"/api/dev-storage/[...key]">) {
  if (!isLocalStorage()) return notFound();
  const object = await readLocalObject((await ctx.params).key.join("/"));
  if (!object) return notFound();
  return new Response(new Uint8Array(object.body), {
    headers: {
      "Content-Type": object.meta.contentType,
      "Cache-Control": object.meta.cacheControl,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
