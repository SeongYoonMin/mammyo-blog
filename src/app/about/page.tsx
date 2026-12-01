import type { Metadata } from "next";
import Link from "next/link";
import { PostList } from "@/components/post-list";
import { getPublishedPosts } from "@/lib/posts";
import { site } from "@/lib/site";

// 소개: SSG. 내용은 src/lib/site.ts의 about 설정값으로 채운다(비어 있는 항목은 블록째 숨김)
export const ensureStatic = "navigation";

export const metadata: Metadata = {
  title: "소개",
  description: `${site.author}의 블로그 소개`,
  alternates: { canonical: "/about" },
};

const contactLink =
  "flex h-11 items-center rounded-full px-3 text-meta text-muted transition-colors duration-(--duration-fast) hover:bg-chip hover:text-fg active:bg-chip-hover";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3 border-t border-hairline py-6 sm:grid-cols-[120px_minmax(0,1fr)] sm:gap-6">
      <h2 className="pt-2.5 text-meta font-semibold text-fg">{label}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default async function AboutPage() {
  const { about } = site;
  const featured =
    about.featuredSlugs.length > 0
      ? (await getPublishedPosts()).filter((p) => about.featuredSlugs.includes(p.slug)).slice(0, 3)
      : [];

  const contacts = [
    site.github && { label: "GitHub", href: site.github },
    ...about.links,
    about.email && { label: "이메일", href: `mailto:${about.email}` },
    { label: "RSS", href: "/feed.xml" },
  ].filter((c): c is { label: string; href: string } => Boolean(c));

  return (
    <div className="max-w-[680px]">
      <header className="mb-8 flex items-center gap-4">
        {about.profileImage && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={about.profileImage} alt="" width={72} height={72} className="size-18 shrink-0 rounded-full bg-elevated object-cover" />
        )}
        <div className="min-w-0">
          <h1 className="text-title">{site.author}</h1>
          <p className="mt-1 text-body text-muted">{about.bio || site.tagline}</p>
        </div>
      </header>

      {about.intro.length > 0 && (
        <div className="mb-8 space-y-3 text-body text-fg">
          {about.intro.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      )}

      {about.experience.length > 0 && (
        <Row label="경력">
          <ol className="space-y-6">
            {about.experience.map((e) => (
              <li key={e.company}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h3 className="text-body font-semibold text-fg">{e.company}</h3>
                  <span className="text-meta text-muted">{e.period}</span>
                </div>
                <p className="mt-0.5 text-meta text-muted">{e.role}</p>
                <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-meta text-fg marker:text-muted">
                  {e.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </Row>
      )}

      {about.skills.length > 0 && (
        <Row label="기술">
          <dl className="space-y-3">
            {about.skills.map((s) => (
              <div key={s.group} className="grid gap-1.5 sm:grid-cols-[88px_minmax(0,1fr)] sm:gap-3">
                <dt className="pt-1.5 text-meta text-muted">{s.group}</dt>
                <dd>
                  <ul className="flex flex-wrap gap-1.5">
                    {s.items.map((i) => (
                      <li key={i} className="flex h-8 items-center rounded-full bg-chip px-3 text-meta text-fg">
                        {i}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        </Row>
      )}

      {about.education.length > 0 && (
        <Row label="교육">
          <ul className="space-y-2">
            {about.education.map((e) => (
              <li key={e.name} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="text-meta text-fg">{e.name}</span>
                <span className="text-meta text-muted">{e.period}</span>
              </li>
            ))}
          </ul>
        </Row>
      )}

      <Row label="연락">
        <ul className="-ml-3 flex flex-wrap gap-1">
          {contacts.map((c) => (
            <li key={c.label}>
              <a href={c.href} className={contactLink}>
                {c.label}
              </a>
            </li>
          ))}
        </ul>
      </Row>

      {featured.length > 0 && (
        <Row label="대표 글">
          <PostList posts={featured} layout="row" headingLevel={3} />
        </Row>
      )}

      <p className="border-t border-hairline pt-6 text-meta text-muted">
        글 목록은 <Link href="/" className="text-accent underline underline-offset-4">홈</Link>에서, 주제별 글은{" "}
        <Link href="/tags" className="text-accent underline underline-offset-4">태그</Link>에서 볼 수 있습니다.
      </p>
    </div>
  );
}
