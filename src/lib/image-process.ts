/**
 * 브라우저 이미지 처리 (docs/image-upload/01-plan.md 2.2). 클라이언트 컴포넌트에서만 쓴다.
 *
 * - createImageBitmap(imageOrientation: "from-image")로 EXIF 회전을 반영해 디코드하고
 *   canvas에 다시 그려 WebP(0.82)로 인코딩한다. 다시 인코딩하므로 EXIF·GPS·XMP가 남지 않는다.
 * - 변형: 긴 변 2400(원본보다 크게 만들지 않음)과, 그 결과가 1440보다 크면 1440.
 * - GIF는 애니메이션을 지키기 위해 변환 없이 원본 그대로(8 MB까지). GIF 형식에는 EXIF가 없다.
 * - SVG는 받지 않는다(스크립트를 담을 수 있음).
 */
import {
  IMAGE_LIMITS,
  JPEG_FALLBACK_QUALITY,
  WEBP_QUALITY,
  fitLongEdge,
  smallVariantSize,
  type OutputMime,
} from "./image-key";

export class ImageProcessError extends Error {}

export type ProcessedImage = {
  mime: OutputMime;
  /** 작은 것부터 */
  variants: { blob: Blob; width: number; height: number }[];
};

const MB = 1024 * 1024;

function newCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImageProcessError("이 브라우저에서 이미지를 변환할 수 없습니다.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
}

/** 한 번에 크게 줄이면 계단 현상이 생기므로 1/2보다 많이 줄일 때는 절반씩 단계 축소한다 */
function resize(source: CanvasImageSource, sw: number, sh: number, width: number, height: number) {
  let current: CanvasImageSource = source;
  let cw = sw;
  let ch = sh;
  while (cw / 2 > width && ch / 2 > height) {
    const step = newCanvas(Math.round(cw / 2), Math.round(ch / 2));
    step.ctx.drawImage(current, 0, 0, cw, ch, 0, 0, step.canvas.width, step.canvas.height);
    current = step.canvas;
    cw = step.canvas.width;
    ch = step.canvas.height;
  }
  const out = newCanvas(width, height);
  out.ctx.drawImage(current, 0, 0, cw, ch, 0, 0, width, height);
  return out.canvas;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new ImageProcessError("이미지를 인코딩하지 못했습니다."))), type, quality),
  );

/** WebP로 인코딩. 브라우저가 WebP를 못 만들면(toBlob이 PNG를 돌려줌) JPEG로 대체 */
async function encode(canvas: HTMLCanvasElement, preferJpeg: boolean): Promise<Blob> {
  if (!preferJpeg) {
    const webp = await toBlob(canvas, "image/webp", WEBP_QUALITY);
    if (webp.type === "image/webp") return webp;
  }
  return toBlob(canvas, "image/jpeg", JPEG_FALLBACK_QUALITY);
}

async function decode(file: Blob) {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ImageProcessError("이 브라우저에서 열 수 없는 형식입니다. JPEG/PNG/WebP로 바꿔 주세요.");
  }
}

const isSvg = (file: File) => file.type === "image/svg+xml" || /\.svgz?$/i.test(file.name);
const isGif = (file: File) => file.type === "image/gif";

export async function processImage(file: File): Promise<ProcessedImage> {
  if (isSvg(file)) throw new ImageProcessError("SVG는 올릴 수 없습니다. PNG나 WebP로 내보내 올려 주세요.");
  if (file.type && !file.type.startsWith("image/")) throw new ImageProcessError("이미지 파일만 올릴 수 있습니다.");
  if (file.size > IMAGE_LIMITS.originalBytes) {
    throw new ImageProcessError(`원본이 ${IMAGE_LIMITS.originalBytes / MB}MB를 넘습니다.`);
  }

  if (isGif(file)) {
    if (file.size > IMAGE_LIMITS.gifBytes) throw new ImageProcessError(`GIF는 ${IMAGE_LIMITS.gifBytes / MB}MB 이하만 올릴 수 있습니다.`);
    const bitmap = await decode(file); // 첫 프레임으로 크기만 얻는다
    const { width, height } = bitmap;
    bitmap.close();
    return { mime: "image/gif", variants: [{ blob: file, width, height }] };
  }

  const bitmap = await decode(file);
  try {
    const large = fitLongEdge(bitmap.width, bitmap.height, IMAGE_LIMITS.largeEdge);
    const small = smallVariantSize(large.width, large.height);
    const largeCanvas = resize(bitmap, bitmap.width, bitmap.height, large.width, large.height);
    const largeBlob = await encode(largeCanvas, false);
    const preferJpeg = largeBlob.type === "image/jpeg";
    const variants = [{ blob: largeBlob, ...large }];
    if (small) {
      const smallCanvas = resize(largeCanvas, large.width, large.height, small.width, small.height);
      variants.unshift({ blob: await encode(smallCanvas, preferJpeg), ...small });
    }
    return { mime: preferJpeg ? "image/jpeg" : "image/webp", variants };
  } finally {
    bitmap.close();
  }
}

export class UploadHttpError extends Error {
  constructor(readonly status: number) {
    super(status === 0 ? "네트워크 오류" : `업로드 실패 (${status})`);
  }
}

/** presigned PUT. XHR을 써서 진행률을 받고 AbortSignal로 취소한다 */
export function putWithProgress(
  url: string,
  headers: Record<string, string>,
  body: Blob,
  onProgress: (loaded: number) => void,
  signal: AbortSignal,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new UploadHttpError(xhr.status)));
    xhr.onerror = () => reject(new UploadHttpError(0));
    xhr.onabort = () => reject(new DOMException("취소됨", "AbortError"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}
