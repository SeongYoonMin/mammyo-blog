import type { Metadata } from "next";
import { JetBrains_Mono } from "next/font/google";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { Header } from "@/components/header";
import { site } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.name, template: `%s | ${site.name}` },
  description: site.description,
  authors: [{ name: site.author }],
  openGraph: { type: "website", siteName: site.name, locale: site.locale },
  twitter: { card: "summary" },
  alternates: {
    types: { "application/rss+xml": [{ url: "/feed.xml", title: site.name }] },
  },
};

// 코드 전용 고정폭 글꼴 (02-design 2.3). 빌드 때 self-host되며 --font-jetbrains 변수로 노출된다.
const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-jetbrains",
  preload: false,
});

// 첫 페인트 전에 테마 클래스를 적용해 깜빡임 방지
const themeInit = `try{var t=localStorage.getItem('theme');var d=t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d)}catch(e){}`;

const footerLink =
  "flex h-11 items-center px-2 transition-colors duration-(--duration-fast) hover:text-fg hover:underline hover:underline-offset-4";

/** 저작권 연도: 정적 출력에 포함되도록 캐시하고 하루마다 다시 계산한다 */
async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={mono.variable} suppressHydrationWarning>
      <head>
        {/* next/script(beforeInteractive)의 인라인 스크립트는 클라이언트 렌더 시 React가 <script> 경고를 낸다.
            서버 HTML에만 들어가면 되므로 일반 script로 head에 직접 넣는다. */}
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          as="style"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="min-h-dvh bg-canvas font-sans text-fg antialiased">
        <a
          href="#main"
          className="fixed left-3 top-3 z-50 flex h-11 -translate-y-[200%] items-center rounded-full bg-chip-active px-4 text-meta font-medium text-chip-active-fg shadow-pop focus:translate-y-0"
        >
          본문으로 건너뛰기
        </a>
        <div className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-2 p-2 md:p-4">
          <Header />

          <div className="flex min-w-0 flex-1 flex-col rounded-panel bg-surface p-4 shadow-panel md:p-8 xl:p-10">
            <main id="main" tabIndex={-1} className="flex-1">
              {children}
            </main>
            <footer className="mt-16 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-hairline pt-3 text-meta text-muted">
              <span>
                © <CopyrightYear /> {site.author}
              </span>
              <nav aria-label="보조 링크" className="-ml-2 flex gap-1 sm:ml-0 sm:-mr-2">
                <a href="/feed.xml" className={footerLink}>
                  RSS
                </a>
                <Link href="/about" className={footerLink}>
                  소개
                </Link>
                {site.github && (
                  <a href={site.github} className={footerLink}>
                    GitHub
                  </a>
                )}
              </nav>
            </footer>
          </div>
        </div>
      </body>
    </html>
  );
}
