import { CoverStory, PostList } from "@/components/post-list";
import { getPublishedPosts } from "@/lib/posts";

// 홈: 빌드 때 정적 생성(SSG) → cacheLife('hours') + 'posts' 태그로 ISR
// 인트로와 태그 알약은 (feed)/layout.tsx가 그린다.
export const ensureStatic = "navigation";

export default async function HomePage() {
  const posts = await getPublishedPosts();
  if (posts.length === 0) return <p className="text-body text-muted">아직 글이 없습니다.</p>;

  const [cover, ...rest] = posts;
  return (
    <>
      <section aria-label="최신 글" className="mb-10 lg:mb-16">
        <CoverStory post={cover} />
      </section>
      <PostList posts={rest} />
    </>
  );
}
