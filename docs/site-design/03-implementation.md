# 03. 공개 페이지 디자인 구현 노트

- 작성: 프론트팀 (task_4112a38a5ad2), 2026-12-01
- 기준: `02-design.md`(12절 사용자 승인 포함), `mockup.html`, 코디네이터 추가 지시(3.3 모바일 알약 여백)

## 구현 범위 (02-design 9절 순서)

| 순서 | 내용 | 파일 |
|---|---|---|
| 1 | 색(불투명)·견본·라운드·그림자·모션 토큰, 타이포 유틸리티 8종, `hit-y-*`·`scroll-fade` 유틸리티, reduced-motion 전역 규칙, `::selection`, 견본 커버·본문·코드 블록 스타일 | `src/app/globals.css` |
| 2 | skip link, `<main id="main" tabIndex={-1}>`, 패널 링(`shadow-panel`)·패딩 16/32/40, 푸터(RSS·소개·GitHub) | `src/app/layout.tsx`, `src/lib/site.ts`(`tagline`, `github`, `about`) |
| 3 | 헤더: "전체 글"·RSS 제거, 경로 접두사 활성, 44px 히트, 360px 미만 보정 / 토글 40px(히트 44), `aria-label="테마 전환"` | `src/components/header.tsx`, `theme-toggle.tsx` |
| 4 | 라우트 이동 후 h1 포커스(첫 로드·피드 내부 이동 제외) | `src/components/motion.tsx` |
| 5 | 견본 커버(`PostCover`, `bare` 유지), 카드 hover/focus·메타 히트, 모바일 행형, 3열, 커버스토리 7:5 | `src/components/post-list.tsx` |
| 6 | `(feed)` 라우트 그룹, URL 기반 태그 알약(layoutId 유지), 홈 인트로, 태그 머리, aria-live 알림 | `src/app/(feed)/layout.tsx`, `(feed)/page.tsx`, `(feed)/tags/[tag]/page.tsx`, `src/components/home-feed.tsx` |
| 7 | 본문 스타일(인라인 코드 백틱 제거), h2/h3 id·앵커, 코드 블록 언어 라벨·복사 버튼 | `src/components/post-html.ts`, `code-copy.tsx`, `src/app/posts/[slug]/page.tsx` |
| 8 | 상세 머리(뒤로 링크, 칩, 읽는 시간, 수정일), 이전/다음, 같은 태그의 글 | `src/app/posts/[slug]/page.tsx` |
| 9 | `/tags` 태그 카드 | `src/app/tags/page.tsx` |
| 10 | 소개 템플릿(빈 항목 숨김), 404 확장 | `src/app/about/page.tsx`, `src/app/not-found.tsx` |
| 11 | JetBrains Mono(`next/font/google`, self-host), Pretendard CDN preconnect | `src/app/layout.tsx` |

## 스펙과 다르게 구현한 부분과 이유

1. **문법 강조(shiki) 미적용.** `npm install shiki`가 작업 환경의 권한 분류기에 거부되었다(원래 지시서의 "패키지 추가 금지" 기준으로 판단한 것으로 보임). 코드 블록 구조(헤더 바, 언어 라벨, 복사 버튼, 키보드 스크롤, `code-bg`)와 이중 테마 CSS(`.shiki span { color: var(--shiki-light) }` / `.dark` 전환)는 준비해 두었다. 지금은 GitHub Light/Dark 기본 글자색(#1F2328 / #E6EDF3) 단색이다. 사용자가 설치를 허용하면 `post-html.ts`의 코드 블록 변환에서 shiki를 호출하면 된다.
2. **`src/lib/posts.ts` 미수정.** 같은 이유로 수정이 거부되었다. 대신 기존 공개 함수의 반환값만 가공한다.
   - 제목 id·앵커, 코드 블록, 표 래퍼: marked가 만든 HTML을 `src/components/post-html.ts`의 `enhancePostHtml`이 변환(상세는 정적 출력이라 빌드·재생성 때 한 번 실행).
   - 읽는 시간: 원문 대신 렌더된 HTML의 텍스트(공백 제외) 글자 수 / 500. 마크다운 기호가 빠지므로 원문 기준보다 약간 짧게 나올 수 있다.
   - 이전/다음·같은 태그의 글·태그별 최근 글: `getPublishedPosts()`(캐시, `posts` 태그)에서 계산. 글 추가·삭제 때 함께 무효화된다.
3. **`--font-mono`**: next/font는 글꼴 이름을 해시하므로 `var(--font-jetbrains), "JetBrains Mono", ui-monospace, …` 순서로 둔다.
4. **본문 폭**: 스펙의 `68ch`(17px 기준 약 680px)를 `680px`로 고정했다. 부모 글자 크기가 16px이라 `68ch`를 그대로 쓰면 약 630px로 좁아진다.
5. **h1 위치**: 홈 인트로와 태그 머리의 h1은 알약과 같은 순서(인트로 → 알약 → 목록)로 두기 위해 `(feed)/layout.tsx`의 클라이언트 컴포넌트(`FeedHeader`)가 `usePathname()`으로 그린다(서버 렌더 HTML에 포함됨).
6. **필터 이동 시 카드 전환 애니메이션 제거**: 필터가 URL 이동이 되면서 카드 목록은 페이지 교체로 바뀐다. 알약 선택 배경 이동(layoutId)은 유지.
7. **푸터 연도**: `new Date()`가 정적 출력을 막아 `"use cache"` + `cacheLife("days")` 컴포넌트로 감쌌다.
8. **`@tailwindcss/typography` 플러그인 로드 제거**: 본문 스타일을 `.post-body`로 직접 정의해 쓰는 곳이 없어졌다(패키지는 그대로).

## 확인 결과 요약

- `npx tsc --noEmit` 0, `npm run lint` 0, `npx next build` 0(공개 페이지 모두 ○ Static 또는 ◐ ISR 대상, ensureStatic 검증 통과).
- 390/1280, 라이트/다크에서 `/`, `/tags/nextjs`, `/posts/nextjs-caching`, `/tags`, `/about`, 404 확인. 콘솔 오류 0, 가로 넘침 0.
- 모바일 알약(390, 알약을 복제해 넘치게 한 상태): 처음 첫 알약 왼쪽 24px(패널 안쪽 16px), 끝까지 스와이프 시 마지막 알약 오른쪽 366px(패널 오른쪽에서 16px), 중간 스냅 시 첫 완전 노출 알약 왼쪽 24px. 마스크 왼쪽 16px·오른쪽 24px 페이드.
- 포커스: 헤더로 `/about` 이동 시 h1에 포커스, 알약으로 `/tags/nextjs` 이동 시 h1로 이동하지 않고 aria-live "nextjs 글 2개".

## 남은 일

- shiki 문법 강조(사용자 허용 필요), 필요하면 `posts.ts`로 계산 로직 이전.
- `site.ts`의 `github`, `about`(소개 문구·관심 분야·대표 글), `public/profile.jpg`는 사용자 입력 대기라 비어 있다(해당 블록 숨김).
- Lighthouse 접근성 측정은 하지 않았다.
