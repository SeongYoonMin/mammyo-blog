# 02. 이미지 업로드 구현 노트

- 작성: 구현팀 (task_b73d06f3822e), 2026-12-01
- 기준: `01-plan.md`(사용자 승인, D1~D7 권장안). 블로그 도메인이 없으므로 공개 주소는 환경변수 `R2_PUBLIC_BASE_URL`로만 다룬다.
- 상태: 로컬 가짜 저장소(`IMAGE_STORAGE=local`)로 구현·검증 완료. 실제 R2 확인은 Cloudflare 설정 뒤(6절 체크리스트).

## 1. 검증 결과

| 명령 | 결과 |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0 |
| `IMAGE_STORAGE=local NEXT_PUBLIC_SITE_URL=http://localhost:3200 npx next build` | exit 0, Turbopack 경고 0, 공개 페이지 정적 출력(`ensureStatic`) 통과 |

> 코디네이터 수정(병합 검증 중): `.env`에 실제 `R2_PUBLIC_BASE_URL`이 있으면 가짜 저장소 모드에서도 그 주소가 이미지 공개 주소로 쓰여 본문 이미지가 깨졌다. `imagePublicBase()`가 `getImageStorage()`와 같이 가짜 저장소 모드를 먼저 보도록 바꿨고, E2E 빌드는 `R2_PUBLIC_BASE_URL` 덮어쓰기 대신 `NEXT_PUBLIC_SITE_URL`을 3200으로 맞춘다. 실제 R2 값이 `.env`에 있는 상태에서 21 passed / 0 failed 확인.
| `IMAGE_STORAGE=local npx playwright test` | exit 0 — **21 passed, 0 failed, 2 skipped**(기존 public.spec의 모바일 전용·데스크톱 전용 테스트가 다른 프로젝트에서 의도대로 skip) |

- DB는 Neon **dev** 브랜치(`E:/blog/.env`)를 파일 복사 없이 프로세스 환경변수로만 읽었다.
- 마이그레이션 `20261201000000_image_upload`을 dev 브랜치에 `npx prisma migrate deploy`로 적용했다.
- E2E가 만든 글·이미지·세션은 global teardown이 지웠다(실행 후 확인: `e2e-img-*` 글 0, `e2e-*` 세션 0, `Image` 0, `.e2e-storage` 파일 0).
- 테스트용 `next start`(3200)는 Playwright가 종료했다.

## 2. 단계별 변경 파일 (기획 5절 순서)

| # | 단계 | 파일 |
|---|---|---|
| 1 | 의존성·환경변수 | `package.json`·`package-lock.json`(`aws4fetch` ^1.0.20), `.env.example`(R2_*, `R2_PUBLIC_BASE_URL`, `CRON_SECRET`, `IMAGE_STORAGE`) |
| 2 | 스키마 | `prisma/schema.prisma`(`ImageStatus`, `Image`, `Post.images`), `prisma/migrations/20261201000000_image_upload/migration.sql`(enum 1, 테이블 `Image`·`_ImageToPost`, 인덱스 2, FK 2. 기존 행 변경 없음) |
| 3 | 저장소 어댑터·키 규칙 | `src/lib/storage.ts`(server-only, R2 + 로컬 가짜), `src/lib/image-key.ts`(키 생성·파싱·srcset·id 추출, 클라이언트·서버 공용), `src/app/api/dev-storage/[...key]/route.ts`, `.gitignore`(`/.e2e-storage/`, `/playwright/.auth/`) |
| 4 | 업로드 액션 | `src/app/admin/image-actions.ts`(create / renew / complete / cancel) |
| 5 | 클라이언트 처리·업로더 | `src/lib/image-process.ts`(디코드·회전·단계 축소·WebP/JPEG 대체, XHR PUT), `src/components/image-uploader.tsx`(동시 2장, 진행률·취소·자동 재시도 1회·재시도 버튼) |
| 6 | 글쓰기 폼 | `src/components/post-form.tsx`(본문 드롭·붙여넣기·"이미지 추가", 자리표시 교체·alt 선택, 커버 업로드, 개인정보 안내, 업로드 중 저장 잠금) |
| 7 | 저장 동기화 | `src/lib/posts.ts`(`upsertPost`·`removePost`: 본문·커버 URL → READY 이미지 `set`/`connect`, 끊긴 이미지 `updatedAt` 갱신) |
| 8 | 공개 렌더링 | `src/components/post-html.ts`(`<img>`에 width/height·srcset·sizes·lazy·async), `src/components/post-list.tsx`(커버 srcset·크기), `src/app/posts/[slug]/page.tsx`(og:image 1440 변형 + `twitter:card summary_large_image`). `globals.css`는 기존 `.post-body img { max-width:100%; height:auto }`로 충분해 바꾸지 않음 |
| 9 | 고아 정리 | `src/app/api/cron/images/route.ts`, `vercel.json`(하루 1회 UTC 18:00 = KST 03:00) |
| 10 | E2E | `e2e/admin-helpers.ts`, `e2e/admin.setup.ts`, `e2e/admin.teardown.ts`, `e2e/admin-images.spec.ts`, `playwright.config.ts` |
| 11 | 문서 | `README.md`(이미지 업로드·개인정보 안내·Cloudflare 설정·E2E 실행), 이 문서 |

## 3. 기획 대비 차이

| 항목 | 기획 | 구현 | 이유 |
|---|---|---|---|
| imageId | cuid | `randomUUID()` 16진 32자 | 키에 id가 들어가므로 행 생성 전에 id가 필요하다. Prisma 기본값(cuid)을 쓰면 insert 후 update가 한 번 더 필요해 한 번의 insert로 끝냈다. 키 정규식은 16~40자 `[a-z0-9]`를 받는다 |
| 업로드 액션 인증 | 첫 줄 `requireAdmin()` | 첫 줄 `isAdmin()` → 아니면 `{ ok:false, code:"unauthorized" }` | `requireAdmin()`은 redirect라 업로더가 "로그인 만료" 안내와 로그인 링크(2.1 표)를 띄울 수 없다. 확인 위치(액션 첫 줄)는 같다 |
| 자리표시 위치 | 커서 위치 | **커서가 있는 줄의 다음 줄** | E2E에서 커서가 긴 URL 중간에 있을 때 자리표시가 URL 한가운데 들어가 이미지가 깨지는 것을 발견했다. 줄 끝 기준으로 넣어 기존 Markdown을 깨뜨리지 않는다 |
| 업로드 중 저장 | 언급 없음 | 업로드 중·재시도 대기 중에는 저장 버튼 잠금 + 안내 문구 | 자리표시(`#upload-…`)가 본문에 저장되는 것을 막는다 |
| E2E 실행 방식 | 별도 스크립트 `test:e2e:admin`, 테스트 전용 Neon 브랜치, setup 프로젝트 | 같은 `playwright.config.ts`에서 `IMAGE_STORAGE=local`일 때만 `admin` 프로젝트와 globalSetup/globalTeardown을 켬. DB는 지시대로 dev 브랜치 | npm 스크립트에 `VAR=x` 문법을 쓰면 Windows(cmd)에서 깨진다. teardown을 프로젝트 의존(teardown project)으로 두면 공개 테스트가 도는 중에 정리가 실행될 수 있어 globalTeardown으로 모든 테스트 뒤에 돌린다. 실행 명령은 README에 적었다 |
| E2E 시나리오 | 붙여넣기, 원본 상한 초과 거부 포함 | 붙여넣기·40MB 초과는 E2E에 넣지 않음. 파일 선택·드롭·커버·실패 주입·취소·SVG·비관리자·Cron·위조 서명을 확인 | 붙여넣기는 드롭과 같은 `uploadToContent` 경로를 쓴다. 40MB 파일 생성은 테스트 시간·메모리 부담 대비 검사 코드가 단순(`file.size` 비교)해 제외했다 |
| 마이그레이션 적용 | `prisma migrate dev --name image_upload` | SQL을 `prisma migrate diff`로 만들고 `prisma migrate deploy`로 적용 | 작업 지시가 `migrate dev`/`reset`(데이터 삭제 가능)을 금지했다 |
| 문서 번호 | `03-implementation.md` | `02-implementation.md` | 작업 지시의 파일명을 따랐다 |
| og 메타 위치 | `layout.tsx` 포함 가능 | 글 상세 `generateMetadata`만 수정 | 루트 레이아웃은 바꿀 필요가 없었다(글별 커버가 기준) |
| 로컬 저장소 fs | — | fs 호출에 `/* turbopackIgnore: true */` | 동적 경로 fs 접근이 프로젝트 전체 파일 추적 경고를 냈다(배포 번들 비대). 로컬 전용 코드라 추적에서 뺐다 |
| Content-Length 서명 | 미확인 항목 3 | 서명하지 않고 complete 단계 HEAD로 크기 확인(기획 설계 그대로) | 실제 R2 동작을 확인할 수 없어 업로드가 막힐 위험을 피했다 |

그 밖의 세부:
- 신청 검증: 변형은 작은 것부터 1~2개, 큰 변형 긴 변 ≤ 2400, 작은 변형 크기가 `fitLongEdge(큰 변형, 1440)`과 정확히 같아야 한다. GIF는 변형 1개·8 MB·긴 변 8192 이하. PENDING 50개 이상이면 거부.
- complete: HEAD의 크기가 신청 바이트와 **정확히 같고** Content-Type이 같아야 READY. 다르면 객체·행 삭제.
- Cron: 연결 없는 READY를 지우기 전에 전체 `Post.content`·`coverImage`에 id 문자열이 남아 있는지 한 번 더 본다. 한 번에 100개, 결과는 JSON 로그.
- 로컬 가짜 저장소 서명 키는 `BETTER_AUTH_SECRET`(HMAC-SHA256), 만료·Content-Type 불일치 시 R2처럼 403(`ExpiredRequest`/`SignatureDoesNotMatch`). `IMAGE_STORAGE=local`이 아니면 라우트는 모든 요청에 404.
- `"use cache"`: `enhancePostHtml`의 새 단계는 입력 HTML과 빌드 때 고정되는 `R2_PUBLIC_BASE_URL`에만 의존한다(DB·시각 사용 없음). 공개 읽기 쿼리는 바꾸지 않았다.

## 4. 미확인 항목 확인 결과 (기획 6절)

| # | 항목 | 결과 |
|---|---|---|
| 1 | 커스텀 도메인 캐시 적중의 Class B 과금, `.webp` 기본 캐시 여부 | **미확인 유지**(실제 계정 필요). 설정 절차에 Cache Rule을 명시해 기본값에 의존하지 않는다 |
| 2 | aws4fetch `allHeaders` 필요 여부 | **확인**: `node_modules/aws4fetch`의 `UNSIGNABLE_HEADERS`에 `content-type`이 있다. R2 호출 없이 서명만 만들어 본 결과 `allHeaders:false` → `X-Amz-SignedHeaders=cache-control;host`, `allHeaders:true` → `cache-control;content-type;host`. 구현은 `allHeaders: true`. R2가 실제로 다른 Content-Type을 403으로 거부하는지는 6절에서 확인 |
| 3 | presigned PUT에 Content-Length 서명 | 시도하지 않음(위 표). HEAD 검사로 대체 |
| 4 | Safari·모바일 canvas WebP 인코딩 | **미확인**(E2E는 Chromium). `toBlob` 결과가 WebP가 아니면 JPEG(0.85)로 대체하는 경로 구현 |
| 5 | Better Auth 세션 쿠키 | **확인**: 이름 `better-auth.session_token`(https 기준 URL이면 `__Secure-` 접두사), 값 `encodeURIComponent(token + "." + base64(HMAC-SHA256(BETTER_AUTH_SECRET, token)))`(`better-call/dist/crypto.mjs` `signCookieValue`), 세션 행은 `session.token`으로 조회. 이 방식으로 E2E 관리자 로그인이 동작했다 |
| 6 | rclone R2 설정 | 미확인(README에 월 1회 `rclone copy` 권장만 적음) |
| 7 | Vercel Image Optimization 캐시 기간 | 해당 없음(사용 안 함) |
| 8 | AWS SDK v3 체크섬 문제 | 해당 없음(aws4fetch) |
| — | Chrome `createImageBitmap(imageOrientation:"from-image")`의 EXIF 회전 반영 | **확인**(E2E): 1600×900 + Orientation 6 → 900×1600 변형, 결과 WebP에 `Exif`/`EXIF` 없음 |

## 5. 남은 일

- 사용자: Cloudflare 계정·버킷·토큰·CORS·(도메인 후) 커스텀 도메인·Cache Rule 설정, Vercel·로컬 환경변수 입력(README "Cloudflare 설정").
- 운영 DB(production 브랜치)에는 마이그레이션을 적용하지 않았다. 배포 때 `npm run build`의 `prisma migrate deploy`가 적용한다.
- 실제 R2 스모크(기획 2.13 C안)는 아래 체크리스트로 수동 확인한다. 자동 `E2E_R2=1` 테스트는 만들지 않았다.

## 6. Cloudflare 설정 후 실제 R2 확인 체크리스트

개발 버킷(`blog-images-dev`)과 로컬 `.env`(R2_* 4개, `R2_PUBLIC_BASE_URL`=개발 버킷 r2.dev 주소, `IMAGE_STORAGE` 비움)로 `npm run dev` 후:

1. [ ] 관리자 글쓰기에서 JPEG 1장을 올리면 브라우저 네트워크 탭에 `*.r2.cloudflarestorage.com`으로 PUT 2건(1440·2400)이 200, CORS 오류 없음.
2. [ ] presigned URL의 `X-Amz-SignedHeaders`가 `cache-control;content-type;host`, `X-Amz-Expires=300`.
3. [ ] 같은 URL에 다른 `Content-Type`으로 PUT → 403 `SignatureDoesNotMatch`(브라우저 콘솔에서 `fetch`로 재현).
4. [ ] 5분 뒤 같은 URL로 PUT → 403 `ExpiredRequest`(브라우저에는 CORS 오류로 보임). 업로더는 재발급 후 재시도한다.
5. [ ] 업로드 완료 후 R2 대시보드에 `p/{yyyy}/{mm}/{id}-{w}x{h}.webp` 2개, 객체 메타데이터 `Cache-Control: public, max-age=31536000, immutable`, `Content-Type: image/webp`.
6. [ ] 공개 주소(`R2_PUBLIC_BASE_URL/...`) 응답 헤더에 같은 Cache-Control. 도메인 연결 뒤에는 두 번째 요청에서 `cf-cache-status: HIT`.
7. [ ] 글 저장 → 공개 글의 `<img>`에 width/height·srcset·lazy. og:image가 1440 변형.
8. [ ] 업로드 취소·글에서 이미지 삭제 후 Cron 수동 호출(`curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/images`)이 401 없이 JSON을 돌려줌. 24시간·7일 기준이라 즉시 삭제되지는 않는다(필요하면 DB에서 `createdAt`/`updatedAt`을 과거로 바꿔 확인).
9. [ ] 운영 버킷: CORS `AllowedOrigins`에 운영 도메인만, r2.dev 꺼짐, API 토큰이 해당 버킷 Object Read & Write만.
10. [ ] Vercel: Production 환경변수 입력 뒤 배포 로그에 Cron 등록(`/api/cron/images`, `0 18 * * *`), 첫 실행 로그에 `[cron/images]` JSON.
11. [ ] Safari(macOS·iOS)에서 업로드해 결과가 WebP인지 JPEG 대체인지 확인(미확인 항목 4).
