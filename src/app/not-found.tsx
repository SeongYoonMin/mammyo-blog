import Link from "next/link";
import { PostList, TagPills } from "@/components/post-list";
import { getPublishedPosts, getTagsWithCount } from "@/lib/posts";

/** 404: 안내 + 홈으로 + 최근 글 3개 + 태그 (02-design 3.17) */
export default async function NotFound() {
  const [posts, tags] = await Promise.all([getPublishedPosts(), getTagsWithCount()]);
  const recent = posts.slice(0, 3);

  return (
    <div className="mx-auto max-w-[560px] py-12 md:py-16">
      <div className="text-center">
        <h1 className="text-title">페이지를 찾을 수 없습니다</h1>
        <p className="mt-3 text-body text-muted">
          주소가 바뀌었거나 삭제된 글입니다. 최근 글이나 태그에서 찾아보세요.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex h-11 items-center rounded-full bg-chip-active px-5 text-meta font-semibold text-chip-active-fg"
        >
          홈으로
        </Link>
      </div>

      {recent.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 text-heading">최근 글</h2>
          <PostList posts={recent} layout="row" headingLevel={3} />
        </section>
      )}
      {tags.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-heading">태그</h2>
          <TagPills tags={tags.map((t) => t.name)} />
        </section>
      )}
    </div>
  );
}
