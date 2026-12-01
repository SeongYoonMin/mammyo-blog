export const site = {
  name: "맘묘의 작업대",
  description: "맘묘(mammyo)가 개발하면서 배운 것들을 기록하는 블로그",
  /** 홈 인트로 h1 (02-design 3.7, U4) */
  tagline: "개발하면서 배운 것들을 기록합니다.",
  author: "민성윤",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  locale: "ko_KR",
  /** 푸터·소개의 GitHub 주소. 비어 있으면 링크를 생략한다 (U5) */
  github: "https://github.com/SeongYoonMin",
  /**
   * 소개 페이지 (02-design 3.16, U6). 비어 있는 항목은 블록째 숨긴다.
   * profileImage는 public/ 아래 경로(예: "/profile.jpg").
   */
  about: {
    bio: "웹 대시보드와 운영 도구를 만드는 프론트엔드 개발자입니다.",
    intro: [
      "퍼블리싱으로 시작해 Nuxt, Next.js, NestJS까지 직접 다루며 범위를 넓혀 왔습니다. 요구사항을 받아 구현만 하기보다, 기획 단계에서 사용자 흐름을 함께 그리고 디자인 시스템을 직접 세우는 쪽을 좋아합니다.",
      "가장 최근에는 (주)블루솔루션에서 지역 기반 매장 검색·리뷰·예약 플랫폼 풀래(PULE)의 사용자 웹, 어드민, 디자인 시스템 프론트엔드를 혼자 맡았습니다.",
    ],
    profileImage: "",
    experience: [
      {
        company: "(주)블루솔루션",
        role: "프론트엔드 개발",
        period: "2025.08 – 2026.08",
        highlights: [
          "풀래(PULE) 사용자 웹의 SSR·SEO 구조 설계: 사이트맵 캐시 서빙, canonical 정규화, 서버·클라이언트 중복 API 호출 통합으로 Lighthouse 50점대 → 80점대",
          "네이버 지도 마커 라이프사이클을 훅 하나로 정리하고, 하단 패널 드래그·스냅을 CSS custom property 기반 트랜지션으로 전환",
          "사내 디자인 시스템 패키지 pule-web-core 구축, breaking change 없이 약 60회 릴리즈",
        ],
      },
      {
        company: "(주)옵토닉스",
        role: "라이프케어본부 프론트엔드 개발",
        period: "2024.02 – 2025.07",
        highlights: [
          "탱고플러스 기업 사이트를 PHP 외주 사이트에서 Nuxt3 + NestJS로 재구축, Lighthouse 성능 72% → 96%",
          "탱고바디 게스트 페이지·관리자: Canvas 측정 데이터 시각화, 전시회 3일간 무중단 운영",
          "Notion, GitHub Organization, 브랜치 전략, PR 템플릿까지 협업 환경을 처음부터 구축",
        ],
      },
      {
        company: "(주)아토모스",
        role: "프론트엔드 개발 및 웹 퍼블리싱",
        period: "2022.04 – 2023.05",
        highlights: [
          "CAFE24 Webhook + NestJS 기반 재고 관리 시스템 풀스택 구현",
          "Nuxt3 SSR 브랜드 소개 페이지와 통합 관리자 페이지, 식품·패션·뷰티 클라이언트 프로젝트 8건 이상",
        ],
      },
    ],
    skills: [
      { group: "주력", items: ["React", "Next.js", "TypeScript", "Tailwind CSS", "shadcn/ui"] },
      { group: "상태·폼", items: ["Zustand", "Redux Toolkit", "TanStack Query", "React Hook Form", "Zod"] },
      { group: "경험", items: ["Vue.js", "Nuxt.js", "NestJS", "Prisma", "Storybook"] },
      { group: "인프라·도구", items: ["GitHub Actions", "AWS Lightsail", "Nginx", "Docker", "Figma"] },
    ],
    education: [
      { name: "항해플러스 프론트엔드 5기 수료", period: "2025.03 – 2025.06" },
      { name: "멋쟁이 사자처럼 FE School 1기 수료", period: "2021.10 – 2022.04" },
      { name: "동신대학교 컴퓨터학과 졸업", period: "2014.03 – 2020.02" },
    ],
    email: "namo4862@naver.com",
    links: [{ label: "Velog", href: "https://velog.io/@villain_uni" }],
    featuredSlugs: [] as string[],
  },
};

export function absoluteUrl(path: string) {
  return `${site.url}${path}`;
}

export function formatDate(date: Date) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "long",
    timeZone: "Asia/Seoul",
  }).format(date);
}

/** 서울 기준 날짜(일 단위)가 같은지 */
export function isSameDay(a: Date, b: Date) {
  return formatDate(a) === formatDate(b);
}
