import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CodeCopy } from "@/components/code-copy";
import { continueReading, enhancePostHtml, readingMinutes } from "@/components/post-html";
import { PostList, TagLink } from "@/components/post-list";
import { imageRenderInfo } from "@/lib/image-key";
import { getPostBySlug, getPublishedPosts, type PostSummary } from "@/lib/posts";
import { absoluteUrl, formatDate, isSameDay, site } from "@/lib/site";

/**
 * 글 상세 = SSG + ISR
 * - 최근 글 PRERENDER_COUNT개는 빌드 때 정적 생성(SSG)
 * - 나머지/새 글은 첫 요청 때 완성된 HTML을 생성해 캐시(ISR, blocking 방식 → 크롤러도 완전한 HTML 수신)
 * - 글 수정 시 관리자 Server Action이 updateTag(`post:${slug}`)로 즉시 무효화
 * - 이어 읽기는 목록 캐시('posts' 태그)에서 계산하므로 글 추가·삭제 때 함께 갱신된다
 */
export const ensureStatic = "navigation";
// params를 Suspense 밖에서 읽는 것은 의도된 설계(완성된 HTML·실제 404 응답). 출력은 ensureStatic으로 정적 보장.
export const instant = false;

const PRERENDER_COUNT = 20;

export async function generateStaticParams() {
  const posts = await getPublishedPosts();
  const params = posts.slice(0, PRERENDER_COUNT).map((p) => ({ slug: p.slug }));
  // Cache Components는 최소 1개가 필요하다. 글이 없으면 404가 될 placeholder로 대체.
  return params.length > 0 ? params : [{ slug: "_" }];
}

export async function generateMetadata({ params }: PageProps<"/posts/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) return {};

  const url = `/posts/${post.slug}`;
  const ogImage = coverOgImage(post.coverImage);
  return {
    title: post.title,
    description: post.description,
    keywords: post.tags,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      url,
      title: post.title,
      description: post.description,
      publishedTime: post.publishedAt.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      authors: [site.author],
      tags: post.tags,
      ...(ogImage && { images: [ogImage] }),
    },
    ...(ogImage && { twitter: { card: "summary_large_image", images: [ogImage.url] } }),
  };
}

/** og:image: 업로드 커버면 1440 변형(SNS 미리보기에 충분, 용량 작음)과 크기, 외부 URL이면 주소만 */
function coverOgImage(coverImage: string | null) {
  if (!coverImage) return null;
  const info = imageRenderInfo(coverImage);
  return info ? info.small : { url: coverImage };
}

function ChevronLeft() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10 3 5 8l5 5" />
    </svg>
  );
}
function ChevronRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m6 3 5 5-5 5" />
    </svg>
  );
}

function Divider() {
  return <span aria-hidden className="h-3 w-px bg-hairline" />;
}

/** 이전/다음 글 칸. 한쪽이 없으면 칸을 비워 둔다(방향이 의미를 가지므로 다른 칸을 늘리지 않음) */
function AdjacentLink({ post, direction }: { post: PostSummary | null; direction: "previous" | "next" }) {
  if (!post) return <div className="max-md:hidden" />;
  const next = direction === "next";
  return (
    <Link
      href={`/posts/${post.slug}`}
      className={`block rounded-cover bg-elevated px-4 py-4 transition-colors duration-(--duration-fast) hover:bg-elevated-hover active:bg-elevated-hover md:px-5 ${next ? "text-right" : ""}`}
    >
      <span className={`flex items-center gap-1 text-meta text-muted ${next ? "justify-end" : ""}`}>
        {next ? (
          <>
            다음 글
            <ChevronRight />
          </>
        ) : (
          <>
            <ChevronLeft />
            이전 글
          </>
        )}
      </span>
      <span className="mt-1.5 line-clamp-2 text-card">{post.title}</span>
    </Link>
  );
}

export default async function PostPage({ params }: PageProps<"/posts/[slug]">) {
  const { slug } = await params;
  const [post, posts] = await Promise.all([getPostBySlug(slug), getPublishedPosts()]);
  if (!post) notFound();

  const html = await enhancePostHtml(post.html);
  const minutes = readingMinutes(post.html);
  const { previous, next, related } = continueReading(posts, post.slug, post.tags[0]);
  const edited = !isSameDay(post.publishedAt, post.updatedAt);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    datePublished: post.publishedAt.toISOString(),
    dateModified: post.updatedAt.toISOString(),
    author: { "@type": "Person", name: site.author },
    mainEntityOfPage: absoluteUrl(`/posts/${post.slug}`),
    keywords: post.tags.join(", "),
  };

  return (
    // ≥1280: 3칸 그리드(왼쪽 여백 = h2 앵커 자리 / 본문 68ch(17px 기준 680px) / 오른쪽 = 다음 차수 목차 자리)
    <article className="grid grid-cols-[minmax(0,1fr)] md:mx-auto md:max-w-[680px] xl:mx-0 xl:max-w-none xl:grid-cols-[1fr_minmax(0,680px)_1fr] xl:[&>*]:col-start-2">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <Link
        href="/"
        className="-ml-3 flex h-11 w-fit items-center gap-1 rounded-full pl-2 pr-3 text-meta text-muted transition-colors duration-(--duration-fast) hover:bg-chip hover:text-fg active:bg-chip-hover"
      >
        <ChevronLeft />
        목록
      </Link>

      <header className="mb-8 border-b border-hairline pb-7 pt-5">
        {post.tags.length > 0 && (
          <ul aria-label="태그" className="mb-4 flex flex-wrap gap-2">
            {post.tags.map((tag) => (
              <li key={tag}>
                <TagLink tag={tag} />
              </li>
            ))}
          </ul>
        )}
        <h1 className="text-display">{post.title}</h1>
        {post.description && (
          <p className="mb-4.5 mt-3.5 text-lg leading-[1.6] text-muted">{post.description}</p>
        )}
        <div className={`flex flex-wrap items-center gap-2 text-meta text-muted ${post.description ? "" : "mt-4"}`}>
          <time dateTime={post.publishedAt.toISOString()}>{formatDate(post.publishedAt)}</time>
          <Divider />
          <span>{minutes}분 분량</span>
          {edited && (
            <>
              <Divider />
              <span>
                <time dateTime={post.updatedAt.toISOString()}>{formatDate(post.updatedAt)}</time> 수정
              </span>
            </>
          )}
        </div>
      </header>

      <div id="post-body" className="post-body min-w-0" dangerouslySetInnerHTML={{ __html: html }} />
      <CodeCopy containerId="post-body" />

      {(previous || next || related.length > 0) && (
        <section aria-label="이어 읽기" className="mt-12 border-t border-hairline pt-8">
          {(previous || next) && (
            <nav aria-label="이전 글과 다음 글" className="mb-10 grid gap-3 md:grid-cols-2">
              <AdjacentLink post={previous} direction="previous" />
              <AdjacentLink post={next} direction="next" />
            </nav>
          )}
          {related.length > 0 && (
            <>
              <h2 className="mb-4 text-heading">같은 태그의 글</h2>
              <PostList posts={related} layout="row" headingLevel={3} />
            </>
          )}
        </section>
      )}
    </article>
  );
}
