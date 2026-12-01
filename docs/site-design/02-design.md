# 02. 블로그 공개 페이지 디자인 스펙

- 작성: 디자인팀 (task_2a2443d18bac)
- 작성일: 2026-12-01
- 입력: `01-plan.md`(승인본, 결정 D1~D6 모두 ★A안)
- 시각 확인: `docs/site-design/mockup.html` (브라우저로 열면 라이트·다크 한 쌍, 1280/390 프레임)
- 다음 단계: 프론트팀 구현(9절 순서)

> 방법론: `frontend-design`(미적 방향 → 일반 기본값 점검 → 한 곳에만 대담하게), `ui-ux-pro-max` 규칙(`references/quick-reference.md`의 규칙 ID). 검색 스크립트(Python 3.12)로 `--design-system`, `--domain ux`, `--stack nextjs`를 실행해 결정을 검증했다(결과와 반영 내용은 11절). 모든 대비비는 WCAG 2.x 상대 휘도 공식으로 계산했다(node 스크립트).

---

## 1. 미적 방향

### 1.1 한 문단

**"작업대 위의 견본(Workbench Swatches)"**: 회색 석재 작업대(캔버스) 위에 흰 작업 패널 두 장(헤더와 본문)이 놓이고, 그 위에 글마다 브랜드 다크샌디(#AA9281)에서 파생한 **태그별 재료 견본(swatch)** 이 카드 커버로 깔린다. 커버에는 제목 대신 태그의 첫 글자를 아주 크게 찍어 가장자리에서 잘리게 하고(스탬프), 글마다 다른 결(사선, 점, 동심원)을 얹는다. 같은 태그는 같은 색과 같은 글자라서 목록을 훑을 때 주제가 색으로 묶여 보이고, 결이 달라 글끼리는 구분된다. 나머지 요소(헤더, 메타, 본문 타이포)는 조용하고 규율 있게 둔다. 대담함은 커버 한 곳에만 쓴다.

### 1.2 키워드

`조용한 작업대` `태그 견본 커버(유일한 장식)` `읽기 우선 본문` `낮은 채도의 따뜻한 회색` `다크는 진한 흙색, 눈부심 없음`

### 1.3 근거

| 결정 | 근거 |
|---|---|
| 커버를 "태그 견본"으로 | H1(제목 반복)과 H2(단색 커버, 다크 눈부심)를 한 번에 해결. D3-A 확정안의 구체화. 기술 블로그에서 태그가 가장 의미 있는 분류라서 시각 구조가 곧 정보가 된다 |
| 장식은 커버에만 | 텍스트 위계와 본문 가독성이 핵심인 블로그. 카드 hover 확대, 제목 밑줄 그리기 같은 효과를 줄이고 커버에 시각 무게를 모은다 |
| 캔버스를 따뜻한 회색(#E6E4E0)으로 | 기존 #F2F2F7(차가운 iOS 회색)은 브랜드의 따뜻한 톤과 따로 놀고 패널 대비 1.12로 구분이 약했다(C6). 크림(#F4F1EA 계열)은 생성형 디자인의 상투라 피하고, 채도가 거의 없는 석재 회색을 쓴다 |
| 글자색을 순흑 대신 #201C19 | 긴 글에서 흰 바탕과 순흑의 번쩍임을 줄이고, 브랜드 색상(hue 약 25°) 계열로 맞춘다. 대비 16.9:1 유지 |
| 다크 캔버스는 순흑 유지, 패널은 불투명 #1A1816 | 기존 OLED 순흑의 장점 유지. 패널을 반투명(흰색 5%) 대신 불투명 흑갈색으로 바꿔 대비 1.08에서 1.19로, 여기에 1px 링을 더해 구분(D2-A) |

### 1.4 일반 기본값 점검 (피한 것)

| 생성형 상투 | 이번 스펙의 처리 |
|---|---|
| 크림 바탕 + 세리프 + 테라코타 | 크림 대신 무채색에 가까운 석재 회색, 폰트는 Pretendard 단일 |
| 같은 라운드·같은 그림자의 카드 키트 | 라운드는 위계별(패널 20, 커버 14, 코드 12, 인라인 6, 알약 full), 카드 그림자 없음 |
| 대문자 eyebrow 라벨, 덧붙인 라벨 | "커버스토리" 라벨 삭제. 최신 글은 크기와 배치로만 구분 |
| 메타를 가운뎃점으로 잇기 | 기존 방식(세로 헤어라인 구분) 유지 |
| 링크 텍스트 끝 "→", "← 전체 글" 같은 화살표 문자 | SVG 셰브런 아이콘 + 텍스트 |
| 섹션마다 fade-up 등장 | 첫 로드 애니메이션 없음 원칙 유지. 모션은 사용자 동작(필터 선택, 복사)에 대한 응답에만 |

---

## 2. 디자인 토큰

정의 위치: `src/app/globals.css`의 `:root` / `.dark` 변수와 `@theme inline` 매핑. **컴포넌트에 원시 hex 금지**(`post-list.tsx`의 `coverColors`도 토큰화).

### 2.1 색: 기본

반투명 값(rgba)을 모두 **불투명 값**으로 바꾼다. 부모 바탕에 따라 대비가 달라지는 문제를 없애고 아래 표의 수치를 그대로 보장하기 위해서다.

| 토큰 | 라이트 | 다크 | 용도 | 기존 대비 |
|---|---|---|---|---|
| `--canvas` | `#E6E4E0` | `#000000` | 페이지 바탕 | **변경**(라이트) |
| `--surface` | `#FFFFFF` | `#1A1816` | 헤더·본문 패널 | **변경**(다크, 반투명→불투명) |
| `--elevated` | `#F6F5F3` | `#242120` | 패널 안 면(이어 읽기, 태그 카드, 관리자 카드) | **변경**(불투명) |
| `--elevated-hover` | `#EFEDEA` | `#2A2725` | elevated hover | **변경** |
| `--chip` | `#EFEDEA` | `#2A2725` | 알약, 인라인 코드 바탕 | **변경** |
| `--chip-hover` | `#E6E3DF` | `#34302D` | 알약 hover/active | **신규** |
| `--brand` | `#AA9281` | `#AA9281` | 대표 색 면(선택 알약) | 유지 |
| `--brand-fg` | `#2A211B` | `#2A211B` | brand 위 글자 | 유지 |
| `--accent` | `#7A6555` | `#C2AE9F` | 링크, 활성 글자, 포커스 링 | 유지 |
| `--chip-active` / `-fg` | `var(--brand)` / `var(--brand-fg)` | 같음 | 선택 알약 | 유지 |
| `--fg` | `#201C19` | `#F3EFEB` | 본문, 제목 | **변경**(#000/#fff → 따뜻한 잉크/종이) |
| `--muted` | `#5F5852` | `#AAA29B` | 보조 텍스트(요약, 날짜, 메타, 푸터) | **변경**(P0, C1) |
| `--subtle` | `#8F8780` | `#79726C` | **텍스트 금지**: 비활성 아이콘, 목록 마커, 장식 | **신규**(대비 예외 계층) |
| `--hairline` | `#E4E1DD` | `#34302D` | 구분선 | **변경**(불투명) |
| `--ring-panel` | `rgba(32,28,25,0.06)` | `rgba(243,239,235,0.07)` | 패널 1px 링 | **신규**(C6) |
| `--code-bg` | `#F6F5F3` | `#121110` | 코드 블록 바탕 | **신규** |
| `--code-border` | `#E4E1DD` | `#2A2725` | 코드 블록 테두리 | **신규** |
| `--selection` | `rgba(170,146,129,0.28)` | `rgba(170,146,129,0.35)` | 텍스트 선택 | **신규** |

> 기획 6절 Q1(다크 brand 단계)에 대한 답: **다크용 brand 단계는 따로 두지 않는다.** brand 면은 선택 알약처럼 작은 면에만 쓰여 다크에서도 눈부시지 않고(다크 패널 대비 6.0:1로 오히려 또렷함), 큰 면(커버)은 2.2절의 다크 전용 견본 색을 쓴다.

#### 대비 계산표 (텍스트/배경, 기준 4.5:1)

| 텍스트 \ 배경 | surface | elevated | chip | chip-hover | canvas | code-bg |
|---|---|---|---|---|---|---|
| **라이트 fg** #201C19 | 16.91 | 15.52 | 14.48 | 13.22 | 13.32 | 15.52 |
| **라이트 muted** #5F5852 | **6.99** | 6.42 | **5.98** | 5.46 | 5.50 | 6.42 |
| **라이트 accent** #7A6555 | 5.50 | 5.05 | 4.70 | ⚠ 4.30 | ⚠ 4.33 | 5.05 |
| 라이트 subtle #8F8780 (텍스트 금지) | 3.53 | 3.24 | 3.02 | 2.76 | 2.78 | 3.24 |
| **다크 fg** #F3EFEB | 15.48 | 13.98 | 12.97 | 11.43 | 18.36 | 16.49 |
| **다크 muted** #AAA29B | **7.04** | 6.36 | **5.90** | 5.20 | 8.35 | 7.50 |
| **다크 accent** #C2AE9F | 8.30 | 7.50 | 6.96 | 6.13 | 9.85 | 8.85 |
| 다크 subtle #79726C (텍스트 금지) | 3.74 | 3.38 | 3.13 | 2.76 | 4.44 | 3.98 |
| brand-fg on brand (양 테마) | 5.36 | | | | | |

- 기존 라이트 muted 3.44:1(흰 패널), 3.31:1(칩)이 **6.99:1, 5.98:1**로 오른다.
- ⚠ 라이트 accent는 chip-hover와 canvas 위에서 4.5 미만. **규칙: accent 글자는 surface, elevated, chip, code-bg 위에서만 쓴다.** hover된 알약 글자는 `fg`로 바꾼다(아래 컴포넌트 스펙에 반영).
- subtle은 surface 위 3:1 이상이라 **비텍스트 UI 요소(아이콘, 경계, WCAG 1.4.11)** 에만 쓴다.
- 패널 vs 캔버스: 라이트 1.12 → **1.27**, 다크 1.08 → **1.19**, 여기에 `--ring-panel` 1px 링.

### 2.2 색: 커버 견본 (신규, `coverColors` 대체)

썸네일 없는 글의 커버(D3-A). **장식 요소**(`aria-hidden`)라 텍스트 대비 기준 대상이 아니다. 다크는 명도를 크게 낮춰 큰 면이 화면을 밝히지 않게 한다(H2).

| 견본 | 라이트 bg / ink | 다크 bg / ink | 느낌 |
|---|---|---|---|
| `--cover-1` sand | `#EDE6DF` / `#CDBBAC` | `#2A2420` / `#54463C` | 모래 |
| `--cover-2` clay | `#E6D3C6` / `#C29F88` | `#31241D` / `#6B4E3D` | 점토 |
| `--cover-3` bark | `#D5C5B8` / `#A68C7A` | `#262019` / `#7D6656` | 나무껍질 |
| `--cover-4` stone | `#E3E2DD` / `#B9B5AC` | `#22211F` / `#4F4C47` | 석재(무채) |
| `--cover-5` brand | `#AA9281` / `#8F7767` | `#3A3029` / `#8C7564` | 브랜드 |

토큰 이름은 `--cover-N-bg`, `--cover-N-ink`(N=1..5). Tailwind 매핑은 필요 없다. 컴포넌트에서 `style={{ "--c-bg": "var(--cover-3-bg)" }}`처럼 CSS 변수로 참조한다(원시 hex가 아니라 규칙 충족).

**선택 규칙**
- 색과 이니셜: **첫 태그** 해시로 견본 1~5 선택(같은 태그 = 같은 색, 같은 이니셜). 태그가 없으면 slug 해시.
- 결(pattern): **slug** 해시로 3종 중 하나(같은 태그 안에서도 글마다 구분).
- 이니셜: 첫 태그의 첫 글자(영문은 소문자, 한글은 첫 음절). 태그가 없으면 제목 첫 글자.

### 2.3 타이포그래피

폰트는 **Pretendard Variable 단일**(브랜드 제약). 코드에만 고정폭 추가.

| 토큰 | 값 | 용도 |
|---|---|---|
| `--font-sans` | 기존 유지 | 전체 |
| `--font-mono` | `"JetBrains Mono", ui-monospace, "D2Coding", Consolas, monospace` | **신규**. 인라인 코드와 코드 블록 전용(라벨, 날짜에는 쓰지 않음) |

스케일(모바일 → ≥768px). UI 본문 16px, 장문 17px 기준으로 비율 약 1.2~1.25. 숫자(날짜, 개수)는 `font-variant-numeric: tabular-nums`.

| 유틸리티(신규) | 크기 / 행간 / 굵기 / 자간 | 용도 |
|---|---|---|
| `text-display` | 30→40px / 1.2 / 700 / -0.025em | 글 상세 h1 |
| `text-title` | 24→30px / 1.3 / 650 / -0.02em | 홈 인트로 h1, 페이지 h1, 커버스토리 제목 |
| `text-heading` | 20→22px / 1.35 / 650 / -0.015em | 섹션 제목(같은 태그의 글, 태그 카드 이름) |
| `text-card` | 17→18px / 1.4 / 600 / -0.01em | 카드 제목 |
| `text-body` | 16px / 1.65 / 400 | UI 본문, 요약 |
| `text-prose` | 17px / 1.75 / 400 | 글 상세 본문(한글 장문) |
| `text-meta` | 14px / 1.45 / 450 | 날짜, 태그, 푸터, 알약(기존 13px → 14px) |
| `text-micro` | 12px / 1.4 / 500 | 코드 블록 언어 라벨만 |

- 대문자 라벨, 자간을 넓힌 eyebrow 금지.
- 본문 줄 길이 `max-width: 68ch`(17px 기준 약 680px, 한글 약 38~40자). 모바일 390px에서 본문 폭 342px.
- 제목에 `text-wrap: balance`, 본문 단락에 `text-wrap: pretty`, 전체에 `word-break: keep-all`(한글 어절 단위 줄바꿈).

### 2.4 간격

4px 기반. Tailwind 기본 스케일을 그대로 쓰되 의미값을 고정한다.

| 의미 | 값 | 비고 |
|---|---|---|
| 셸 바깥 여백 | 8px(모바일) / 16px(≥768) | 유지 |
| 패널 사이 간격 | 8px | 유지 |
| 패널 안쪽 여백 | 16px(모바일) / 32px(≥768) / 40px(≥1280) | 모바일 20 → 16 (P6 줄 길이 확보) |
| 섹션 간 | 48px(모바일) / 64px(≥768) | |
| 카드 그리드 | gap-x 24px, gap-y 40px | 유지 |
| 인접 클릭 대상 | ≥ 8px | G2 |
| 본문 단락 | 1.25em, h2 위 2.6em / 아래 0.8em | |

### 2.5 라운드

| 토큰 | 값 | 대상 | 기존 대비 |
|---|---|---|---|
| `--radius-panel` | 20px | 헤더·본문 패널 | 유지 |
| `--radius-cover` | 14px (모바일 행형 썸네일 10px) | 커버, 이어 읽기 면, 태그 카드 | **신규**(하드코딩 14px 토큰화) |
| `--radius-code` | 12px | 코드 블록, 본문 이미지 | **신규** |
| `--radius-inline` | 6px | 인라인 코드 | **신규** |
| `rounded-full` | | 알약, 토글, 내비 링크 | 유지 |

### 2.6 그림자

카드와 패널에 그림자를 쓰지 않는다(평면 작업대). 구분은 명도 차와 `--ring-panel`로 한다.

| 토큰 | 라이트 | 다크 | 용도 |
|---|---|---|---|
| `--shadow-panel` | `0 0 0 1px var(--ring-panel)` | 같음 | 헤더·본문 패널 **신규** |
| `--shadow-pop` | `0 6px 20px -6px rgba(32,28,25,.18), 0 0 0 1px var(--ring-panel)` | `0 6px 20px -6px rgba(0,0,0,.6), 0 0 0 1px var(--ring-panel)` | skip link, 떠 있는 작은 요소 **신규** |

### 2.7 모션

| 토큰 | 값 | 용도 |
|---|---|---|
| `--duration-fast` | 150ms | 색 전환(hover, active), 아이콘 교체 |
| `--duration-base` | 250ms | 상태 전환, 복사 확인 |
| `--duration-slow` | 400ms | 페이지 전환(기존 350ms 토큰화), 커버 결 이동 |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | 기존 값 유지. 등장, 전환 |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | 왕복 전환 |
| spring(motion) | `stiffness 420, damping 36` | 알약 layoutId 이동(유지) |

규칙
- 퇴장은 진입보다 짧게(퇴장 = duration × 0.7).
- 첫 로드 애니메이션 없음(기존 `useAnimateIn` 유지).
- **카드 hover 효과 축소**: 커버 확대(scale 1.04, 500ms)를 없애고 커버의 **결이 6px 이동**(400ms) + 제목 색이 `accent`로 바뀐다. 이미지 커버는 이동 없이 `brightness(0.96)`.
- **reduced-motion**: 아래 CSS 전역 규칙으로 CSS 전환을 끈다. motion 라이브러리는 기존 `MotionConfig reducedMotion="user"` 유지: 알약 이동과 카드 재정렬은 즉시 전환, 페이지 전환은 transform 없이 opacity만.

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

### 2.8 기존 토큰 매핑 요약

| 구분 | 토큰 |
|---|---|
| **유지** | `--brand`, `--brand-fg`, `--accent`, `--chip-active`, `--chip-active-fg`, `--radius-panel`, `--font-sans` |
| **값 변경** | `--canvas`(라이트), `--surface`(다크), `--elevated`, `--elevated-hover`, `--chip`, `--fg`, `--muted`, `--hairline` |
| **신규** | `--chip-hover`, `--subtle`, `--ring-panel`, `--code-bg`, `--code-border`, `--selection`, `--cover-{1..5}-{bg,ink}`, `--font-mono`, `--radius-cover`, `--radius-code`, `--radius-inline`, `--shadow-panel`, `--shadow-pop`, `--duration-{fast,base,slow}`, `--ease-out`, `--ease-in-out`, 타이포 유틸리티 8종 |
| **삭제** | 없음(관리자 화면이 같은 토큰을 쓰므로 이름은 모두 보존) |

> 관리자 화면 영향: `/admin/**`도 `--muted`, `--elevated`, `--chip`을 쓴다. 이름을 유지하므로 깨지지 않고 대비만 좋아진다. 관리자 코드는 수정하지 않는다(범위 밖).

---

## 3. 컴포넌트 스펙

공통 상태 규칙
- **hover**: 포인터 장치에서만(Tailwind v4 `hover:`는 기본으로 `@media (hover: hover)`). hover 없이도 모든 기능이 동작한다.
- **focus-visible**: 전역 링 유지(`2px solid var(--accent)`, offset 2px). hover와 별개로 항상 보인다. outline은 border-radius를 따른다.
- **active(누름)**: 바탕을 한 단계 진하게(`chip-hover`). scale 변형은 쓰지 않는다.
- **disabled**: 공개 페이지에는 비활성 컨트롤이 거의 없다. 정의만 해 둔다: 글자·아이콘 `--subtle`, `cursor: not-allowed`, `aria-disabled="true"`(대비 예외 허용 대상).
- **히트 영역**: 시각 크기가 44px 미만이면 `::before { position:absolute; inset: -Npx }`로 넓힌다. 표의 "히트" 열이 기준.

### 3.1 셸(레이아웃)

```
┌ canvas ─────────────────────────────────────────┐
│ [본문으로 건너뛰기]  (포커스 시에만 보이는 skip link)  │
│ ┌ header panel (스티키 아님) ─────────────────┐  │
│ └─────────────────────────────────────────────┘  │
│ ┌ main panel ─────────────────────────────────┐  │
│ │ <main id="main" tabIndex={-1}> …             │  │
│ │ ─────────── hairline ───────────             │  │
│ │ footer                                        │  │
│ └─────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
```

- 최대 폭 1152px(`max-w-6xl`) 유지. 패널: `bg-surface rounded-panel shadow-panel`.
- **Skip link**: body 첫 요소. 평소엔 화면 밖, 포커스 시 좌상단 12px에 `bg-chip-active text-chip-active-fg h-11 px-4 rounded-full text-meta font-medium shadow-pop`.

### 3.2 헤더 (D1-A)

```
390:  [My Dev Blog]                 [태그] [소개] (◐)
1280: [My Dev Blog]   [태그] [소개]                      (◐)
```

| 요소 | 시각 | 히트 | 상태 |
|---|---|---|---|
| 로고(사이트 이름) | 18px / 650, `fg` | 높이 44 | hover `accent`. `/`에서 `aria-current="page"`(시각 변화 없음) |
| 내비 `태그`, `소개` | 15px, 높이 36, px 12, `rounded-full` | 44 이상(`::before inset -4px 0`) | 기본 `muted` / hover `fg` + bg `chip` / **활성** `fg` 600 + bg `chip` / focus 링 |
| 테마 토글 | 40×40 원, bg `chip`, 아이콘 16px `muted` | 44×44 | hover `fg` + bg `chip-hover` / active bg `chip-hover` / `aria-label="테마 전환"` |

- 메뉴: "전체 글" 삭제(로고가 홈), RSS는 푸터로 이동.
- **활성 판정은 경로 접두사로**(C4): `/tags`, `/tags/*` → 태그 / `/about` → 소개 / `/`, `/posts/*` → 메뉴 활성 없음(로고가 홈 역할).
- 활성 표시를 accent 글자 대신 `fg` 굵게 + chip 바탕으로 한 이유: accent는 chip-hover 위에서 4.5 미만이라 상태가 겹칠 때 안전하지 않다.
- 배치: 390px에서 로고 왼쪽, 메뉴와 토글은 오른쪽 묶음(`ml-auto`). ≥768px에서 메뉴는 로고 오른쪽 24px, 토글만 `ml-auto`.
- **320px 검증**: 사용 가능 폭 = 320 - 셸 16 - 헤더 패딩 24 = 280px. 기본 크기 합계(로고 약 118 + 내비 2×약 54 + 간격 4×2 + 토글 44 ≈ 278)가 한계에 붙으므로, **360px 미만에서 로고 16px, 내비 px 8**로 줄여 약 250px로 맞춘다. 사이트 이름이 더 길면 로고에 `truncate`(전체 이름은 `title`).
- 검색 자리(Q6): **지금은 잡지 않는다.** 추가할 때 토글 왼쪽 44px 아이콘 버튼으로 넣으면 되고, 빈 자리는 모바일 폭만 차지한다.

### 3.3 태그 필터 알약 (D4-A, D6-A)

| 요소 | 값 |
|---|---|
| 형태 | `<nav aria-label="태그">` 안의 링크 목록. "전체" → `/`, 태그 → `/tags/[tag]` |
| 알약 | 높이 36, px 14, `rounded-full`, `text-meta`, gap 8 |
| 히트 | 높이 44(`::before inset -4px 0`) |
| 기본 | bg `chip`, 글자 `muted` |
| hover | bg `chip-hover`, 글자 `fg` |
| 선택(`aria-current="page"`) | bg `chip-active`(brand), 글자 `brand-fg` 600. 선택 배경은 motion `layoutId="tag-pill"`로 이동(기존 유지) |
| focus | 전역 링 |
| 표기 | `#` 없이 `nextjs`. 개수 표시 없음 |
| 반응형 | 390: **한 줄 가로 스크롤**(`overflow-x:auto`, 스크롤바 숨김, `scroll-snap-type: x proximity`). 패널 좌우 끝까지 펼치되(음수 마진 -16px) **가장자리 여백 16px를 항상 유지**: 시작 패딩 16px + `scroll-padding-inline: 16px`(스냅 후에도 알약이 패널 끝에 붙지 않게) + 끝 스페이서(`::after` 8px, gap 8px과 합쳐 16px — 스크롤 컨테이너의 끝 padding을 무시하는 브라우저 대응) + 양 끝 페이드 마스크(왼쪽 16px, 오른쪽 24px). 목업 `.pills` 참고. 선택 알약이 보이도록 마운트 시 `scrollIntoView({ inline: "nearest", block: "nearest" })`. ≥768: 줄바꿈 |

애니메이션 유지 방법: `/`와 `/tags/[tag]`가 같은 레이아웃(라우트 그룹 `(feed)/layout.tsx`)을 공유하고, 필터는 그 레이아웃 안의 클라이언트 컴포넌트에서 `usePathname()`으로 선택값을 정한다. 레이아웃이 다시 마운트되지 않으므로 layoutId 이동이 이어진다.

### 3.4 글 카드

```
≥640 (그리드)                       390 (행형)
┌────────────────┐                  ┌──────┐ nextjs │ 2026년 11월 30일
│  견본 커버 16:10  │                  │ 커버  │ 캐시 컴포넌트로 블로그를
└────────────────┘                  └──────┘ 정적으로 만들기
nextjs │ 2026년 11월 30일              112×70   (요약 숨김)
캐시 컴포넌트로 블로그를 정적으로…
요약 두 줄…
```

| 요소 | 값 |
|---|---|
| 구조 | `<article>` 안 제목 링크가 카드 전체를 덮음(`after:inset-0`, 기존 유지). 메타의 태그 링크만 `z-10`으로 위에 |
| 커버 | 3.5절 견본 커버. 이미지가 있으면 `object-cover`. 비율 16:10 고정 |
| 메타 | `text-meta muted`: 태그 링크, 세로 헤어라인(1×12), `<time>` |
| 메타 태그 링크 히트 | 시각 20px → **44px**(`::before inset -12px -6px`). 옆 날짜는 링크가 아니라 간격 문제 없음 |
| 제목 | `text-card`, 2줄 말줄임, `fg` |
| 요약 | 15px `muted`, 2줄 |
| hover | 제목 `accent`(150ms), 커버 결 6px 이동(400ms). 밑줄 그리기 효과 삭제 |
| focus | 제목 링크 포커스 시 **카드 외곽에 링**(`article:has(> * :focus-visible)`에 `outline 2px accent, offset 6px, radius 18px`). 제목 링크 자체 링은 끔 |
| active | 제목 `accent`, 커버 `brightness(0.97)` |
| 반응형 | 390: **행형**(커버 112×70 왼쪽, radius 10, 오른쪽 메타+제목, 요약 숨김, 행 사이 헤어라인, 행 간격 20) / 640~1023: 2열 / **≥1024: 3열**(Q3) |

> 3열 근거: 1280px에서 2열 커버가 516×322로 화면을 압도한다(기획 Q3). 3열이면 약 347×217로 첫 두 화면에 글 6개가 들어오고, 견본 색 묶음이 더 잘 보인다.

### 3.5 견본 커버 (썸네일 없는 글, D3-A): 이 스펙의 대표 요소

```
┌──────────────────────────────┐  bg: --cover-N-bg
│ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ │  결: --cover-N-ink, 1px 선/점/원
│ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ │
│ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱   ███  │  이니셜: 높이의 약 130%, 800
│ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱ ╱   ██ ██  │  오른쪽 아래로 잘림, ink 색
└─────────────────────█───█──┘
```

| 항목 | 값 |
|---|---|
| 비율 | 16:10 고정(CLS 방지), `radius-cover` |
| 결 3종 | **사선** `repeating-linear-gradient(135deg, ink 0 1px, transparent 1px 11px)` / **점** `radial-gradient(ink 1.2px, transparent 1.7px) 0 0 / 14px 14px` / **동심원** `repeating-radial-gradient(circle at 100% 100%, transparent 0 13px, ink 13px 14px)` |
| 결 농도 | 라이트 opacity 0.55, 다크 0.7 |
| 이니셜 | Pretendard 800, 커버를 `container-type: size`로 두고 `font-size: 130cqh`, 자간 -0.06em, 행간 0.8, `right: -3%; bottom: -18%`, 색 ink |
| 텍스트 | **없음**(제목, 태그 배지 삭제로 H1 해결). 전체 `aria-hidden` |
| hover | 결 `background-position` 6px 이동, 400ms `ease-out`. reduced-motion에선 없음 |
| `bare` 변형 | 관리자용 `bare` prop은 유지하되 이니셜 없이 견본 색 + 결만(관리자 코드 수정 불필요) |

### 3.6 커버스토리(최신 글) (Q4: 유지, 표현 변경)

"커버스토리" 라벨을 삭제한다. 최신 글이라는 사실은 크기와 배치로 전한다.

| 뷰포트 | 레이아웃 |
|---|---|
| ≥1024 | 그리드 `7fr 5fr`, 커버(왼쪽, 16:10) + 텍스트(오른쪽). 텍스트 블록은 **아래 정렬**(`align-self: end`, H3 공백 해결), 제목 `text-title` 최대 3줄, 요약 16px 3줄, 메타 맨 위 |
| 768~1023 | 커버 위, 텍스트 아래, 제목 `text-title` |
| 390 | 커버 전체 폭 16:10 + 제목 24px + 요약 3줄. 아래 일반 글이 **행형**이라 크기 차이로 분명히 구분(H3) |
| 상태 | 카드와 같음(제목 링크가 전체를 덮음) |
| 노출 | 홈(`/`)에서만. `/tags/[tag]`에서는 없음(기존 동작 유지) |

### 3.7 홈 인트로 (H5)

```
개발하면서 배운 것들을 기록합니다.       ← h1, text-title, fg
Your Name │ 글 12개                     ← text-meta muted
```

- h1 문구는 `site.description`을 그대로 쓰거나 새 설정값 `site.tagline`(10절 U4). 이 h1이 라우트 이동 포커스 대상.
- 바로 아래 태그 필터 → 커버스토리 → 글 목록.

### 3.8 글 상세 머리

```
[‹ 목록]                                  ← 44px 히트, muted, hover fg + chip
[nextjs] [react]                          ← 태그 칩
캐시 컴포넌트로 블로그를 정적으로 만들기     ← h1 text-display
Next.js 16의 Cache Components로 …         ← 요약 18px muted
2026년 11월 30일 │ 6분 분량 │ 12월 1일 수정  ← text-meta muted
───────────────────────── hairline
```

| 요소 | 값 |
|---|---|
| 뒤로 링크 | 셰브런 SVG + "목록", 높이 44, `-ml-3 px-3 rounded-full`, hover bg `chip`. 대상은 항상 `/` |
| 태그 칩 | 높이 32, px 12, bg `chip`, 글자 `muted`, `#` 없음, 히트 44(`::before inset -6px 0`), gap 8 |
| 메타 | 발행일, 읽는 시간(`max(1, round(본문 글자 수 / 500))`분, 런타임 계산), 수정일(발행일과 날짜가 다를 때만) |
| 폭 | 본문과 같은 열(최대 68ch) |

### 3.9 본문(prose)

| 요소 | 스펙(라이트·다크 공통, 색은 토큰) |
|---|---|
| 단락 | `text-prose`(17/1.75), `fg`, `word-break: keep-all` |
| h2 | 24→26px / 1.35 / 650, 위 2.6em. **앵커**: `id` 부여, `#` 링크(24px 히트 44). ≥1280은 제목 왼쪽 바깥 여백에, 그 아래는 제목 뒤에 붙인다. 평소 `subtle`, 제목 hover나 링크 focus 시 `accent`. hover가 없는 터치 기기에서도 항상 보인다. `aria-label="'제목' 섹션 링크"` |
| h3 | 19→20px / 1.4 / 650, 위 2em, 앵커 동일 |
| 링크 | `accent`, 밑줄 1px offset 4px, hover 밑줄 2px |
| 인라인 코드 | **백틱 제거**(`code::before, code::after { content: none }`), `font-mono` 0.88em, bg `chip`, px 0.35em, py 0.12em, `radius-inline`, 글자 `fg`(14.48 / 12.97:1) |
| 코드 블록 | 3.10절 |
| 인용 | 왼쪽 3px `brand` 선, 글자 `muted`, 이탤릭 없음(한글 이탤릭은 가독성이 나쁨) |
| 목록 | 마커 `subtle`(비텍스트), 항목 간 0.4em |
| 이미지 | `radius-code`, 캡션 `text-meta muted` 가운데 |
| 표 | 가로 스크롤 래퍼, 헤더 행 bg `elevated`, 테두리 `hairline` |
| hr | `hairline`, 위아래 3em |
| 선택 영역 | `::selection { background: var(--selection) }` |

### 3.10 코드 블록 (Q2: 검증된 테마 + 배경만 토큰)

```
┌ code-bg, 1px code-border, radius 12 ──────────────┐
│ tsx                                      [⧉]      │ ← 헤더 바 44px
│───────────────────────────────────────────────────│
│ export default async function Page() {           │ ← 14px/1.7 mono
│   "use cache";                                    │
└───────────────────────────────────────────────────┘
```

- 문법 강조: **GitHub Light / GitHub Dark 색**(shiki 테마 `github-light` / `github-dark`), 배경만 `--code-bg`로 덮어쓴다. 브랜드 톤 커스텀 팔레트는 대비 검증 비용이 커서 쓰지 않는다.
  - 라이트(#F6F5F3 위): 기본 #1F2328 14.50, 주석 #59636E 5.61, 키워드 #CF222E 4.92, 문자열 #0A3069 11.75, 함수 #8250DF 4.63, 상수 #0550AE 6.97. 모두 4.5 이상.
  - 다크(#121110 위): 기본 #E6EDF3 15.96, 주석 #8B949E 6.13, 키워드 #FF7B72 7.48, 문자열 #A5D6FF 12.27, 함수 #D2A8FF 9.69, 상수 #79C0FF 9.70.
  - 테마 전환: shiki 이중 테마 출력(`--shiki-light` / `--shiki-dark` 변수)을 `.dark` 클래스로 전환.
- 헤더 바: 언어 라벨(`text-micro muted`, 소문자 그대로) + **복사 버튼**(36×36, 히트 44, 아이콘 + 숨긴 텍스트 "코드 복사"). 누르면 아이콘이 체크로 바뀌고 `aria-live="polite"`로 "복사했습니다" 알림, 2초 뒤 복귀.
- 본문: 14px/1.7, 좌우 패딩 20px, 가로 스크롤(줄바꿈 안 함), `tabIndex=0` + `role="region"` + `aria-label="tsx 코드"`로 키보드 스크롤 가능.

### 3.11 글 하단: 이어 읽기 (P4, G7)

```
──────── hairline ────────
[ ‹ 이전 글             ] [             다음 글 › ]   ← 2칸, 390에선 세로 2행
  Prisma 7로 옮기며 …        Better Auth 세션 …
같은 태그의 글                                     ← text-heading
[행형 카드 ×3]
```

- 이전/다음: `elevated` 면, `radius-cover`, 패딩 16→20, 라벨 `text-meta muted`, 제목 `text-card` 2줄. hover bg `elevated-hover`, focus 링. 한쪽이 없으면 그 칸을 비운다(방향이 의미를 가지므로 다른 칸을 늘리지 않음).
- 같은 태그의 글: 첫 태그 기준 최신 3개(현재 글 제외), 모든 뷰포트에서 행형 카드. 0개면 섹션 생략.
- 데이터: 새 조회 함수(예: `getAdjacentPosts(slug)`, `getRelatedPosts(tag, exclude)`). 스키마 변경 없음.

### 3.12 목차 자리 (D5-A)

이번엔 구현하지 않는다. ≥1280px에서 상세를 3칸 그리드(`grid-cols-[1fr_minmax(0,68ch)_1fr]`)로 두어 다음 차수에 오른쪽 칸에 스티키 목차를 넣을 수 있게만 한다. 지금 오른쪽 칸은 비어 있다(왼쪽 칸은 h2 앵커 `#`가 쓴다).

### 3.13 푸터 (C7)

```
──────── hairline ────────
© 2026 Your Name                       RSS   소개   GitHub
```

| 요소 | 값 |
|---|---|
| 위치 | 본문 패널 맨 아래, 위 64px, hairline 아래 16px |
| 글자 | `text-meta muted`(6.99 / 7.04:1) |
| 링크 | RSS(`/feed.xml`), 소개(`/about`), GitHub(`site.github`, 없으면 생략). 높이 44, px 8, hover `fg` + 밑줄 |
| 390 | 저작권과 링크를 두 줄로 |

### 3.14 태그 목록 `/tags` (T1)

```
태그                                    ← h1 text-title
주제 4개                                 ← muted
┌ ▬▬▬ (견본 색 막대) ─────────┐ ┌ ▬▬▬ ───────────┐  ← ≥768 2열
│ nextjs                    3 │ │ react         2 │
│ 캐시 컴포넌트로 …             │ │ …               │
│ Route Handler에서 …         │ │                 │
└─────────────────────────────┘ └─────────────────┘
```

- 항목: 맨 위에 그 태그의 견본 색 막대(높이 6, radius full; 커버와 같은 색이라 시각적으로 이어짐), 태그 이름 `text-heading`(링크 → `/tags/[tag]`), 글 수 `muted tabular-nums`, 최근 글 제목 2개(각각 글 링크, 15px, 히트 44).
- 면: `elevated`, `radius-cover`, 패딩 20. 안에 링크가 여럿이라 카드 전체를 덮는 링크는 쓰지 않는다.

### 3.15 태그별 `/tags/[tag]` (T2)

- 홈과 같은 `(feed)` 레이아웃. 인트로 자리에 h1 `nextjs`(text-title) + `글 3개`(muted). **설명 문장 삭제**. 알약에서 `nextjs`가 선택 상태라 같은 정보가 3번에서 2번으로 준다.
- "전체" 알약은 `/`로 이동(같은 레이아웃 공유라 맥락 단절 없음).

### 3.16 소개 `/about` (P2, 템플릿)

```
(프로필 72px 원)  Your Name
                  한 줄 소개
관심 분야         [nextjs] [postgres] [디자인 시스템]
연락              GitHub   이메일   RSS          ← 각 44 히트
대표 글           행형 카드 ×3
```

- 모든 데이터는 `src/lib/site.ts` 설정값 + `public/profile.jpg` 정적 파일로 해결(DB 불필요). 비어 있는 항목은 블록째 숨긴다. 받을 문구는 10절.

### 3.17 404 (A2, P2)

- h1 "페이지를 찾을 수 없습니다", 설명 "주소가 바뀌었거나 삭제된 글입니다. 최근 글이나 태그에서 찾아보세요."
- 주 버튼 "홈으로"(brand 알약, 높이 44), 아래 최근 글 3개(행형), 태그 알약 목록.

---

## 4. 페이지별 레이아웃 요약

| 페이지 | 390 | 768 | 1280 |
|---|---|---|---|
| `/` | 인트로 → 알약(가로 스크롤) → 커버스토리(세로) → 행형 목록 → 푸터 | 인트로 → 알약(줄바꿈) → 커버스토리(세로) → 2열 | 인트로 → 알약 → 커버스토리(7:5, 텍스트 아래 정렬) → 3열 |
| `/tags/[tag]` | h1 + 개수 → 알약 → 행형 목록 | 2열 | 3열 |
| `/posts/[slug]` | 머리 → 본문(342px) → 이전/다음(세로) → 같은 태그 | 본문 68ch 가운데 | 3칸 그리드(앵커 여백 / 본문 68ch / 목차 자리) |
| `/tags` | 1열 태그 카드 | 2열 | 2열 |
| `/about` | 1열 | 1열 68ch | 1열 68ch, 왼쪽 정렬 |
| 404 | 메시지 가운데 + 목록 왼쪽 정렬 | 같음 | 같음(최대 폭 560) |

정렬 원칙: **텍스트는 모두 왼쪽 정렬**(404 상단 메시지만 가운데). 양쪽 정렬 금지(한글 자간이 벌어짐).

---

## 5. 상호작용·포커스 흐름

1. 첫 Tab → skip link 보임 → Enter → `#main`으로 포커스.
2. 클라이언트 라우트 이동 후 새 페이지의 **h1**(`tabIndex={-1}`, 프로그램 포커스라 링 없음)으로 포커스 이동 + 맨 위로 스크롤. 첫 로드에는 이동하지 않는다. 구현 위치: `PageTransition`의 마운트 효과(`hasHydrated`가 true일 때만).
3. **예외**: `(feed)` 레이아웃 안의 알약 이동(`/` ↔ `/tags/x`)은 포커스를 알약에 그대로 두고, `aria-live="polite"` 영역에 "nextjs 글 3개"를 알린다. 필터를 연속으로 누를 때 포커스가 h1로 튀지 않게 하기 위해서다.
4. 앵커(`#heading`) 이동 시 `scroll-margin-top: 24px`(헤더가 스티키가 아니라 작게).

---

## 6. 접근성 체크리스트

| # | 항목 | 기준 | 스펙 반영 위치 |
|---|---|---|---|
| A1 | 텍스트 대비 | 4.5:1(큰 글자 3:1) | 2.1 표. muted 6.99 / 7.04, accent 사용 위치 제한 |
| A2 | 비텍스트 대비 | UI 경계·아이콘 3:1 | 토글 아이콘 `muted`, 포커스 링 accent 5.50 / 8.30 |
| A3 | 히트 영역 | ≥44×44, 간격 ≥8 | 3.2, 3.3, 3.4, 3.8, 3.10, 3.13의 "히트" |
| A4 | 키보드 순서 | 모든 링크·버튼 Tab 도달, 순서 = 시각 순서 | 카드당 Tab 2회(제목, 태그) |
| A5 | 포커스 표시 | hover와 별개, 항상 보임 | 전역 링, 카드 외곽 링 |
| A6 | Skip link | 첫 Tab에 노출 | 3.1 |
| A7 | 라우트 이동 포커스 | h1로 | 5절 |
| A8 | 현재 위치 | `aria-current="page"` | 헤더(접두사), 알약 |
| A9 | 장식 숨김 | 커버, 결, 구분선 `aria-hidden` | 3.5 |
| A10 | 아이콘 버튼 이름 | `aria-label` 또는 숨긴 텍스트 | 토글, 복사, 앵커 |
| A11 | 상태 알림 | 복사 완료, 필터 결과 `aria-live="polite"` | 3.10, 5절 |
| A12 | 모션 | reduced-motion에서 이동·확대 없음 | 2.7 |
| A13 | 확대·좁은 폭 | 200% 확대, 320px에서 가로 넘침 0(코드·표 내부 스크롤 제외) | 3.2 320px 규칙 |
| A14 | 문서 구조 | `lang="ko"`, 페이지당 h1 1개, 제목 단계 건너뛰지 않음 | 4절 |
| A15 | 대체 텍스트 | 커버 이미지는 장식(`alt=""`), 본문 이미지는 마크다운 alt 필수(작성 가이드) | 3.9 |
| A16 | 색만으로 정보 전달 금지 | 견본 색은 보조, 태그 이름은 메타에 항상 텍스트로 | 3.4 |
| A17 | 코드 블록 키보드 스크롤 | `tabIndex=0` + 이름 | 3.10 |

검증(구현 후): 기획서 G1~G8 측정 스크립트 재실행, Lighthouse(모바일) 접근성 ≥95.

---

## 7. 반응형 기준점

| 이름 | 최소 폭 | 주요 변화 |
|---|---|---|
| 기본 | 0 | 1열, 행형 카드, 알약 가로 스크롤, 패널 패딩 16 |
| 좁은 폭 보정 | 최대 359 | 헤더 로고 16px, 내비 px 8 |
| `sm` | 640 | 카드 2열 |
| `md` | 768 | 패널 패딩 32, 셸 여백 16, 알약 줄바꿈, 타이포 큰 단계 |
| `lg` | 1024 | 카드 3열, 커버스토리 7:5 가로 |
| `xl` | 1280 | 패널 패딩 40, 상세 3칸 그리드, 앵커 `#` 왼쪽 여백 |

---

## 8. 기획 질문(6절)에 대한 답

| Q | 답 |
|---|---|
| 1 다크 brand 단계 | 두지 않음. 큰 면은 다크 전용 견본 색(2.2) |
| 2 코드 팔레트 | GitHub Light/Dark + 배경만 토큰(3.10) |
| 3 그리드 열 | ≥1024 3열, 640~1023 2열, 모바일 행형 |
| 4 커버스토리 | 유지. 라벨 삭제, 크기·배치로 구분(3.6) |
| 5 소개 페이지 문구 | 10절 U6 |
| 6 검색 자리 | 지금은 잡지 않음(3.2) |

---

## 9. 프론트팀 구현 순서 제안

단계마다 독립 커밋이 가능하게 나눴다. P0 먼저.

| 순서 | 내용 | 우선 | 변경 대상 파일 |
|---|---|---|---|
| 1 | 색·라운드·그림자·모션 토큰, reduced-motion 전역 규칙, `::selection`, 타이포 유틸리티, 견본 토큰 | P0 | `src/app/globals.css` |
| 2 | 셸: skip link, `#main`, 패널 링·패딩, 푸터 확장 | P0/P1 | `src/app/layout.tsx`, `src/lib/site.ts`(`github`, `tagline` 등 설정값) |
| 3 | 헤더: 메뉴 축소, 접두사 활성, 44px 히트, 360px 미만 보정 / 토글 44px | P0 | `src/components/header.tsx`, `src/components/theme-toggle.tsx` |
| 4 | 라우트 이동 시 h1 포커스(필터 이동 예외) | P0 | `src/components/motion.tsx`, `src/app/template.tsx` |
| 5 | 견본 커버(`PostCover` 재작성, `bare` 유지), 카드 hover/focus, 메타 히트, 행형 카드, 3열, 커버스토리 재배치, `TagLink`의 `#` 제거 | P0/P1 | `src/components/post-list.tsx`(관리자가 쓰는 `pillClass`, `PostCover` export 유지) |
| 6 | 피드 레이아웃 공유 + URL 기반 필터(D4-A), 홈 인트로, 태그 페이지 머리 정리 | P1 | 신규 `src/app/(feed)/layout.tsx`, `src/app/page.tsx` → `src/app/(feed)/page.tsx`, `src/app/tags/[tag]/page.tsx` → `src/app/(feed)/tags/[tag]/page.tsx`, `src/components/home-feed.tsx`(필터 클라이언트 컴포넌트로 축소) |
| 7 | 상세 본문: 인라인 코드 백틱 제거(P0), prose 스타일, 제목 id·앵커, 코드 강조·언어 라벨·복사 버튼 | P0/P1 | `src/app/posts/[slug]/page.tsx`, `src/lib/posts.ts`(marked 렌더러: 제목 id, 코드 강조), 신규 `src/components/code-copy.tsx` |
| 8 | 상세 머리(읽는 시간, 수정일, 뒤로 링크, 칩), 이어 읽기 | P1 | `src/app/posts/[slug]/page.tsx`, `src/lib/posts.ts`(이전/다음, 같은 태그 조회) |
| 9 | `/tags` 목록형 | P1 | `src/app/tags/page.tsx`, `src/lib/posts.ts`(태그별 최근 글 2개) |
| 10 | 소개 템플릿, 404 확장 | P2 | `src/app/about/page.tsx`, `src/app/not-found.tsx`, `public/profile.jpg`(선택) |
| 11 | 폰트 로딩(C9): Pretendard self-host 또는 preload, 코드 폰트 | P2 | `src/app/layout.tsx` |

주의
- 라우트 그룹 이동(6번)은 URL을 바꾸지 않는다. `ensureStatic`, `instant`, `generateStaticParams`는 파일과 함께 옮긴다. 이 Next.js 버전의 라우트 그룹·레이아웃 동작은 `node_modules/next/dist/docs/`에서 확인할 것(AGENTS.md).
- 코드 강조를 요청 시 렌더링할지 저장 시점에 HTML로 굳힐지는 캐시 전략에 맞춰 프론트팀이 정한다. 상세가 SSG/ISR이라 런타임 비용은 캐시된다.
- 관리자 화면 파일은 수정하지 않는다. 토큰 값 변경으로 관리자 화면 대비가 좋아지는 부수 효과만 있다.

---

## 10. 사용자 결정·입력이 필요한 항목

| # | 항목 | 디자인팀 기본값(그대로 진행 가능) |
|---|---|---|
| U1 | 모바일 일반 카드를 **행형(작은 썸네일 + 제목)** 으로 바꾸기 | 채택(커버스토리와 구분, 첫 화면 글 수 증가) |
| U2 | 데스크톱(≥1024) **3열** 그리드 | 채택 |
| U3 | 코드 강조용 **새 의존성 `shiki`**, 코드 폰트 **JetBrains Mono** 추가 | 둘 다 추가 |
| U4 | 홈 인트로 h1 문구(`site.tagline`) | `site.description`을 문장형으로 쓴다("개발하면서 배운 것들을 기록합니다.") |
| U5 | 푸터 GitHub 주소(`site.github`) | 없으면 링크 생략 |
| U6 | 소개 페이지 문구: 이름, 한 줄 소개, 프로필 이미지 유무, 관심 분야 3~5개, 연락 수단(GitHub/이메일), 대표 글 slug 3개 | 비어 있으면 해당 블록 숨김 |
| U7 | 글자색을 순흑(#000)·순백(#fff) 대신 따뜻한 잉크(#201C19)·종이(#F3EFEB)로 | 변경(대비 16.9 / 15.5:1) |

---

## 11. ui-ux-pro-max 검색 스크립트 검증 결과

실행: `python -I scripts/search.py …`(Python 3.12, ui-ux-pro-max 2.15.0). 결과와 다른 결정은 근거와 함께 반영하거나 유지 이유를 적었다.

| 질의 | 스크립트 결과(요지) | 이 스펙의 처리 |
|---|---|---|
| `"developer tech blog reading editorial" --design-system` | 스타일 **Swiss Modernism 2.0**(그리드, 절제, 명확한 위계, 라이트·다크 지원, 접근성 위험 낮음). 색 `#18181B`/`#FAFAFA` + 분홍 accent `#EC4899`. 폰트 Libre Bodoni + Public Sans. 패턴 Scroll-Triggered Storytelling(진행 표시줄 권장) | **스타일 방향은 일치**: 평면 패널, 그리드, 장식 최소화, 명확한 위계. **색과 폰트는 채택하지 않음**: 브랜드 #AA9281과 Pretendard는 승인된 제약(기획 3.5절)이고, Bodoni와 Public Sans는 한글 글리프가 없어 한국어 본문에 쓸 수 없다. 분홍 accent는 브랜드와 충돌한다. **패턴도 채택하지 않음**: 스크롤 연출은 목록·장문 블로그에 맞지 않고 "첫 로드 애니메이션 없음" 원칙과 충돌한다. 진행 표시줄은 기획의 P2 후보로 그대로 둔다 |
| `"touch target size spacing" --domain ux` | 플랫폼별 기준: iOS 44pt, Android 48dp, 웹은 WCAG Target Size(최소 24px + 예외) | **44px 유지**. 웹 최소 기준(24px)보다 엄격하지만 기획 G2에서 승인된 성공 기준이고, 실사용이 모바일 터치 중심이다 |
| `"skip link focus route change" --domain ux` | 내비가 있는 페이지에 "본문으로 건너뛰기" 제공 | 일치(3.1, A6) |
| `"reduced motion transition" --domain ux` | `prefers-reduced-motion: reduce` 확인 필수(심각도 High) | 일치(2.7 전역 규칙 + `MotionConfig`) |
| `"line length readability" --domain ux` | 본문 행간 1.5~1.75 | **반영**: 장문 `text-prose` 행간을 1.8에서 **1.75**로 변경(기존 사이트 값과 같음). 한글은 행간이 넉넉해야 하지만 권장 범위 상한으로 충분하다 |
| `"code block syntax copy" --domain ux` | 관련 결과 없음(코드 분할 항목이 나와 주제 불일치) | 검증된 근거 없음. 3.10 코드 블록 스펙은 대비 계산과 일반 접근성 규칙(키보드 스크롤, 상태 알림)에 근거한 것으로 둔다 |
| `"route group layout shared client state" --stack nextjs` | 라우트 그룹은 URL에 영향 없이 묶는 용도(Next.js 16.2 기준 검증), 클라이언트 컴포넌트는 말단에 둔다 | 일치: 9절 6번 `(feed)` 라우트 그룹, 태그 필터만 클라이언트 컴포넌트. 이 저장소는 Next.js 16.4.6이라 구현 전 `node_modules/next/dist/docs/` 확인은 여전히 필요 |

변경 요약: 행간 1.8 → 1.75 한 건(2.3, 3.9, 목업에 반영). 나머지 결정은 유지.

---

## 12. 사용자 승인 (2026-12-01) — 프론트팀(task_4112a38a5ad2) 필독

디자인 스펙과 목업 승인. 10절 결정은 아래로 확정.

| # | 결정 |
|---|---|
| U1 | 채택: 모바일 일반 카드 행형 |
| U2 | 채택: ≥1024 3열, 640~1023 2열 |
| U3 | 채택: `shiki` 패키지 추가, 코드 폰트 JetBrains Mono 추가 |
| U4 | 기본값: 홈 인트로 "개발하면서 배운 것들을 기록합니다." |
| U5 | 기본값: `site.github` 없으면 링크 생략 |
| U6 | 기본값: 소개 페이지 빈 항목은 숨김 |
| U7 | 채택: 글자색 따뜻한 잉크 #201C19 / 종이 #F3EFEB |

### 프론트팀 편집 범위 변경 (Task 지시서의 금지 조항보다 우선)

사용자가 다음을 명시적으로 허용했다. Task 지시서의 "금지" 목록에서 아래 항목은 해제된다.

1. `src/lib/posts.ts` 수정 허용: 9절 7~9번(marked 렌더러의 제목 id·코드 강조, 이전/다음·같은 태그 글 조회, 태그별 최근 글). 기존 함수의 반환 형태를 바꾸면 사용처(관리자 포함)를 함께 확인할 것. DB 스키마(`prisma/**`)와 마이그레이션은 여전히 금지.
2. 라우트 그룹 이동 허용: `src/app/page.tsx` → `src/app/(feed)/page.tsx`, `src/app/tags/[tag]/page.tsx` → `src/app/(feed)/tags/[tag]/page.tsx`, 신규 `src/app/(feed)/layout.tsx`. URL은 바뀌지 않아야 한다.
3. 패키지 추가 허용: `shiki`, JetBrains Mono(self-host 또는 `next/font` 등 방식은 프론트팀 판단). 그 외 패키지 추가는 여전히 보고 후 대기.

관리자 화면(`src/app/admin/**`, `post-form.tsx`)과 커밋·푸시 금지는 그대로다.

### 도구

ui-ux-pro-max 검색 스크립트를 쓸 때 PATH에 python이 없으면 전체 경로를 쓴다:
`C:/Users/namo4/AppData/Local/Programs/Python/Python312/python.exe -I C:/Users/namo4/.claude/plugins/cache/ui-ux-pro-max-skill/ui-ux-pro-max/2.15.0/.claude/skills/ui-ux-pro-max/scripts/search.py "<query>" --stack nextjs`