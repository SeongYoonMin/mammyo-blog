# 맘묘의 작업대

맘묘(mammyo, 민성윤)가 개발하면서 배운 것들을 기록하는 개인 블로그입니다.
Next.js 16(App Router, Cache Components)과 Postgres(Prisma 7)로 만들었고, 글은 DB에 저장해 `/admin`에서 작성합니다.

## 기술 스택

| 영역 | 사용 |
| --- | --- |
| 프레임워크 | Next.js 16 (App Router, Cache Components), React 19, TypeScript |
| 스타일 | Tailwind CSS v4 (토큰은 `src/app/globals.css`), motion, Pretendard |
| 데이터 | Prisma 7 + Postgres (Neon), Markdown 렌더링 `marked`, 코드 강조 `shiki` |
| 인증 | Better Auth GitHub 로그인 (`ADMIN_EMAIL` 한 명만 관리자) |
| 테스트 | Playwright E2E (`e2e/`) |

## 렌더링·캐싱 전략

| 경로 | 방식 | 캐시 수명 (`cacheLife`) | 무효화 |
| --- | --- | --- | --- |
| `/about` | SSG | 영구 | 배포 시 |
| `/` | SSG + ISR | `hours` (1h 재검증) | 글 저장 시 `updateTag('posts')` |
| `/posts/[slug]` | 최근 20개 SSG, 나머지 첫 요청 시 ISR | `days` | `updateTag('post:<slug>')` |
| `/tags`, `/tags/[tag]` | SSG + ISR | `days` | `updateTag('posts')` |
| `/sitemap.xml`, `/feed.xml` | 정적 생성 + ISR | `hours` | `updateTag('posts')` |
| `/admin/**` | SSR (요청마다, 캐시 없음) | — | — |

- 데이터 캐싱은 `src/lib/posts.ts`의 `"use cache"` 함수에 모여 있습니다. 글 본문 가공(소제목 앵커, shiki 코드 강조)은 `src/components/post-html.ts`에서 입력 HTML 기준으로 캐시합니다.
- 공개 페이지는 `export const ensureStatic = "navigation"`으로 **정적 출력이 강제**됩니다(빌드 시 검증). 빌드에 없던 글은 첫 요청 때 완성된 HTML을 만들어 응답(= blocking ISR)하므로 크롤러도 전체 본문을 받고, 없는 글은 실제 404를 반환합니다.
- 홈(`/`)과 태그별 목록(`/tags/[tag]`)은 라우트 그룹 `src/app/(feed)`에서 레이아웃을 공유합니다. 태그 알약은 링크라서 선택 상태가 URL에 남습니다.
- 관리자 Server Action(`src/app/admin/actions.ts`)이 저장·삭제 후 `updateTag`로 즉시 무효화합니다. `cacheLife`는 무효화가 누락됐을 때의 안전망입니다.

## 디자인

- 디자인 방향은 "작업대 위의 견본": 따뜻한 회색 바탕 위 패널 두 장, 장식은 썸네일 없는 글의 태그별 견본 커버에만 씁니다. 라이트·다크 모두 텍스트 대비 4.5:1 이상입니다.
- 기획·디자인 문서: `docs/site-design/01-plan.md`(기획), `02-design.md`(디자인 스펙), `03-implementation.md`(구현 노트), `mockup.html`(목업)
- 블로그 이름·작성자·소개 페이지 내용은 `src/lib/site.ts`에서 관리합니다.

## SEO

- 페이지별 `title`/`description`/canonical, 글은 OpenGraph `article` 메타 + JSON-LD `BlogPosting`
- `sitemap.xml`, `robots.txt`(`/admin` 차단), RSS `feed.xml`, `/admin`은 `noindex`

## 환경변수

`.env.example`을 복사해 채웁니다.

| 이름 | 설명 |
| --- | --- |
| `DATABASE_URL` | 앱이 쓰는 Postgres 주소 (Neon은 pooled URL) |
| `DATABASE_URL_UNPOOLED` | 마이그레이션용 직접 연결 주소 |
| `NEXT_PUBLIC_SITE_URL` | 사이트 주소 (canonical, sitemap, RSS에 사용) |
| `BETTER_AUTH_SECRET` | Better Auth 비밀키 (32자 이상 랜덤) |
| `BETTER_AUTH_URL` | Better Auth 기준 URL (사이트 주소와 동일) |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | 관리자 로그인용 GitHub OAuth 앱 |
| `ADMIN_EMAIL` | 관리자로 허용할 GitHub 계정 이메일 |

## 로컬 실행

```bash
npm install
cp .env.example .env    # 값 수정 (아래 로컬 DB를 쓰면 DATABASE_URL은 prisma dev가 출력한 postgres:// URL)
npm run db:dev          # 별도 터미널: 로컬 Postgres (Prisma dev, PGlite 기반)
npx prisma migrate dev
npm run db:seed         # 샘플 글 3개
npm run dev             # http://localhost:3000, 관리자: /admin
```

> `prisma dev`(PGlite)는 동시 연결이 많으면 연결이 끊길 수 있습니다. 문제가 되면 Docker Postgres나 Neon 개발 브랜치를 `DATABASE_URL`로 쓰세요.

## 테스트

```bash
npx playwright install chromium   # 처음 한 번
npm run build                     # E2E는 프로덕션 빌드로 확인
npm run test:e2e                  # next start(3200)를 띄워 데스크톱 1280 / 모바일 390에서 실행
```

- 홈, 헤더 메뉴, 태그 알약(URL·새로고침 유지), 글 상세(코드 복사, 이어 읽기), 테마 전환, 키보드 skip link, 소개, 404, 모바일 알약 여백을 확인하고, 모든 테스트에서 콘솔·페이지 에러가 0건이어야 통과합니다.
- 이미 떠 있는 서버를 쓰려면 `E2E_BASE_URL=http://localhost:3000 npm run test:e2e`.
- 타입·린트: `npx tsc --noEmit`, `npm run lint`

## Vercel 배포

1. Vercel 프로젝트 생성 → Storage(Marketplace)에서 **Neon Postgres** 연결 (`DATABASE_URL` 자동 설정, 리전은 Singapore `sin1`)
2. 환경변수: 위 표의 값을 Production 기준으로 설정 (`NEXT_PUBLIC_SITE_URL`·`BETTER_AUTH_URL`은 실제 도메인, GitHub OAuth 앱의 callback URL도 실제 도메인으로)
3. 배포 — `npm run build`가 `prisma generate → prisma migrate deploy → next build` 순으로 실행됩니다. 빌드 중 DB를 읽어 페이지를 미리 생성하므로 빌드 시점에 DB 접속이 필요합니다.
