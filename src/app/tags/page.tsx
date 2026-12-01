import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, swatchVars } from "@/components/post-list";
import { getPublishedPosts, getTagsWithCount } from "@/lib/posts";

// 태그 목록: SSG + 'posts' 태그 무효화로 ISR
export const ensureStatic = "navigation";

export const metadata: Metadata = {
  title: "태그",
  alternates: { canonical: "/tags" },
};

/** 태그 카드: 견본 색 막대 + 이름·글 수 + 최근 글 2개 (02-design 3.14) */
export default async function TagsPage() {
  const [tags, posts] = await Promise.all([getTagsWithCount(), getPublishedPosts()]);
  return (
    <>
      <PageHeader title="태그" description={`주제 ${tags.length}개`} />
      <ul className="grid gap-3 md:grid-cols-2">
        {tags.map((t) => {
          const href = `/tags/${encodeURIComponent(t.name)}`;
          const recent = posts.filter((p) => p.tags.includes(t.name)).slice(0, 2);
          return (
            <li key={t.name} style={swatchVars(t.name)} className="rounded-cover bg-elevated p-5">
              <div aria-hidden className="mb-4 h-1.5 rounded-full bg-(--c-bg) shadow-[inset_0_0_0_1px_var(--c-ink)]" />
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-heading">
                  <Link href={href} className="transition-colors duration-(--duration-fast) hover:text-accent">
                    {t.name}
                  </Link>
                </h2>
                <span className="text-meta text-muted">
                  <span className="sr-only">글 </span>
                  {t.count}
                  <span className="sr-only">개</span>
                </span>
              </div>
              {recent.length > 0 && (
                <ul className="mt-2">
                  {recent.map((p) => (
                    <li key={p.slug} className="border-t border-hairline first:border-t-0">
                      <Link
                        href={`/posts/${p.slug}`}
                        className="flex min-h-11 items-center py-2 text-[15px] leading-[1.4] transition-colors duration-(--duration-fast) hover:text-accent"
                      >
                        {p.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
