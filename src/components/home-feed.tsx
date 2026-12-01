"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { pillClass } from "@/components/post-list";
import { site } from "@/lib/site";

const spring = { type: "spring", stiffness: 420, damping: 36 } as const;

/** 현재 경로에서 선택된 태그. 홈이면 null */
function activeTag(pathname: string) {
  const m = /^\/tags\/([^/]+)$/.exec(pathname);
  return m ? decodeURIComponent(m[1]) : null;
}

/**
 * (feed) 레이아웃의 머리: 인트로 h1 + 보조 줄 + 태그 알약 (02-design 3.3, 3.7, 3.15).
 * 선택값은 URL(usePathname)로 정하고, 레이아웃이 유지되므로 선택 배경(layoutId)이 이어서 움직인다.
 * 알약으로 이동할 때는 포커스를 알약에 두고 결과를 aria-live로 알린다(5절).
 */
export function FeedHeader({ total, tags }: { total: number; tags: { name: string; count: number }[] }) {
  const pathname = usePathname();
  const active = activeTag(pathname);
  const count = active === null ? total : (tags.find((t) => t.name === active)?.count ?? 0);

  const [announcement, setAnnouncement] = useState("");
  const firstPath = useRef(pathname);
  const selectedRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    // 선택된 알약이 가로 스크롤 영역 밖에 있으면 보이게 한다(모바일)
    selectedRef.current?.scrollIntoView({ inline: "nearest", block: "nearest" });
    if (firstPath.current === pathname) return;
    firstPath.current = "";
    setAnnouncement(`${active ?? "전체"} 글 ${count}개`);
  }, [pathname, active, count]);

  const items = [{ label: "전체", href: "/", on: active === null }].concat(
    tags.map((t) => ({ label: t.name, href: `/tags/${encodeURIComponent(t.name)}`, on: t.name === active })),
  );

  return (
    <>
      <header className="mb-6">
        <h1 className="text-title">{active ?? site.tagline}</h1>
        <div className="mt-2 flex items-center gap-2 text-meta text-muted">
          {active === null && (
            <>
              <span>{site.author}</span>
              <span aria-hidden className="h-3 w-px bg-hairline" />
            </>
          )}
          <span>글 {count}개</span>
        </div>
      </header>

      {tags.length > 0 && (
        <nav
          aria-label="태그"
          // 모바일: 패널 끝까지 펼친 한 줄 가로 스크롤. 왼쪽 padding·scroll-padding 16px, 끝 스페이서 8px(+gap 8 = 16)
          // ≥768: 줄바꿈, 마스크·스페이서 제거
          className="scroll-fade -mx-4 mb-8 flex snap-x snap-proximity scroll-px-4 gap-2 overflow-x-auto py-1 pl-4 after:w-2 after:flex-none after:content-[''] md:mx-0 md:mb-10 md:flex-wrap md:overflow-visible md:scroll-px-0 md:pl-0 md:[mask-image:none] md:[-webkit-mask-image:none] md:after:hidden"
        >
          {items.map((i) => (
            <Link
              key={i.href}
              href={i.href}
              ref={i.on ? selectedRef : undefined}
              aria-current={i.on ? "page" : undefined}
              className={`${pillClass} snap-start ${
                i.on
                  ? "font-semibold text-chip-active-fg"
                  : "bg-chip text-muted hover:bg-chip-hover hover:text-fg active:bg-chip-hover"
              }`}
            >
              {i.on && (
                <motion.span
                  layoutId="tag-pill"
                  transition={spring}
                  aria-hidden
                  className="absolute inset-0 rounded-full bg-chip-active"
                />
              )}
              <span className="relative">{i.label}</span>
            </Link>
          ))}
        </nav>
      )}

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </>
  );
}
