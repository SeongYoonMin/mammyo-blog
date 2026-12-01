"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 글 본문(정적 HTML) 안의 코드 복사 버튼에 동작을 붙인다 (02-design 3.10).
 * 누르면 아이콘이 체크로 바뀌고 aria-live로 "복사했습니다"를 알린 뒤 2초 뒤 복귀한다.
 */
export function CodeCopy({ containerId }: { containerId: string }) {
  const [message, setMessage] = useState("");
  const timers = useRef(new Map<HTMLElement, number>());

  useEffect(() => {
    const root = document.getElementById(containerId);
    if (!root) return;
    const pending = timers.current;

    async function onClick(e: MouseEvent) {
      const button = (e.target as HTMLElement).closest<HTMLElement>("[data-code-copy]");
      if (!button || !root!.contains(button)) return;
      const code = button.closest(".code-block")?.querySelector("pre")?.textContent ?? "";
      try {
        await navigator.clipboard.writeText(code);
      } catch {
        setMessage("복사하지 못했습니다. 코드를 직접 선택해 복사하세요.");
        return;
      }
      button.setAttribute("data-copied", "");
      setMessage("복사했습니다");
      window.clearTimeout(pending.get(button));
      pending.set(
        button,
        window.setTimeout(() => {
          button.removeAttribute("data-copied");
          setMessage("");
          pending.delete(button);
        }, 2000),
      );
    }

    root.addEventListener("click", onClick);
    return () => {
      root.removeEventListener("click", onClick);
      pending.forEach((t) => window.clearTimeout(t));
      pending.clear();
    };
  }, [containerId]);

  return (
    <span aria-live="polite" className="sr-only">
      {message}
    </span>
  );
}
