import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { AwsClient } from "aws4fetch";
import { site } from "./site";

/*
 * 이미지 저장소 어댑터 (docs/image-upload/01-plan.md 2.3, 2.13 A안).
 *
 * - 기본: Cloudflare R2(S3 API). aws4fetch로 presigned PUT을 로컬에서 서명하고 HEAD/DELETE만 호출한다.
 * - IMAGE_STORAGE=local: E2E·오프라인 개발용 가짜 저장소. /api/dev-storage/<키>?exp&ct&sig(HMAC)로 받고
 *   .e2e-storage/에 파일을 둔다. 서명·만료·Content-Type 불일치 검사도 R2와 같게 흉내 낸다.
 *
 * 비밀키는 이 서버 전용 모듈에서만 읽는다(NEXT_PUBLIC_ 금지).
 */

export type PresignedPut = { url: string; headers: Record<string, string> };
export type HeadResult = { size: number; contentType: string } | null;

export type ImageStorage = {
  presignPut(key: string, contentType: string, cacheControl: string, expiresSeconds: number): Promise<PresignedPut>;
  head(key: string): Promise<HeadResult>;
  delete(key: string): Promise<void>;
};

export const isLocalStorage = () => process.env.IMAGE_STORAGE === "local";

/**
 * 공개 이미지 주소의 기준(끝 / 없음). 렌더링(srcset)과 저장 동기화의 판별 기준이다. 설정이 없으면 null.
 * 가짜 저장소 모드에서는 파일이 로컬에만 있으므로 R2_PUBLIC_BASE_URL이 있어도 로컬 라우트를 쓴다
 * (getImageStorage와 같은 우선순위).
 */
export function imagePublicBase(): string | null {
  if (isLocalStorage()) return `${site.url}/api/dev-storage`;
  return process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, "") || null;
}

// ── R2 ──────────────────────────────────────────────────────────────────────

function r2Storage(): ImageStorage | null {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) return null;
  const client = new AwsClient({
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    service: "s3",
    region: "auto",
  });
  const objectUrl = (key: string) => `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}/${key}`;

  return {
    async presignPut(key, contentType, cacheControl, expiresSeconds) {
      const headers = { "Content-Type": contentType, "Cache-Control": cacheControl };
      // aws4fetch는 content-type을 기본 서명 대상에서 뺀다. allHeaders로 Content-Type·Cache-Control을 서명에 넣어
      // 다른 형식으로 올리면 R2가 403 SignatureDoesNotMatch를 돌려주게 한다.
      const signed = await client.sign(new Request(`${objectUrl(key)}?X-Amz-Expires=${expiresSeconds}`, { method: "PUT", headers }), {
        aws: { signQuery: true, allHeaders: true },
      });
      return { url: signed.url, headers };
    },
    async head(key) {
      const res = await client.fetch(objectUrl(key), { method: "HEAD" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`R2 HEAD ${res.status}`);
      return { size: Number(res.headers.get("content-length") ?? -1), contentType: res.headers.get("content-type") ?? "" };
    },
    async delete(key) {
      const res = await client.fetch(objectUrl(key), { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error(`R2 DELETE ${res.status}`);
    },
  };
}

// ── 로컬 가짜 저장소 ─────────────────────────────────────────────────────────


function localSecret() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET가 필요합니다(로컬 저장소 서명 키).");
  return secret;
}

const localSignature = (key: string, exp: number, contentType: string) =>
  createHmac("sha256", localSecret()).update(`${key}\n${exp}\n${contentType}`).digest("hex");

/**
 * 로컬 객체 파일과 메타 파일 경로. 키가 규칙 안의 상대 경로가 아니면(.. 등) null.
 * 로컬 전용 파일이므로 fs 호출에 turbopackIgnore를 붙여 빌드 파일 추적(배포 번들)에서 뺀다.
 */
const localPaths = (key: string) => {
  if (!/^[a-z0-9/._-]+$/i.test(key) || key.includes("..")) return null;
  const meta = `${key}.meta.json`;
  return { file: path.join(process.cwd(), ".e2e-storage", key), meta: path.join(process.cwd(), ".e2e-storage", meta) };
};

export type LocalObjectMeta = { contentType: string; cacheControl: string };

/** dev-storage 라우트용: 서명·만료 확인. 실패 이유를 돌려준다(R2의 403 SignatureDoesNotMatch/ExpiredRequest 흉내) */
export function verifyLocalPut(key: string, params: URLSearchParams, contentType: string | null): "ok" | "expired" | "signature" {
  const exp = Number(params.get("exp"));
  const ct = params.get("ct") ?? "";
  const sig = params.get("sig") ?? "";
  const expected = Buffer.from(localSignature(key, exp, ct));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return "signature";
  if (ct !== contentType) return "signature";
  if (!Number.isFinite(exp) || Date.now() / 1000 > exp) return "expired";
  return "ok";
}

export async function writeLocalObject(key: string, body: Uint8Array, meta: LocalObjectMeta) {
  const paths = localPaths(key);
  if (!paths) throw new Error("잘못된 키");
  await mkdir(/* turbopackIgnore: true */ path.dirname(paths.file), { recursive: true });
  await writeFile(/* turbopackIgnore: true */ paths.file, body);
  await writeFile(/* turbopackIgnore: true */ paths.meta, JSON.stringify(meta));
}

export async function readLocalObject(key: string): Promise<{ body: Buffer; meta: LocalObjectMeta } | null> {
  const paths = localPaths(key);
  if (!paths || key.endsWith(".meta.json")) return null;
  try {
    const [body, meta] = await Promise.all([readFile(/* turbopackIgnore: true */ paths.file), readFile(/* turbopackIgnore: true */ paths.meta, "utf8")]);
    return { body, meta: JSON.parse(meta) as LocalObjectMeta };
  } catch {
    return null;
  }
}

const localStorage: ImageStorage = {
  async presignPut(key, contentType, cacheControl, expiresSeconds) {
    const exp = Math.floor(Date.now() / 1000) + expiresSeconds;
    const query = new URLSearchParams({ exp: String(exp), ct: contentType, sig: localSignature(key, exp, contentType) });
    return { url: `/api/dev-storage/${key}?${query}`, headers: { "Content-Type": contentType, "Cache-Control": cacheControl } };
  },
  async head(key) {
    const paths = localPaths(key);
    if (!paths) return null;
    try {
      const [info, meta] = await Promise.all([stat(/* turbopackIgnore: true */ paths.file), readFile(/* turbopackIgnore: true */ paths.meta, "utf8")]);
      return { size: info.size, contentType: (JSON.parse(meta) as LocalObjectMeta).contentType };
    } catch {
      return null;
    }
  },
  async delete(key) {
    const paths = localPaths(key);
    if (!paths) return;
    await rm(/* turbopackIgnore: true */ paths.file, { force: true });
    await rm(/* turbopackIgnore: true */ paths.meta, { force: true });
  },
};

/** 현재 설정의 저장소. R2 환경변수도 local 설정도 없으면 null(업로드 비활성) */
export function getImageStorage(): ImageStorage | null {
  return isLocalStorage() ? localStorage : r2Storage();
}
