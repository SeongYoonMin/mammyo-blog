# 01. 블로그 이미지 업로드·저장·전송 기획 (Cloudflare R2)

- 작성: 기획팀 (task_bccb85720b76), 2026-12-01
- 상태: **기획안. 사용자 승인 후 구현한다.**
- 범위: 관리자 글쓰기 화면의 이미지 업로드, R2 저장, 공개 페이지 전송, 정리·백업·테스트

---

## 0. 요약

| 항목 | 권장안 |
|---|---|
| 업로드 경로 | 브라우저에서 변환한 뒤 **presigned PUT으로 R2 S3 엔드포인트에 직접 업로드**. Vercel 함수는 서명과 확인만 한다(요청 본문 수 KB) |
| 클라이언트 처리 | 라이브러리 없이 `createImageBitmap` + `<canvas>` → WebP. 다시 인코딩하므로 EXIF·GPS가 남지 않는다. 변형은 **2개**(긴 변 1440px, 2400px) |
| R2 클라이언트 | **`aws4fetch`**(Cloudflare 공식 예제, fetch 기반, 의존성 없음) |
| 공개 전송 | **커스텀 도메인**(예: `img.<블로그 도메인>`)과 Cloudflare 캐시. r2.dev는 끈다 |
| 캐시 | 내용이 바뀌면 키도 새로 생기므로 `Cache-Control: public, max-age=31536000, immutable` |
| 객체 키 | 서버가 만든다. `p/{yyyy}/{mm}/{id}-{w}x{h}.webp` 형태로 **크기를 키에 넣어** 렌더링 때 DB 조회 없이 width/height를 붙인다 |
| DB | `Image` 모델 1개 추가, `Post`와 다대다(본문·커버에서 쓰는 이미지를 저장 때 동기화) |
| 본문 렌더링 | `enhancePostHtml`(이미 `"use cache"`)에서 `<img>`에 width/height·`loading="lazy"`·`decoding="async"`·srcset 부여. next/image는 쓰지 않는다 |
| 정리 | Vercel Cron 하루 1회: 미완료 업로드는 24시간, 어느 글에도 안 쓰인 이미지는 7일 뒤 삭제 |
| 비용 | 예시 규모(이미지 1,000장, 월 1만 명)에서 **R2 무료 구간 안**, Vercel Image Optimization 사용 0 |
| E2E | 저장소를 어댑터로 감싸 테스트에서는 **로컬 가짜 저장소**를 쓴다. 관리자 인증은 테스트 DB에 세션을 심는 방식 |

---

## 1. 사실 확인 (출처)

확인일 2026-12-01. "미확인"은 공식 문서에서 찾지 못했거나 문서끼리 어긋나 구현 때 다시 확인해야 하는 항목이다.

### 1.1 Cloudflare R2

| 사실 | 출처 |
|---|---|
| Standard 저장 $0.015/GB-월, Class A $4.50/백만 건, Class B $0.36/백만 건 | https://developers.cloudflare.com/r2/pricing/ |
| 무료 구간(월): 저장 10 GB-월, Class A 100만 건, Class B 1,000만 건. Standard 저장에만 적용 | 같은 문서 |
| Egress 무료(Workers API, S3 API, r2.dev로 직접 나가는 트래픽) | 같은 문서 |
| Class A: PutObject, CopyObject, ListObjects, 멀티파트 계열. Class B: GetObject, HeadObject, HeadBucket. **무료**: DeleteObject, DeleteBucket, AbortMultipartUpload | 같은 문서 |
| 과금은 백만 건 단위 올림. 401·인증 관련 403은 과금 안 함. 인증 뒤 실패한 PutObject(412, 400 BadDigest)는 Class A로 과금 | 같은 문서 |
| 커스텀 도메인에서 **캐시 적중 요청이 Class B로 과금되는지** | **미확인**(pricing·public-buckets 문서에 언급 없음). 캐시 적중은 보통 R2까지 가지 않지만 문서로는 확인하지 못함 |
| presigned URL 지원 메서드: GET, HEAD, PUT, DELETE. **POST(HTML 폼 업로드, presigned POST policy)는 미지원** | https://developers.cloudflare.com/r2/api/s3/presigned-urls/ |
| 만료: 1초 ~ 7일(604,800초) | 같은 문서 |
| presigned URL은 **S3 API 도메인(`<ACCOUNT_ID>.r2.cloudflarestorage.com`)에서만** 동작하고 커스텀 도메인에서는 쓸 수 없다 | 같은 문서 |
| SDK에서 ContentType을 지정하면 서명에 포함되고, 다른 Content-Type으로 올리면 `403 SignatureDoesNotMatch` | 같은 문서 |
| aws4fetch로 Content-Type을 서명하려면 `allHeaders: true`가 필요하다(presigned-urls 문서). aws4fetch 예제 문서의 코드에는 이 옵션이 없어 **두 문서가 어긋난다** → 구현 때 실제 서명 결과로 확인 | 같은 문서, https://developers.cloudflare.com/r2/examples/aws/aws4fetch/ |
| presigned URL은 R2 호출 없이 로컬에서 SigV4로 만든다 | presigned-urls 문서 |
| presigned PUT에서 **최대 크기(Content-Length 범위)를 강제하는 방법** | **미확인**. POST policy(content-length-range)가 없으므로 presigned PUT만으로는 상한을 보장할 수 없다고 보고 설계한다(업로드 뒤 HEAD로 검사) |
| CORS: 대시보드(버킷 → Settings → CORS Policy) 또는 `npx wrangler r2 bucket cors set <BUCKET> --file cors.json`. 대시보드 JSON 예: `AllowedOrigins`, `AllowedMethods: ["PUT"]`, `AllowedHeaders: ["Content-Type"]`, `ExposeHeaders: ["ETag"]`, `MaxAgeSeconds` | https://developers.cloudflare.com/r2/buckets/cors/ |
| wrangler용 파일 형식은 대시보드와 다르다(`{"rules":[{"allowed":{"origins":[...],"methods":[...]}}]}`) | 같은 문서 |
| Origin에 경로 불가, 패턴당 `*` 하나, 포트 와일드카드 불가. 만료된 presigned URL은 CORS 헤더 없이 `403 ExpiredRequest`를 돌려준다(브라우저에서는 CORS 오류처럼 보인다) | 같은 문서 |
| r2.dev 공개 접근은 **속도 제한이 있고 개발용**. 캐시·접근 제어·WAF는 커스텀 도메인에서만 | https://developers.cloudflare.com/r2/buckets/public-buckets/ |
| 커스텀 도메인은 **R2 버킷과 같은 Cloudflare 계정에 zone으로 추가된 도메인**이어야 한다(Cloudflare 밖 도메인은 partial/CNAME 설정) | 같은 문서 |
| 커스텀 도메인 캐시: 기본적으로 일부 파일 형식만 캐시하며, 모두 캐시하려면 Cache Everything 규칙이 필요. Smart Tiered Cache 권장 | 같은 문서 |
| `.webp`가 기본 캐시 대상 확장자인지 | **미확인**(이 문서에 목록 없음). 구현 때 Cache Rule로 명시해 기본값에 의존하지 않는다 |
| S3 API 리전은 `auto`, 엔드포인트 `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` | https://developers.cloudflare.com/r2/api/s3/api/ |
| PutObject는 Content-Type, Cache-Control, Content-Disposition 등 시스템 메타데이터를 지원. ACL 헤더·태깅은 미지원 | 같은 문서 |
| `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`, `aws4fetch` 둘 다 공식 예제가 있다 | https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/ , https://developers.cloudflare.com/r2/examples/aws/aws4fetch/ |
| 최신 AWS SDK v3의 기본 체크섬 계산이 R2와 충돌한다는 이야기 | **미확인**(공식 R2 문서에 언급 없음). aws4fetch를 고르면 해당 없음 |
| 수명 주기 규칙: 접두사별 N일 뒤 삭제, 미완료 멀티파트 중단 가능. 버킷 기본 규칙으로 멀티파트는 7일 뒤 만료. 삭제는 보통 24시간 안에 일어남 | https://developers.cloudflare.com/r2/buckets/object-lifecycles/ |

### 1.2 Vercel

| 사실 | 출처 |
|---|---|
| 함수 요청 본문 기본 **4.5 MB**. 초과 시 `413 FUNCTION_PAYLOAD_TOO_LARGE`. 응답도 4.5 MB(스트리밍 제외). 20 MiB는 Pro 이상에서 조건부 베타 | https://vercel.com/docs/functions/limitations |
| Image Optimization Hobby 월 포함량: 변환 5K, 캐시 읽기 300K, 캐시 쓰기 100K. 초과하면 **새 이미지는 402 오류**(기존 캐시는 유지), Hobby는 초과 과금 없음 | https://vercel.com/docs/image-optimization/limits-and-pricing |
| 변환은 캐시 MISS·STALE마다 센다. 원본당 최대 8192px, 결과 10 MB | 같은 문서 |
| 최적화 결과의 캐시 유지 기간 | **미확인**(이 문서에 없음. 이 기획은 Image Optimization을 쓰지 않으므로 영향 없음) |
| Cron(Hobby): 프로젝트당 100개, **하루 1회까지**, 실행 시각 ±59분 | https://vercel.com/docs/cron-jobs/usage-and-pricing |
| Cron 보호: `CRON_SECRET` 환경변수를 두면 `Authorization: Bearer <값>`으로 호출된다. 불일치 시 401 반환 | https://vercel.com/docs/cron-jobs/manage-cron-jobs |

### 1.3 Next.js 16 (로컬 문서 `node_modules/next/dist/docs/`, next 16.4.6)

| 사실 | 출처 |
|---|---|
| Server Action 요청 본문 기본 상한 **1 MB**. `experimental.serverActions.bodySizeLimit`로 변경(멀티파트 오버헤드 10~20 KB 여유 권장) | `01-app/03-api-reference/05-config/01-next-config-js/serverActions.md` |
| Server Action은 Origin과 Host를 비교해 CSRF를 막는다. 다만 **렌더링 단계의 권한 확인은 보안 경계가 아니므로 액션마다 인증·검증**해야 한다 | `01-app/02-guides/server-actions.md` |
| `images.remotePatterns`: 허용한 외부 경로만 최적화, 나머지는 400. protocol·port·pathname·search를 생략하면 `**`로 간주되므로 명시 권장. 리다이렉트는 다시 검사하지 않음 | `01-app/03-api-reference/02-components/image.md` |
| Next 16 변경: `images.qualities` 기본 `[75]`(필수), `minimumCacheTTL` 기본 4시간, `imageSizes`에서 16 제거, 쿼리스트링 붙은 로컬 이미지는 `localPatterns.search` 필요 | `01-app/02-guides/upgrading/version-16.md` |
| SVG는 최적화하지 않으며 `dangerouslyAllowSVG` 기본 false. 애니메이션 GIF·SVG는 `unoptimized` 권장 | `image.md` |
| 캐시 컴포넌트와의 관계: next/image와 업로드 자체는 `"use cache"`와 직접 관계없다. 다만 이 저장소의 글 상세는 정적 출력이고 `enhancePostHtml`이 `"use cache"` + `cacheLife("max")`이므로, **본문 가공은 입력 HTML에만 의존해야** 캐시 결과가 맞다(DB 조회·현재 시각 사용 금지) | 저장소 `src/components/post-html.ts`, `docs/site-design/03-implementation.md` |

결론:
- 업로드 바이트를 Server Action이나 Route Handler로 받으면 1 MB(액션)·4.5 MB(Vercel) 상한에 걸린다. **브라우저 → R2 직접 업로드**가 맞다.
- presigned URL은 S3 엔드포인트 전용이므로 **업로드 호스트(`*.r2.cloudflarestorage.com`)와 공개 호스트(커스텀 도메인)가 다르다**. CORS는 업로드 쪽에만 필요하다.
- presigned PUT은 크기 상한을 보장하지 못한다고 보고 **업로드 완료 뒤 서버에서 HEAD로 검사**한다.

---

## 2. 설계

### 2.1 업로드 흐름

```
관리자 브라우저                     Next 서버(Server Action)              R2(S3 API)
     │ 1. 드롭/붙여넣기/파일 선택
     │ 2. 형식·원본 크기 1차 검사
     │ 3. 디코드→회전 반영→리사이즈→WebP (1440, 2400)
     │ 4. 본문 커서에 자리표시 삽입 "![업로드 중…](#upload-<임시ID>)"
     │── 5. createImageUpload({mime, width, height, sizes:[bytes…]}) ─▶│
     │                                   requireAdmin, 검사
     │                                   Image(PENDING) 생성, 키 생성
     │                                   presigned PUT 2개(만료 5분, Content-Type·Cache-Control 서명)
     │◀──────────── {imageId, uploads:[{url, headers}]} ───────────────│
     │── 6. PUT ×2 (XHR: 진행률, abort 가능) ─────────────────────────────────────────▶│
     │── 7. completeImageUpload(imageId) ─────────────────────────────▶│
     │                                   HeadObject ×2 ─────────────────────────────▶│
     │                                   크기·Content-Type 확인 → READY
     │◀──────────── {url, srcset, width, height} ──────────────────────│
     │ 8. 자리표시를 "![이미지 설명](https://img.…/p/2026/12/<id>-2400x1600.webp)"로 교체
     │ 9. 글 저장(savePost) 때 본문·커버 URL을 파싱해 Image↔Post 연결 동기화
```

- 여러 장을 한 번에 넣으면 장마다 독립적으로 위 흐름을 돈다. 동시 처리는 2장으로 제한한다(메모리·회선).
- 업로드 UI: 본문 textarea 아래 "업로드 중" 목록(파일명, 진행률, 취소·재시도 버튼). 삽입 뒤 `이미지 설명` 부분을 선택 상태로 두어 바로 alt를 입력하게 한다. 파일명은 alt로 쓰지 않는다.
- **alt는 DB에 저장하지 않는다.** 본문 Markdown이 원본이고, 같은 이미지를 다른 글에서 다른 alt로 쓸 수 있기 때문이다.
- Server Action으로 오가는 데이터는 수백 바이트라 1 MB 상한 설정을 바꿀 필요가 없다.

실패·재시도·취소:

| 상황 | 처리 |
|---|---|
| 3단계 디코드 실패(브라우저가 못 여는 HEIC 등) | 업로드하지 않고 "이 브라우저에서 열 수 없는 형식입니다. JPEG/PNG/WebP로 바꿔 주세요." 표시 |
| 5단계 검사 실패·세션 만료 | 자리표시 제거, 메시지 표시. 세션 만료면 로그인 링크 |
| 6단계 네트워크 오류·5xx | 1초 뒤 자동 재시도 1회. 그래도 실패하면 "재시도" 버튼. 재시도는 같은 imageId로 presigned URL만 다시 받는다(`renewImageUpload`) |
| 6단계 403 ExpiredRequest(5분 초과) | presigned URL 재발급 후 재시도. 브라우저에는 CORS 오류(상태 코드 0)로 보이므로 상태 코드 0도 재발급 대상으로 본다 |
| 7단계 크기·형식 불일치 | 객체·행 삭제, 오류 표시(위조 시도로 간주) |
| 사용자가 취소 | XHR abort → `cancelImageUpload(imageId)`가 객체(있으면)와 행 삭제. DeleteObject는 무료 |
| 탭을 닫음·저장하지 않고 이탈 | PENDING 행이 남는다 → 정리 작업이 24시간 뒤 삭제(2.8) |
| 업로드만 하고 글은 저장하지 않음 | READY지만 어느 글에도 연결되지 않음 → 7일 뒤 삭제 |

### 2.2 클라이언트 이미지 처리

- **라이브러리 없이 브라우저 기본 API**를 쓴다(★). `createImageBitmap(file, { imageOrientation: "from-image" })`로 EXIF 회전을 반영해 디코드하고, `OffscreenCanvas`(없으면 `<canvas>`)에 그려 `convertToBlob`/`toBlob("image/webp", 0.82)`로 인코딩한다.
  - 리사이즈 품질: 한 번에 크게 줄이면 계단 현상이 생기므로 `imageSmoothingQuality = "high"`를 쓰고, 축소 비율이 1/2보다 작으면 절반씩 단계 축소한다.
  - 변형: 긴 변 2400px(원본이 더 작으면 원본 크기 그대로, 확대하지 않음)과 1440px. 원본이 1440px 이하이면 변형 1개.
  - 캔버스에 다시 그려 인코딩하므로 **EXIF·GPS·XMP가 결과에 남지 않는다.** E2E에서 결과 바이트에 `Exif` 청크가 없는지 확인한다(2.13).
  - 브라우저가 WebP 인코딩을 지원하지 않으면 `toBlob`이 PNG를 돌려준다(Blob의 `type`으로 판별). 이때는 JPEG(0.85)로 대체한다. 관리자는 데스크톱 Chrome을 주로 쓰므로 드문 경우다. Safari의 WebP 인코딩 지원 여부는 **미확인**이며 대체 경로로 흡수한다.
- 라이브러리 대안: `browser-image-compression`, `pica`는 위 기능을 감싸거나 리사이즈 품질을 높이지만, 블로그 규모에서는 기본 API로 충분하고 번들·의존성이 늘어난다. 결과가 눈에 띄게 뭉개지면 그때 `pica` 도입을 검토한다.
- 입력 허용: `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/avif`(브라우저가 디코드할 수 있을 때). 원본 파일 상한 **40 MB**(폰 사진·4K 스크린숏 여유). HEIC는 브라우저가 디코드하면 허용, 못 하면 위 오류.
- **애니메이션 GIF**: 캔버스를 거치면 첫 프레임만 남는다. 정책(★): GIF는 **변환 없이 원본 그대로** 올리고 상한 8 MB. GIF 형식에는 EXIF가 없어 위치 정보 문제가 없다. 크기는 첫 프레임 디코드로 얻는다. srcset 없음. 애니메이션 WebP·APNG는 구분하지 않고 정지 이미지로 변환된다(안내 문구에 명시).
- **SVG는 허용하지 않는다.** SVG는 스크립트를 담을 수 있고(Next 문서도 같은 이유로 기본 거부), 이 블로그에서 필요성이 낮다. 다이어그램은 PNG/WebP로 내보내 올린다.

### 2.3 R2 클라이언트 라이브러리

| 안 | 장점 | 단점 |
|---|---|---|
| ★ `aws4fetch` | Cloudflare 공식 예제. fetch·SubtleCrypto만 사용, 의존성 없음, 작음. 필요한 작업(PUT 서명, HEAD, DELETE, 목록)이 단순 HTTP | 응답 XML 파싱을 직접 해야 함(목록 조회 때). `allHeaders` 관련 문서 불일치를 구현 때 확인 |
| `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` | 타입·기능 완비, 예제 많음 | 패키지가 크고 하위 의존성이 많음. SDK 버전별 R2 호환 문제 가능성(미확인) |

쓰는 연산이 presign PUT, HeadObject, DeleteObject, (점검·백업용) ListObjectsV2뿐이라 `aws4fetch`로 충분하다. 서버 전용 모듈(`import "server-only"`)로 감싸 클라이언트 번들에 비밀키가 들어가지 않게 한다.

### 2.4 객체 키·공개 도메인·캐시 헤더

- 키: `p/{yyyy}/{mm}/{imageId}-{w}x{h}.{ext}`
  - `imageId`는 서버가 만든 cuid. 클라이언트는 키를 정하지 못한다.
  - `{w}x{h}`를 넣는 이유: 공개 렌더링에서 DB 조회 없이 width/height를 알 수 있다(2.6). 같은 이미지의 1440 변형은 `…-1440x960.webp`.
  - 원래 파일명은 키에 넣지 않는다(개인정보, 한글 인코딩 문제. 예: `IMG_20261201_집앞.jpg`).
- 공개 URL: `https://img.<블로그 도메인>/p/…` (★ 커스텀 도메인). 환경변수 `R2_PUBLIC_BASE_URL`로 둔다.
- `Cache-Control: public, max-age=31536000, immutable`을 presigned PUT 서명에 포함해 객체 메타데이터로 저장한다. 내용이 바뀌면 새 업로드로 키가 바뀌므로 무효화가 필요 없다.
- 커스텀 도메인 zone에서 Cache Rule로 `img.` 호스트 전체를 "Eligible for cache"로 지정한다(기본 캐시 확장자 목록에 의존하지 않기 위해). Smart Tiered Cache를 켠다.
- 선택: Transform Rule로 응답에 `X-Content-Type-Options: nosniff` 추가.

### 2.5 DB 스키마 초안

```prisma
enum ImageStatus {
  PENDING // presigned URL 발급됨, 업로드 확인 전
  READY   // HEAD 확인 끝, 본문에 쓸 수 있음
}

model Image {
  id        String      @id @default(cuid())
  status    ImageStatus @default(PENDING)
  mime      String      // image/webp | image/jpeg | image/gif
  width     Int         // 가장 큰 변형 기준
  height    Int
  bytes     Int         // 가장 큰 변형 크기
  variants  Json        // [{ key, width, height, bytes }] — 작은 것부터
  posts     Post[]      // 본문 또는 커버에서 쓰는 글(저장 때 동기화)
  createdAt DateTime    @default(now())
  updatedAt DateTime    @updatedAt

  @@index([status, createdAt])
}

model Post {
  // 기존 필드 유지
  images Image[]
}
```

- **연결 방식(★): 암시적 다대다**(`_ImageToPost`). `upsertPost`에서 본문과 `coverImage`에 들어 있는 `R2_PUBLIC_BASE_URL` 아래 URL을 정규식으로 찾아 `imageId`를 뽑고 `images: { set: [...] }`로 맞춘다. 같은 이미지를 여러 글에서 써도 된다.
  - 대안: `Image.postId` 단일 FK(재사용 불가, 단순) 또는 연결 없이 정리 때마다 전체 본문 스캔(스키마 최소, "어느 글에서 쓰는지" 조회 불가). 결정 D6.
- `Post.coverImage`는 계속 **문자열 URL**로 둔다(외부 URL도 허용하는 기존 계약 유지). 업로드 이미지면 위 동기화로 연결된다.
- 마이그레이션 영향: 새 테이블 2개(`Image`, `_ImageToPost`)와 enum 1개 추가뿐이고 기존 행은 바뀌지 않는다. 기존 외부 URL 이미지는 그대로 동작한다. Neon 개발 브랜치에서 `prisma migrate dev --name image_upload`로 먼저 적용하고, 운영은 기존 빌드 스크립트의 `prisma migrate deploy`로 반영된다.
- 공개 읽기 쿼리(`posts.ts`의 `getPostBySlug` 등)는 바뀌지 않는다(렌더링이 키에서 크기를 읽으므로).

### 2.6 본문 렌더링

현재 구조: `getPostBySlug`가 `marked.parse` → 상세 페이지가 `enhancePostHtml(html)`(`"use cache"`, `cacheLife("max")`)로 후처리 → `dangerouslySetInnerHTML`.

방법(★): `enhancePostHtml`에 `<img>` 변환 단계를 하나 더 둔다. `posts.ts`의 읽기 함수는 바꾸지 않는다.

```
<img src="https://img.example.com/p/2026/12/ckx…-2400x1600.webp" alt="설명">
  ↓ (src가 R2_PUBLIC_BASE_URL 아래이고 키에 -{w}x{h}가 있을 때)
<img src="…-2400x1600.webp"
     srcset="…-1440x960.webp 1440w, …-2400x1600.webp 2400w"
     sizes="(min-width: 760px) 680px, 100vw"
     width="2400" height="1600" alt="설명" loading="lazy" decoding="async">
```

- 크기는 **URL에서만** 읽는다 → 함수가 입력 HTML에만 의존하므로 `"use cache"` 결과가 그대로 맞다. 1440 변형이 있는지는 키 규칙으로 계산한다(긴 변 > 1440일 때만 존재). `R2_PUBLIC_BASE_URL`은 빌드 때 고정되는 환경변수라 캐시 키에 영향을 주지 않는다.
- 외부 URL 이미지는 지금처럼 두되 `loading="lazy" decoding="async"`만 붙인다(크기를 모르므로 width/height 없음).
- 상세 페이지 첫 화면은 제목·메타가 차지하므로 본문 이미지는 모두 lazy로 둔다.
- CSS: `.post-body img`에 `max-width: 100%; height: auto;`가 있어야 width/height 속성이 비율만 예약하고 레이아웃을 넘치지 않는다(`globals.css` 411행 규칙 확인·보완).
- marked의 `renderer.image`를 바꾸는 방법도 있지만 `posts.ts` 수정이 필요하고 이미 후처리 파이프라인이 있으므로 같은 곳에 둔다.
- **next/image를 쓰지 않는 이유**: 본문은 HTML 문자열이라 컴포넌트를 쓸 수 없고, 이미 클라이언트에서 크기별 WebP를 만들었으므로 Vercel 변환(Hobby 월 5K, 초과 시 402)이 필요 없다. 따라서 `images.remotePatterns` 설정도 필요 없다. 커버 카드(`PostCover`)도 지금처럼 `<img>`를 쓰고, 업로드 커버면 같은 규칙으로 srcset을 붙인다.

srcset 필요성: 본문 폭이 680 CSS px이라 고해상도 화면에서도 약 1360px이면 충분하다. 2400px 하나만 쓰면 휴대폰에서 장당 수백 KB를 더 받는다. 변형 2개는 업로드 1회당 Class A 2건으로 해결되므로 권장한다(결정 D2).

### 2.7 커버 이미지·og:image

- 폼의 "커버 이미지 URL" 칸 옆에 "업로드" 버튼. 같은 흐름으로 올리고 URL을 칸에 채운다. 16:10 자르기는 하지 않는다(CSS `object-cover` 유지).
- 현재 `generateMetadata`(`src/app/posts/[slug]/page.tsx`)에는 `openGraph.images`가 없다. `coverImage`가 있으면 `openGraph.images: [{ url, width, height }]`와 `twitter.card: "summary_large_image"`를 넣는다. 업로드 커버면 1440 변형을 쓴다(SNS 미리보기에 충분, 용량 작음).

### 2.8 고아 이미지 정리

- **Vercel Cron 하루 1회(★)**: `GET /api/cron/images`, `Authorization: Bearer ${CRON_SECRET}` 확인.
  1. `PENDING`이고 생성 뒤 24시간 지난 행 → 객체 삭제 시도(없으면 무시) → 행 삭제.
  2. `READY`이고 `posts: { none: {} }`이며 `updatedAt`이 7일 지난 행 → **삭제 직전에 전체 `Post.content`·`coverImage`를 문자열 검색해 한 번 더 확인**(동기화 누락 방지) → 객체(모든 변형) 삭제 → 행 삭제.
  3. 결과(삭제 수)를 로그로 남긴다. 한 번 실행에 삭제 상한 100개, 넘으면 중단하고 로그.
- 연결이 끊어질 때 `updatedAt`이 갱신되도록 동기화에서 연결 해제된 이미지의 `updatedAt`을 건드린다(유예 기간 기준점).
- 글 삭제(`removePost`): 이미지는 즉시 지우지 않는다. 연결이 끊어져 7일 뒤 정리 대상이 된다(실수 복구 여지, 다른 글에서 같은 이미지를 쓸 수 있음).
- 글에서 이미지를 지우고 저장: 동기화로 연결이 끊어지고 7일 뒤 정리.
- 유예 기간 7일은 "아직 저장하지 않은 글을 쓰는 중" 상황을 위한 것이다. 초안도 저장하면 연결되므로 보호된다.
- R2 수명 주기 규칙은 참조 여부를 모르므로 쓰지 않는다(멀티파트를 쓰지 않으므로 버킷 기본 규칙으로 충분).

### 2.9 보안

| 위협 | 대책 |
|---|---|
| 비관리자 업로드 | 모든 업로드 액션 첫 줄 `requireAdmin()`. 액션 ID 암호화·Origin 검사는 보조일 뿐이다(Next 문서) |
| 비밀키 노출 | R2 키는 서버 전용 모듈에서만 사용. `NEXT_PUBLIC_` 접두사 금지. API 토큰은 **해당 버킷만, Object Read & Write** 권한 |
| 키 위조·덮어쓰기 | 키는 서버가 cuid로 생성. 클라이언트는 `imageId`만 다루고, complete/cancel은 DB에 저장된 키만 사용. presigned URL은 그 키 하나에만 유효 |
| 형식 위조 | 결과물 허용 MIME: `image/webp`, `image/jpeg`(대체 경로), `image/gif`. Content-Type을 서명에 포함 → 다른 형식으로 올리면 403. complete 단계 HEAD로 다시 확인 |
| 용량 초과 | 신청 단계에서 변형별 상한(WebP/JPEG 10 MB, GIF 8 MB) 검사, complete 단계 HEAD의 Content-Length로 실제 크기를 확인하고 초과 시 삭제 |
| 오래된 URL 재사용 | presigned 만료 **5분**. 큰 GIF도 충분하고, 만료되면 재발급 |
| CORS 범위 | 버킷 CORS `AllowedOrigins`: 운영 도메인만(필요하면 Vercel 프리뷰 도메인 1개), `AllowedMethods: ["PUT"]`, `AllowedHeaders: ["Content-Type", "Cache-Control"]`. `http://localhost:3000`은 **개발 버킷**에만 |
| 공개 범위 | 커스텀 도메인은 읽기만. r2.dev 비활성화. 버킷 루트 목록 조회는 R2가 지원하지 않음 |
| 남용·폭주 | 1인 관리자라 속도 제한은 두지 않는다. 대신 PENDING 행이 50개를 넘으면 새 신청 거부 |
| 이미지 도메인과 쿠키 | `img.` 하위 도메인으로 블로그 쿠키가 가지 않도록 Better Auth 쿠키에 `Domain` 속성을 지정하지 않는다(현재 기본값 유지) |

### 2.10 비용 추정

가정: 글 100개 × 이미지 10장 = 1,000장, 평균 300 KB(2400 변형), 1440 변형은 약 150 KB. 월 방문 1만 명, 방문당 2페이지, 페이지당 이미지 5장 표시.

| 항목 | 계산 | 무료 구간 | 월 비용 |
|---|---|---|---|
| 저장 | 1,000 × (300+150) KB ≈ 0.45 GB | 10 GB-월 | $0 |
| Class A(PUT) | 처음 1,000장 × 2 = 2,000건, 이후 월 수십~수백 건 | 100만 건 | $0 |
| Class B(GET/HEAD) | 최악(캐시 적중 0%): 1만 × 2 × 5 = 10만 건 + HEAD 수백 건 | 1,000만 건 | $0 |
| Egress | 무료 | — | $0 |
| Vercel Image Optimization | 사용 안 함 | 변환 5K | $0 |
| Vercel 함수 | 업로드당 액션 2~3회(수 KB) + Cron 하루 1회 | Hobby 포함량 | $0 |

무료 구간을 넘으려면 저장이 약 20배(이미지 약 2만 장), 읽기가 약 100배 늘어야 한다. 넘더라도 저장 10 GB 추가당 약 $0.15다. 별도 비용은 커스텀 도메인 보유 비용뿐이다.

### 2.11 개인정보·저작권 안내 (업로드 영역에 짧게 표시하고 README에 정리)

- 사진의 위치(GPS)·기기 정보(EXIF)는 업로드 전에 자동으로 지워진다. GIF는 변환하지 않는다(GIF 형식에는 EXIF가 없음).
- 사진 속 내용은 지워지지 않는다: 집 주소·창밖 풍경, 차량 번호판, 택배 송장, 화면 속 이메일·닉네임·채팅. 올리기 전에 가린다.
- 다른 사람이 나온 사진은 동의를 받거나 얼굴을 가린다.
- 게임 스크린숏: 비상업적 공유를 허용하는 게임사가 많지만 조건은 게임마다 다르다. 게임사의 콘텐츠·팬 정책을 확인하고 게임명·권리자를 캡션에 적는다. 스포일러는 글 앞에 경고한다.
- 다른 사이트의 이미지는 내려받아 올리지 않는다(라이선스를 확인한 경우만, 출처 표기).
- 이 안내는 운영 지침이며 법률 자문이 아니다.

### 2.12 백업

- R2는 내구성이 높지만 실수 삭제(정리 로직 버그 포함)는 막지 못한다.
- 권장(★): **월 1회 로컬로 `rclone copy`**(삭제를 반영하지 않는 copy, sync 아님). rclone의 R2 설정 방법은 구현 때 확인(현재 미확인). 1 GB 미만이라 몇 분이면 끝난다.
- DB: `Image` 행은 버킷 목록과 키 규칙(`{id}-{w}x{h}`)으로 다시 만들 수 있다. Neon 복구 기능 외 별도 조치는 두지 않는다.
- 정리 로직 안전장치: 한 번에 삭제 상한 100개(2.8).

### 2.13 E2E 테스트 전략 (Playwright)

문제: 업로드 확인(HEAD)과 삭제는 **서버**가 R2를 호출하므로 Playwright의 `page.route`로 가로챌 수 없다. 실제 버킷을 쓰면 CI가 비밀키·네트워크에 의존한다.

| 안 | 내용 | 평가 |
|---|---|---|
| ★ A. 저장소 어댑터 + 로컬 가짜 | `src/lib/storage.ts`에 `presignPut/head/delete` 인터페이스. `IMAGE_STORAGE=local`이면 presigned URL 대신 `/api/dev-storage/<키>?exp=…&sig=…`(HMAC 서명, 만료 포함)를 돌려주고 파일을 `.e2e-storage/`(gitignore)에 저장. `IMAGE_STORAGE=local`이 아니면 이 라우트는 404 | 서버·브라우저 흐름 전체를 CI에서 결정적으로 검증. 서명·만료·Content-Type 불일치 검사도 가짜에 구현해 시험 가능 |
| B. `page.route`로 브라우저 PUT만 대체 | 브라우저 쪽만 가짜 응답 | 서버 HEAD가 실패하므로 단독으로는 불가. A와 함께 **실패 주입**(PUT 500, 지연)용으로 사용 |
| C. 별도 R2 테스트 버킷 | 실제 CORS·서명 확인 | 배포 전 수동 스모크 1건으로만(`E2E_R2=1`일 때 실행) |

권장: A로 기본 시나리오, B로 실패 주입, C로 배포 전 실제 확인 1건.

관리자 인증:
- GitHub OAuth는 자동화하지 않는다. **테스트 전용 Neon 브랜치**에서 global setup이 `ADMIN_EMAIL` 사용자와 `Session` 행을 만들고, Better Auth 세션 쿠키(토큰과 `BETTER_AUTH_SECRET` 기반 서명)를 `storageState`로 저장해 관리자 테스트가 재사용한다. 쿠키 이름·서명 형식은 **미확인**(구현 때 `node_modules/better-auth` 소스로 확인). 형식 재현이 어렵다면 Better Auth 서버 API로 세션을 만드는 방법을 찾는다.
- 인증 우회 라우트(`/api/test-login` 등)는 만들지 않는다(운영 유출 위험).

시나리오(`e2e/admin-images.spec.ts`, desktop 프로젝트만):
1. `setInputFiles`로 EXIF 회전(Orientation 6)·GPS가 든 JPEG 업로드 → 본문에 `![…](…-{w}x{h}.webp)` 삽입, 회전이 반영돼 가로세로가 바뀌었는지, 가짜 저장소의 결과 파일에 `Exif` 문자열이 없는지 확인.
2. 붙여넣기·드롭: `page.evaluate`로 `DataTransfer`를 만들어 `paste`/`drop` 이벤트 발생 → 같은 결과.
3. SVG 거부, 원본 상한 초과 거부 메시지.
4. 실패 주입: 첫 PUT을 `route.fulfill({ status: 500 })` → 자동 재시도 후 성공. 계속 실패하면 "재시도" 버튼 표시.
5. 취소: PUT을 지연시키고 취소 → 자리표시 제거, DB에 행 없음.
6. 저장 뒤 공개 상세: `img`에 width/height·`loading="lazy"`·srcset, 가로 넘침 없음, 콘솔 에러 0(기존 `watchErrors` 재사용).
7. 커버 업로드 → 카드 미리보기 표시, 상세에 `og:image` 메타 존재.
8. 정리 라우트: `CRON_SECRET` 없으면 401, 있으면 오래된 PENDING 삭제(`createdAt`을 과거로 넣은 행으로 재현).

실행 조건: 현재 E2E는 `next build` + `next start`를 쓴다. 관리자 테스트는 테스트 DB(`DATABASE_URL`을 테스트 브랜치로)와 `IMAGE_STORAGE=local`로 빌드·실행하는 별도 스크립트(`test:e2e:admin`)로 분리해 공개 테스트를 건드리지 않는다.

---

## 3. 사용자가 해야 할 일 (Cloudflare·Vercel 설정)

1. **Cloudflare 계정** 만들기(없으면). R2를 처음 켤 때 결제 수단 등록을 요구할 수 있다(무료 구간 안에서는 청구 없음).
2. **버킷 2개** 만들기: `blog-images`(운영), `blog-images-dev`(개발·스모크). 위치는 자동.
3. **API 토큰**: R2 → Manage R2 API Tokens → Create. 권한 *Object Read & Write*, 대상 버킷 지정(운영·개발 토큰 분리). 발급된 Access Key ID / Secret Access Key와 Account ID를 보관한다(비밀키는 한 번만 표시).
4. **커스텀 도메인**: 블로그 도메인을 Cloudflare에 zone으로 추가(네임서버 이전 또는 partial CNAME) → 운영 버킷 Settings → Custom Domains → `img.<도메인>` 연결. **r2.dev 공개 접근은 꺼 둔다.**
5. **캐시 설정**: 그 zone에서 Cache Rule `hostname eq img.<도메인>` → Eligible for cache. Smart Tiered Cache 켜기. (선택) Transform Rule로 `X-Content-Type-Options: nosniff` 추가.
6. **CORS**: 운영 버킷 Settings → CORS Policy에 다음을 붙여넣는다(도메인 교체).
   ```json
   [
     {
       "AllowedOrigins": ["https://<블로그 도메인>"],
       "AllowedMethods": ["PUT"],
       "AllowedHeaders": ["Content-Type", "Cache-Control"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
   개발 버킷은 `AllowedOrigins: ["http://localhost:3000"]`. 개발 버킷의 공개 읽기는 r2.dev를 켜서 써도 된다(개발용).
7. **환경변수**(Vercel Production과 로컬 `.env`에 각각. 로컬은 개발 버킷 값):

   | 이름 | 예 | 비고 |
   |---|---|---|
   | `R2_ACCOUNT_ID` | `abcd…` | S3 엔드포인트 `https://<ID>.r2.cloudflarestorage.com` 구성 |
   | `R2_ACCESS_KEY_ID` | | 서버 전용 |
   | `R2_SECRET_ACCESS_KEY` | | 서버 전용 |
   | `R2_BUCKET` | `blog-images` | |
   | `R2_PUBLIC_BASE_URL` | `https://img.<도메인>` | 끝에 `/` 없이. 렌더링·동기화 판별 기준 |
   | `CRON_SECRET` | 16자 이상 무작위 문자열 | Vercel Cron 인증 |
   | `IMAGE_STORAGE` | 운영은 비움 / `local` | E2E·오프라인 개발용 가짜 저장소 |

8. 실제 도메인을 연결할 때 기존 체크리스트(GitHub OAuth 앱 콜백, Vercel 환경변수, sin1 리전)와 함께 위 값을 넣는다.

---

## 4. 결정이 필요한 선택지

| # | 주제 | 선택지 | 권장 |
|---|---|---|---|
| D1 | 원본 보관 | ★ A. 보관 안 함(변환본만): EXIF 유출 위험 없음, 비용 최소 / B. 원본을 비공개 접두사에 보관(EXIF 그대로): 나중에 재가공 가능하지만 위치 정보가 저장소에 남음 / C. 원본을 EXIF 제거·최고 품질로 별도 보관 | A |
| D2 | srcset 사이즈 | A. 2400 하나: 가장 단순, 모바일 용량 손해 / ★ B. 1440 + 2400 / C. 960 + 1440 + 2400: 작은 화면 최적, 업로드·코드 증가 | B |
| D3 | 고아 정리 | ★ A. Vercel Cron 하루 1회(유예 7일) / B. Cron + 관리자 "지금 정리" 버튼 / C. 수동 버튼만 | A (B는 필요해지면 추가) |
| D4 | 공개 도메인 | ★ A. `img.<블로그 도메인>` 커스텀 도메인(블로그 도메인을 Cloudflare zone으로) / B. 이미지 전용 별도 도메인 / C. r2.dev(속도 제한·캐시 없음, 개발용이라 비권장) | A. 도메인이 정해지기 전에는 개발 버킷 r2.dev로 개발 |
| D5 | 애니메이션 GIF | ★ A. 원본 그대로 8 MB까지 / B. 금지(정지 이미지만) / C. 나중에 MP4 업로드 기능 | A |
| D6 | 이미지↔글 연결 | ★ A. 다대다 + 저장 때 동기화 / B. 단일 FK / C. 연결 없이 정리 때 스캔 | A |
| D7 | WebP 품질 | A. 0.75 / ★ B. 0.82 / C. 0.9 | B (스크린숏 글자가 뭉개지면 올림) |

---

## 5. 구현 단계 (커밋 단위)

각 커밋은 `npx tsc --noEmit`, `npm run lint`, `npx next build` 통과가 기준이다.

| # | 커밋 | 변경 파일 |
|---|---|---|
| 1 | 의존성·환경변수: `aws4fetch` 추가, `.env.example`에 R2·Cron 변수 | `package.json`, `package-lock.json`, `.env.example` |
| 2 | 스키마: `Image`, `ImageStatus`, `Post.images` + 마이그레이션 | `prisma/schema.prisma`, `prisma/migrations/<ts>_image_upload/migration.sql` |
| 3 | 저장소 어댑터(R2 + 로컬 가짜)와 키 규칙·URL 파서(순수 함수) | `src/lib/storage.ts`(server-only), `src/lib/image-key.ts`(키 생성·`{w}x{h}` 파싱·srcset 계산, 클라이언트·서버 공용), `src/app/api/dev-storage/[...key]/route.ts`, `.gitignore`(`.e2e-storage/`) |
| 4 | 업로드 서버 액션: create / renew / complete / cancel | `src/app/admin/image-actions.ts` |
| 5 | 클라이언트 처리·업로더: 디코드·회전·리사이즈·WebP, XHR 업로드, 진행률·취소·재시도 | `src/lib/image-process.ts`(client), `src/components/image-uploader.tsx` |
| 6 | 글쓰기 폼 연동: 본문 드래그·붙여넣기·버튼, 자리표시 교체, 커버 업로드 버튼 | `src/components/post-form.tsx` |
| 7 | 저장 시 Image↔Post 동기화 | `src/lib/posts.ts`(`upsertPost`), `src/lib/image-key.ts` 재사용 |
| 8 | 공개 렌더링: `<img>` width/height·lazy·srcset, 커버 srcset, og:image | `src/components/post-html.ts`, `src/components/post-list.tsx`, `src/app/posts/[slug]/page.tsx`, `src/app/globals.css`(필요 시) |
| 9 | 고아 정리 Cron | `src/app/api/cron/images/route.ts`, `vercel.json`(crons) |
| 10 | E2E: 관리자 세션 setup, 업로드 시나리오, 별도 스크립트 | `e2e/admin.setup.ts`, `e2e/admin-images.spec.ts`, `e2e/fixtures/*.jpg`, `playwright.config.ts`, `package.json`(scripts) |
| 11 | 문서: README 설정 절차·개인정보 안내, 구현 노트 | `README.md`, `docs/image-upload/03-implementation.md` |

순서 이유: 1~4로 서버 경로를 먼저 만들고(가짜 저장소로 로컬 검증 가능), 5~6 화면, 7~8 공개 반영, 9 정리, 10 회귀 방지. 사용자 설정(3절)이 끝나기 전에도 1~10은 `IMAGE_STORAGE=local`로 진행할 수 있고, 실제 R2 확인(2.13의 C안)만 설정 뒤에 한다.

## 6. 구현 때 다시 확인할 것 (미확인 목록)

1. 커스텀 도메인 캐시 적중 요청의 Class B 과금 여부, `.webp`의 기본 캐시 대상 여부(Cache Rule로 우회 예정).
2. aws4fetch presign에 `allHeaders: true`가 필요한지(문서 불일치). 서명된 URL의 `X-Amz-SignedHeaders`에 `content-type;cache-control`이 들어가는지 확인.
3. presigned PUT에 Content-Length를 서명해 상한을 강제할 수 있는지(안 되면 현재 설계대로 HEAD 검사).
4. Safari·모바일 브라우저의 canvas WebP 인코딩 지원(대체 경로 있음).
5. Better Auth 세션 쿠키 이름·서명 형식(E2E setup).
6. rclone의 R2 설정 방법(백업).
7. Vercel Image Optimization 캐시 유지 기간(이 기획에서는 사용하지 않음).
8. 최신 AWS SDK v3와 R2의 체크섬 호환 문제(aws4fetch를 고르면 해당 없음).

---

## 7. 사용자 승인 (2026-12-01)

기획서 승인. D1~D7 모두 권장안(★)으로 확정.

- D1 원본 보관 안 함(변환본만) / D2 1440 + 2400 / D3 Vercel Cron 하루 1회, 유예 7일 / D4 `img.<블로그 도메인>` — **블로그 도메인이 아직 없으므로 개발 버킷 r2.dev 주소로 개발**하고, 도메인이 생기면 `R2_PUBLIC_BASE_URL`만 교체 / D5 GIF 원본 8MB까지 / D6 다대다 + 저장 때 동기화 / D7 WebP 0.82
- 구현은 로컬 가짜 저장소(`IMAGE_STORAGE=local`)로 먼저 완성하고 E2E로 검증한다. 실제 R2 연결 확인은 사용자가 Cloudflare를 설정한 뒤 진행한다.