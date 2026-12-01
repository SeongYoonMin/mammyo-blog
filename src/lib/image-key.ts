/**
 * 업로드 이미지의 키 규칙·크기 계산·URL 해석 (docs/image-upload/01-plan.md 2.4, 2.6).
 *
 * 순수 함수만 둔다. 브라우저(변환·업로더), 서버 액션(검증), 렌더링(srcset), 저장 동기화가 같은 규칙을 쓴다.
 * 키: p/{yyyy}/{mm}/{imageId}-{w}x{h}.{ext}  — 크기를 키에 넣어 렌더링 때 DB 없이 width/height를 붙인다.
 */

export const IMAGE_LIMITS = {
  /** 원본 파일 상한(변환 전) */
  originalBytes: 40 * 1024 * 1024,
  /** 변환 결과(WebP/JPEG) 변형 하나의 상한 */
  encodedBytes: 10 * 1024 * 1024,
  /** GIF는 변환 없이 원본 그대로 올린다 (D5) */
  gifBytes: 8 * 1024 * 1024,
  /** 큰 변형의 긴 변 */
  largeEdge: 2400,
  /** 작은 변형의 긴 변 (D2). 큰 변형의 긴 변이 이보다 크면 만든다 */
  smallEdge: 1440,
  /** GIF 원본 크기 상한(픽셀) */
  gifMaxEdge: 8192,
  /** PENDING 행이 이만큼 쌓이면 새 신청을 거부한다 */
  maxPending: 50,
  /** presigned URL 만료(초) */
  presignSeconds: 300,
} as const;

/** WebP 품질 (D7) */
export const WEBP_QUALITY = 0.82;
/** WebP 인코딩을 못 하는 브라우저의 대체 JPEG 품질 */
export const JPEG_FALLBACK_QUALITY = 0.85;

export const IMAGE_CACHE_CONTROL = "public, max-age=31536000, immutable";

export const OUTPUT_EXT = { "image/webp": "webp", "image/jpeg": "jpg", "image/gif": "gif" } as const;
export type OutputMime = keyof typeof OUTPUT_EXT;
export const isOutputMime = (m: string): m is OutputMime => m in OUTPUT_EXT;

export type ImageVariant = { key: string; width: number; height: number; bytes: number };

/** 긴 변을 edge로 맞춘 크기(확대하지 않음). 클라이언트 변환과 서버 검증·렌더링이 같은 반올림을 쓴다 */
export function fitLongEdge(width: number, height: number, edge: number) {
  const long = Math.max(width, height);
  if (long <= edge) return { width, height };
  const scale = edge / long;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** 큰 변형 크기에서 작은 변형 크기를 계산. 작은 변형이 없으면 null (작은 이미지) */
export function smallVariantSize(width: number, height: number) {
  if (Math.max(width, height) <= IMAGE_LIMITS.smallEdge) return null;
  return fitLongEdge(width, height, IMAGE_LIMITS.smallEdge);
}

export function imageKey(id: string, date: Date, width: number, height: number, mime: OutputMime) {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `p/${yyyy}/${mm}/${id}-${width}x${height}.${OUTPUT_EXT[mime]}`;
}

const keyPattern = /^p\/(\d{4})\/(\d{2})\/([a-z0-9]{16,40})-(\d{1,5})x(\d{1,5})\.(webp|jpg|gif)$/;

export type ParsedImageKey = { dir: string; id: string; width: number; height: number; ext: "webp" | "jpg" | "gif" };

export function parseImageKey(key: string): ParsedImageKey | null {
  const m = keyPattern.exec(key);
  if (!m) return null;
  return { dir: `p/${m[1]}/${m[2]}`, id: m[3], width: Number(m[4]), height: Number(m[5]), ext: m[6] as ParsedImageKey["ext"] };
}

const trimSlash = (s: string) => s.replace(/\/+$/, "");

/**
 * 공개 URL → 키 정보. base를 주면 그 주소 아래 URL만 인정한다.
 * base 없이 부르면 경로 끝이 키 규칙과 맞는지만 본다(커버 카드처럼 환경변수를 모르는 클라이언트 코드용).
 */
export function parseImageUrl(url: string, base?: string): (ParsedImageKey & { base: string }) | null {
  let key: string;
  let urlBase: string;
  if (base) {
    const prefix = `${trimSlash(base)}/`;
    if (!url.startsWith(prefix)) return null;
    urlBase = trimSlash(base);
    key = url.slice(prefix.length);
  } else {
    const i = url.search(/\/p\/\d{4}\/\d{2}\/[^/]+$/);
    if (i < 0) return null;
    urlBase = url.slice(0, i);
    key = url.slice(i + 1);
  }
  const parsed = parseImageKey(key);
  return parsed ? { ...parsed, base: urlBase } : null;
}

/**
 * 업로드 이미지 URL의 렌더링 속성. 작은 변형이 있으면 srcset을 만든다.
 * small: SNS 미리보기(og:image)처럼 작은 변형 하나가 필요할 때 쓴다(없으면 원본).
 */
export function imageRenderInfo(url: string, base?: string) {
  const p = parseImageUrl(url, base);
  if (!p) return null;
  const small = p.ext === "gif" ? null : smallVariantSize(p.width, p.height);
  const smallUrl = small ? `${p.base}/${p.dir}/${p.id}-${small.width}x${small.height}.${p.ext}` : null;
  return {
    src: url,
    width: p.width,
    height: p.height,
    srcset: small && smallUrl ? `${smallUrl} ${small.width}w, ${url} ${p.width}w` : null,
    small: small && smallUrl ? { url: smallUrl, ...small } : { url, width: p.width, height: p.height },
  };
}

/** 본문·커버 문자열에서 base 아래 업로드 이미지 id를 모은다(저장 때 Image↔Post 동기화) */
export function extractImageIds(texts: (string | null | undefined)[], base: string) {
  const escaped = trimSlash(base).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`${escaped}/(p/\\d{4}/\\d{2}/[a-z0-9]+-\\d+x\\d+\\.(?:webp|jpg|gif))`, "g");
  const ids = new Set<string>();
  for (const text of texts) {
    if (!text) continue;
    for (const m of text.matchAll(pattern)) {
      const parsed = parseImageKey(m[1]);
      if (parsed) ids.add(parsed.id);
    }
  }
  return [...ids];
}
