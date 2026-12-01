"use client";

import { MotionConfig, motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const ease = [0.22, 1, 0.36, 1] as const;

// 첫 로드는 애니메이션 없이 바로 보여 주고(LCP·SEO), 이후 클라이언트 이동에서만 등장 애니메이션을 쓴다.
let hasHydrated = false;
function useAnimateIn() {
  const [animate] = useState(() => hasHydrated);
  useEffect(() => {
    hasHydrated = true;
  }, []);
  return animate;
}

/** 홈과 태그별 목록은 같은 (feed) 레이아웃을 공유한다 */
const isFeedPath = (path: string) => path === "/" || /^\/tags\/[^/]+$/.test(path);

/**
 * 클라이언트 라우트 이동 후 새 페이지의 h1로 포커스를 옮긴다(02-design 5절).
 * - 첫 로드에는 이동하지 않는다.
 * - (feed) 안의 알약 이동(/ ↔ /tags/x)은 포커스를 알약에 둔다(알림은 FeedIntro의 aria-live).
 */
let lastPath: string | null = null;
function useRouteFocus() {
  const pathname = usePathname();
  useEffect(() => {
    const prev = lastPath;
    lastPath = pathname;
    if (prev === null || prev === pathname) return;
    if (isFeedPath(prev) && isFeedPath(pathname)) return;
    const h1 = document.querySelector<HTMLElement>("main h1");
    if (!h1) return;
    h1.tabIndex = -1;
    h1.focus({ preventScroll: true });
  }, [pathname]);
}

/** 페이지 전환: 아래에서 살짝 올라오며 나타남 (reduced-motion이면 opacity만) */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const animateIn = useAnimateIn();
  useRouteFocus();
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={animateIn ? { opacity: 0, y: 8 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
