import Link from "next/link";
import { imageRenderInfo } from "@/lib/image-key";
import type { PostSummary } from "@/lib/posts";
import { formatDate } from "@/lib/site";

/*
 * 글 목록 표현 컴포넌트 (02-design 3.4~3.6, "작업대 위의 견본").
 * 서버 페이지와 클라이언트 컴포넌트 양쪽에서 쓰므로 서버 전용 코드를 두지 않는다.
 * 관리자 화면이 PostCover(bare)와 pillClass를 쓰므로 두 export는 유지한다.
 */

/** 페이지 제목 + 보조 줄 (h1 text-title) */
export function PageHeader({ title, description }: { title: string; description?: React.ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="text-title">{title}</h1>
      {description && <div className="mt-2 text-meta text-muted">{description}</div>}
    </header>
  );
}

/** 알약(필터·관리자 내비 공용): 높이 36, 히트 44 */
export const pillClass =
  "hit-y-4 flex h-9 shrink-0 items-center rounded-full px-3.5 text-meta transition-colors duration-(--duration-fast)";

// ── 견본 커버 ───────────────────────────────────────────────────────────

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

const PATTERNS = ["lines", "dots", "rings"] as const;

/** 태그(없으면 slug) → 견본 1~5. 같은 태그는 같은 색 */
export function swatchVars(seed: string) {
  const n = (hash(seed) % 5) + 1;
  return { "--c-bg": `var(--cover-${n}-bg)`, "--c-ink": `var(--cover-${n}-ink)` } as React.CSSProperties;
}

function initialOf(post: PostSummary) {
  const source = post.tags[0] ?? post.title;
  return ([...source.trim()][0] ?? "").toLowerCase();
}

/**
 * 16:10 커버. 이미지가 있으면 이미지, 없으면 견본 커버(첫 태그의 색·이니셜 + slug별 결).
 * bare: 관리자 목록용. 이니셜 없이 견본 색과 결만 그린다.
 * className: 라운드 등 바깥 모양 덮어쓰기(기본 radius-cover).
 */
export function PostCover({
  post,
  large,
  bare,
  className = "rounded-cover",
}: {
  post: PostSummary;
  large?: boolean;
  bare?: boolean;
  className?: string;
}) {
  if (post.coverImage) {
    // 업로드 커버(키에 -{w}x{h})면 1440·2400 srcset과 크기를 붙인다 (docs/image-upload 2.6)
    const info = imageRenderInfo(post.coverImage);
    return (
      <div className={`relative aspect-[16/10] overflow-hidden bg-elevated ${className}`}>
        {/* 외부 URL·업로드 변형을 그대로 쓰므로 next/image(remotePatterns) 대신 img 사용 */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={post.coverImage}
          srcSet={info?.srcset ?? undefined}
          sizes={info?.srcset ? (large ? "(min-width: 768px) 680px, 100vw" : "(min-width: 768px) 400px, 100vw") : undefined}
          width={info?.width}
          height={info?.height}
          alt=""
          decoding="async"
          loading={large ? "eager" : "lazy"}
          className="size-full object-cover transition-[filter] duration-(--duration-slow) group-hover:brightness-[0.96] group-active:brightness-[0.97]"
        />
      </div>
    );
  }
  return (
    <div aria-hidden style={swatchVars(post.tags[0] ?? post.slug)} className={`swatch aspect-[16/10] ${className}`}>
      <div className="swatch-pattern" data-pattern={PATTERNS[hash(post.slug) % PATTERNS.length]} />
      {!bare && <span className="swatch-initial">{initialOf(post)}</span>}
    </div>
  );
}

// ── 카드 ───────────────────────────────────────────────────────────────

function Divider() {
  return <span aria-hidden className="h-3 w-px shrink-0 bg-hairline" />;
}

/** "태그 | 날짜" 메타 줄. 태그 링크는 카드 덮개 링크 위(z-10), 히트 44 */
export function PostMeta({ post, extra }: { post: PostSummary; extra?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-meta text-muted">
      {post.tags[0] && (
        <>
          <Link
            href={`/tags/${encodeURIComponent(post.tags[0])}`}
            className="relative z-10 transition-colors duration-(--duration-fast) before:absolute before:-inset-x-1.5 before:-inset-y-3 before:content-[''] hover:text-accent"
          >
            {post.tags[0]}
          </Link>
          <Divider />
        </>
      )}
      <time dateTime={post.publishedAt.toISOString()}>{formatDate(post.publishedAt)}</time>
      {extra}
    </div>
  );
}

/** 카드 전체를 덮는 제목 링크 (포커스 링은 카드 외곽, globals.css .card-focus) */
function TitleLink({ post }: { post: PostSummary }) {
  return (
    <Link href={`/posts/${post.slug}`} className="card-link after:absolute after:inset-0 after:content-['']">
      {post.title}
    </Link>
  );
}

const cardTitle =
  "transition-colors duration-(--duration-fast) group-hover:text-accent group-active:text-accent";

/**
 * 글 카드. layout:
 * - "auto": 모바일 행형(커버 112×70) → ≥640 세로형
 * - "row": 모든 뷰포트에서 행형 (같은 태그의 글, 404, 소개 대표 글)
 */
export function PostCard({
  post,
  layout = "auto",
  headingLevel = 2,
}: {
  post: PostSummary;
  layout?: "auto" | "row";
  headingLevel?: 2 | 3;
}) {
  const Title = headingLevel === 3 ? "h3" : "h2";
  const auto = layout === "auto";
  return (
    <article
      className={`card-focus group relative grid grid-cols-[112px_minmax(0,1fr)] items-start gap-3.5 ${auto ? "sm:block" : ""}`}
    >
      <PostCover post={post} className={`rounded-[10px] ${auto ? "sm:rounded-cover" : ""}`} />
      <div className={auto ? "sm:mt-4" : ""}>
        <PostMeta post={post} />
        <Title
          className={`mt-1 line-clamp-2 text-base leading-[1.4] font-semibold tracking-[-0.01em] ${auto ? "sm:mt-2 sm:text-card" : ""} ${cardTitle}`}
        >
          <TitleLink post={post} />
        </Title>
        {post.description && (
          <p className={`mt-1.5 line-clamp-2 text-[15px] leading-[1.6] text-muted ${auto ? "hidden sm:block" : "hidden"}`}>
            {post.description}
          </p>
        )}
      </div>
    </article>
  );
}

/** 커버스토리(최신 글): 라벨 없이 크기와 배치로 구분. ≥1024 7:5, 텍스트 아래 정렬 */
export function CoverStory({ post }: { post: PostSummary }) {
  return (
    <article className="card-focus group relative grid gap-4 lg:grid-cols-[7fr_5fr] lg:gap-10">
      <PostCover post={post} large />
      <div className="lg:self-end lg:pb-1">
        <PostMeta post={post} />
        <h2 className={`mt-2.5 line-clamp-3 text-title ${cardTitle}`}>
          <TitleLink post={post} />
        </h2>
        {post.description && (
          <p className="mt-2.5 line-clamp-3 text-body text-muted">{post.description}</p>
        )}
      </div>
    </article>
  );
}

/** 카드 목록: 모바일 행형(헤어라인 구분) → 640 2열 → 1024 3열 */
export function PostList({
  posts,
  layout = "auto",
  headingLevel = 2,
}: {
  posts: PostSummary[];
  layout?: "auto" | "row";
  headingLevel?: 2 | 3;
}) {
  if (posts.length === 0) return <p className="text-body text-muted">아직 글이 없습니다.</p>;
  const grid = layout === "auto" ? "sm:grid-cols-2 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-3" : "";
  const item =
    layout === "auto"
      ? "border-t border-hairline py-4 first:border-t-0 first:pt-0 sm:border-t-0 sm:py-0"
      : "border-t border-hairline py-4 first:border-t-0 first:pt-0 last:pb-0";
  return (
    <ul className={`grid ${grid}`}>
      {posts.map((post) => (
        <li key={post.slug} className={item}>
          <PostCard post={post} layout={layout} headingLevel={headingLevel} />
        </li>
      ))}
    </ul>
  );
}

/** 글 상세 머리의 태그 칩: 높이 32, 히트 44, # 없음 */
export function TagLink({ tag }: { tag: string }) {
  return (
    <Link
      href={`/tags/${encodeURIComponent(tag)}`}
      className="hit-y-6 flex h-8 items-center rounded-full bg-chip px-3 text-meta text-muted transition-colors duration-(--duration-fast) hover:bg-chip-hover hover:text-fg active:bg-chip-hover"
    >
      {tag}
    </Link>
  );
}

/** 알약 목록(정적, 404용). 선택 상태 없음 */
export function TagPills({ tags }: { tags: string[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {tags.map((t) => (
        <li key={t}>
          <Link
            href={`/tags/${encodeURIComponent(t)}`}
            className={`${pillClass} bg-chip text-muted hover:bg-chip-hover hover:text-fg active:bg-chip-hover`}
          >
            {t}
          </Link>
        </li>
      ))}
    </ul>
  );
}
