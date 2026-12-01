"use server";

import { randomUUID } from "node:crypto";
import { isAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  IMAGE_CACHE_CONTROL,
  IMAGE_LIMITS,
  imageKey,
  isOutputMime,
  smallVariantSize,
  type ImageVariant,
} from "@/lib/image-key";
import { getImageStorage, imagePublicBase, type ImageStorage, type PresignedPut } from "@/lib/storage";

/*
 * 이미지 업로드 Server Action (docs/image-upload/01-plan.md 2.1, 2.9).
 * 브라우저가 변환한 결과를 presigned PUT으로 저장소에 직접 올리고, 이 액션들은 서명·확인·정리만 한다.
 * 오가는 데이터는 수백 바이트라 Server Action 본문 상한(1 MB)을 바꾸지 않는다.
 *
 * 모든 액션 첫 줄에서 관리자를 확인한다. 화면에 "다시 로그인" 안내를 띄우기 위해
 * requireAdmin()의 redirect 대신 unauthorized 결과를 돌려준다.
 */

export type UploadFailure = {
  ok: false;
  code: "unauthorized" | "invalid" | "unavailable" | "not_found" | "mismatch";
  message: string;
};
export type UploadTicket = { ok: true; imageId: string; uploads: PresignedPut[] };
export type UploadedImage = { ok: true; url: string; width: number; height: number };

export type VariantRequest = { width: number; height: number; bytes: number };

const fail = (code: UploadFailure["code"], message: string): UploadFailure => ({ ok: false, code, message });
const unauthorized = () => fail("unauthorized", "로그인이 만료되었습니다. 다시 로그인한 뒤 올려 주세요.");
const isPositiveInt = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0;
const isImageId = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9]{16,40}$/.test(id);

function storageOrFail(): { storage: ImageStorage; base: string } | UploadFailure {
  const storage = getImageStorage();
  const base = imagePublicBase();
  if (!storage || !base) return fail("unavailable", "이미지 저장소가 설정되지 않았습니다(R2 환경변수 확인).");
  return { storage, base };
}

/** 신청 내용 검사. 변형은 작은 것부터, 크기는 키 규칙(fitLongEdge)과 정확히 맞아야 한다 */
function validateRequest(mime: string, variants: VariantRequest[]): string | null {
  if (!isOutputMime(mime)) return "허용하지 않는 형식입니다.";
  if (!Array.isArray(variants) || variants.length < 1 || variants.length > 2) return "변형 정보가 올바르지 않습니다.";
  if (!variants.every((v) => isPositiveInt(v?.width) && isPositiveInt(v?.height) && isPositiveInt(v?.bytes))) {
    return "변형 정보가 올바르지 않습니다.";
  }
  const large = variants[variants.length - 1];
  const longEdge = Math.max(large.width, large.height);

  if (mime === "image/gif") {
    if (variants.length !== 1) return "GIF는 변형 없이 원본 하나만 올립니다.";
    if (longEdge > IMAGE_LIMITS.gifMaxEdge) return "GIF가 너무 큽니다.";
    if (large.bytes > IMAGE_LIMITS.gifBytes) return `GIF는 ${IMAGE_LIMITS.gifBytes / 1024 / 1024}MB 이하만 올릴 수 있습니다.`;
    return null;
  }
  if (longEdge > IMAGE_LIMITS.largeEdge) return "이미지 크기가 규칙과 다릅니다.";
  if (variants.some((v) => v.bytes > IMAGE_LIMITS.encodedBytes)) return "변환 결과가 너무 큽니다.";
  const small = smallVariantSize(large.width, large.height);
  if (!small) return variants.length === 1 ? null : "변형 정보가 올바르지 않습니다.";
  if (variants.length !== 2 || variants[0].width !== small.width || variants[0].height !== small.height) {
    return "작은 변형 크기가 규칙과 다릅니다.";
  }
  return null;
}

async function presignAll(storage: ImageStorage, mime: string, variants: ImageVariant[]) {
  return Promise.all(
    variants.map((v) => storage.presignPut(v.key, mime, IMAGE_CACHE_CONTROL, IMAGE_LIMITS.presignSeconds)),
  );
}

async function deleteObjects(storage: ImageStorage, variants: ImageVariant[]) {
  await Promise.all(variants.map((v) => storage.delete(v.key)));
}

async function findPending(imageId: unknown) {
  if (!isImageId(imageId)) return null;
  const row = await db.image.findUnique({ where: { id: imageId } });
  return row && row.status === "PENDING" ? { ...row, variants: row.variants as ImageVariant[] } : null;
}

/** 1단계: 업로드 신청. Image(PENDING) 행을 만들고 변형별 presigned PUT을 돌려준다 */
export async function createImageUpload(input: { mime: string; variants: VariantRequest[] }): Promise<UploadTicket | UploadFailure> {
  if (!(await isAdmin())) return unauthorized();
  const s = storageOrFail();
  if ("ok" in s) return s;

  const problem = validateRequest(input?.mime, input?.variants);
  if (problem) return fail("invalid", problem);

  const pending = await db.image.count({ where: { status: "PENDING" } });
  if (pending >= IMAGE_LIMITS.maxPending) {
    return fail("invalid", "확인되지 않은 업로드가 너무 많습니다. 잠시 뒤(정리 작업 후) 다시 시도해 주세요.");
  }

  const mime = input.mime as Parameters<typeof imageKey>[4];
  const id = randomUUID().replace(/-/g, "");
  const now = new Date();
  const variants: ImageVariant[] = input.variants.map((v) => ({
    key: imageKey(id, now, v.width, v.height, mime),
    width: v.width,
    height: v.height,
    bytes: v.bytes,
  }));
  const large = variants[variants.length - 1];

  await db.image.create({
    data: { id, mime, width: large.width, height: large.height, bytes: large.bytes, variants, createdAt: now },
  });
  return { ok: true, imageId: id, uploads: await presignAll(s.storage, mime, variants) };
}

/** presigned URL 재발급(만료·네트워크 오류 후 재시도). 같은 imageId·키를 유지한다 */
export async function renewImageUpload(imageId: string): Promise<UploadTicket | UploadFailure> {
  if (!(await isAdmin())) return unauthorized();
  const s = storageOrFail();
  if ("ok" in s) return s;
  const row = await findPending(imageId);
  if (!row) return fail("not_found", "업로드 정보를 찾을 수 없습니다. 다시 올려 주세요.");
  return { ok: true, imageId: row.id, uploads: await presignAll(s.storage, row.mime, row.variants) };
}

/** 업로드 확인: 모든 변형을 HEAD로 확인해 크기·형식이 신청과 같으면 READY. 다르면 위조로 보고 지운다 */
export async function completeImageUpload(imageId: string): Promise<UploadedImage | UploadFailure> {
  if (!(await isAdmin())) return unauthorized();
  const s = storageOrFail();
  if ("ok" in s) return s;
  const row = await findPending(imageId);
  if (!row) return fail("not_found", "업로드 정보를 찾을 수 없습니다. 다시 올려 주세요.");

  const heads = await Promise.all(row.variants.map((v) => s.storage.head(v.key)));
  const mismatch = heads.some((h, i) => !h || h.size !== row.variants[i].bytes || h.contentType !== row.mime);
  if (mismatch) {
    await deleteObjects(s.storage, row.variants);
    await db.image.delete({ where: { id: row.id } });
    return fail("mismatch", "올라간 파일이 신청 내용과 달라 삭제했습니다. 다시 올려 주세요.");
  }

  await db.image.update({ where: { id: row.id }, data: { status: "READY" } });
  const large = row.variants[row.variants.length - 1];
  return { ok: true, url: `${s.base}/${large.key}`, width: large.width, height: large.height };
}

/** 취소: 올라간 객체(있으면)와 PENDING 행을 지운다. DeleteObject는 무료 */
export async function cancelImageUpload(imageId: string): Promise<{ ok: true } | UploadFailure> {
  if (!(await isAdmin())) return unauthorized();
  const s = storageOrFail();
  if ("ok" in s) return s;
  const row = await findPending(imageId);
  if (!row) return { ok: true };
  await deleteObjects(s.storage, row.variants);
  await db.image.delete({ where: { id: row.id } });
  return { ok: true };
}
