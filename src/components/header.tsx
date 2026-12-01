"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { site } from "@/lib/site";

/** 경로 접두사로 활성 메뉴를 정한다: /tags, /tags/* → 태그 / /about → 소개 / 그 외 없음 */
function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const active = isActive(pathname, href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`hit-y-4 flex h-9 items-center rounded-full px-2 text-[15px] transition-colors duration-(--duration-fast) min-[360px]:px-3 ${
        active ? "bg-chip font-semibold text-fg" : "text-muted hover:bg-chip hover:text-fg"
      }`}
    >
      {children}
    </Link>
  );
}

export function Header() {
  const pathname = usePathname();
  return (
    <header className="flex items-center gap-1 rounded-panel bg-surface px-3 py-1.5 shadow-panel">
      <Link
        href="/"
        title={site.name}
        aria-current={pathname === "/" ? "page" : undefined}
        className="flex h-11 min-w-0 items-center truncate pr-2 text-base font-[650] tracking-tight text-fg transition-colors duration-(--duration-fast) hover:text-accent min-[360px]:text-lg"
      >
        <span className="truncate">{site.name}</span>
      </Link>

      <nav aria-label="주 메뉴" className="ml-auto flex shrink-0 items-center gap-1 md:ml-4">
        <NavLink href="/tags">태그</NavLink>
        <NavLink href="/about">소개</NavLink>
      </nav>

      <div className="ml-1 flex shrink-0 items-center md:ml-auto">
        <ThemeToggle />
      </div>
    </header>
  );
}
