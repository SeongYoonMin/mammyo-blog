import { createHmac, randomBytes } from "node:crypto";
import path from "node:path";
import pg from "pg";

/*
 * 관리자 E2E 공용 도구 (docs/image-upload/01-plan.md 2.13).
 * - DB: 테스트 프로세스 환경변수의 DATABASE_URL(Neon dev 브랜치)에 pg로 직접 붙는다.
 *   src/lib/db.ts는 server-only라 테스트에서 import할 수 없다.
 * - 관리자 세션: Better Auth DB 세션 행 + 서명 쿠키(better-call: `${token}.${base64(HMAC-SHA256(secret, token))}`).
 */

export const AUTH_DIR = path.join(__dirname, "..", "playwright", ".auth");
export const ADMIN_STATE = path.join(AUTH_DIR, "admin.json");
export const RUN_FILE = path.join(AUTH_DIR, "run.json");
export const STORAGE_DIR = path.join(__dirname, "..", ".e2e-storage");
/** 테스트가 만드는 글 slug 접두사(정리 기준) */
export const E2E_SLUG_PREFIX = "e2e-img-";
/** 테스트 글의 태그(정리 기준) */
export const E2E_TAG = "e2e-images";

export type RunInfo = { sessionId: string; userId: string; createdUser: boolean; startedAt: string };

export async function dbClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL이 필요합니다(관리자 E2E).");
  const client = new pg.Client({ connectionString: url.replace(/sslmode=require\b/, "sslmode=verify-full") });
  await client.connect();
  return client;
}

export function signSessionCookie(token: string, secret: string) {
  const signature = createHmac("sha256", secret).update(token).digest("base64");
  return encodeURIComponent(`${token}.${signature}`);
}

export const randomId = (bytes = 16) => randomBytes(bytes).toString("hex");

// ── EXIF(회전·GPS)가 든 JPEG 만들기 ─────────────────────────────────────────────

/**
 * 빅엔디언 TIFF: IFD0 { Orientation=6(시계 90°), GPSInfo → GPS IFD { N 37°33'59", E 126°58'41" } }.
 * 결과 파일에 "Exif" 문자열과 GPS 값이 남는지로 제거 여부를 확인한다.
 */
function exifSegment(orientation: number) {
  const tiff = Buffer.alloc(140);
  tiff.write("MM", 0, "ascii");
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4);
  // IFD0 @8: 2 entries
  let o = 8;
  tiff.writeUInt16BE(2, o);
  o += 2;
  tiff.writeUInt16BE(0x0112, o); // Orientation
  tiff.writeUInt16BE(3, o + 2); // SHORT
  tiff.writeUInt32BE(1, o + 4);
  tiff.writeUInt16BE(orientation, o + 8);
  o += 12;
  tiff.writeUInt16BE(0x8825, o); // GPSInfo IFD pointer
  tiff.writeUInt16BE(4, o + 2); // LONG
  tiff.writeUInt32BE(1, o + 4);
  tiff.writeUInt32BE(38, o + 8);
  o += 12;
  tiff.writeUInt32BE(0, o); // next IFD
  // GPS IFD @38: 4 entries, data @92
  o = 38;
  tiff.writeUInt16BE(4, o);
  o += 2;
  const entry = (tag: number, type: number, count: number, value: (at: number) => void) => {
    tiff.writeUInt16BE(tag, o);
    tiff.writeUInt16BE(type, o + 2);
    tiff.writeUInt32BE(count, o + 4);
    value(o + 8);
    o += 12;
  };
  entry(1, 2, 2, (at) => tiff.write("N\0", at, "ascii"));
  entry(2, 5, 3, (at) => tiff.writeUInt32BE(92, at));
  entry(3, 2, 2, (at) => tiff.write("E\0", at, "ascii"));
  entry(4, 5, 3, (at) => tiff.writeUInt32BE(116, at));
  tiff.writeUInt32BE(0, o);
  const rationals = (at: number, values: number[]) =>
    values.forEach((v, i) => {
      tiff.writeUInt32BE(v, at + i * 8);
      tiff.writeUInt32BE(1, at + i * 8 + 4);
    });
  rationals(92, [37, 33, 59]);
  rationals(116, [126, 58, 41]);

  const payload = Buffer.concat([Buffer.from("Exif\0\0", "binary"), tiff]);
  const header = Buffer.alloc(4);
  header.writeUInt16BE(0xffe1, 0);
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, payload]);
}

/** 브라우저 canvas JPEG(SOI+APP0 JFIF…)에서 APP0을 빼고 SOI 바로 뒤에 EXIF APP1을 넣는다 */
export function withExif(jpeg: Buffer, orientation = 6) {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error("JPEG가 아닙니다");
  let rest = jpeg.subarray(2);
  if (rest[0] === 0xff && rest[1] === 0xe0) rest = rest.subarray(2 + rest.readUInt16BE(2));
  return Buffer.concat([jpeg.subarray(0, 2), exifSegment(orientation), rest]);
}
