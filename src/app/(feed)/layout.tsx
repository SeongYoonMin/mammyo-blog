import { FeedHeader } from "@/components/home-feed";
import { getPublishedPosts, getTagsWithCount } from "@/lib/posts";

/**
 * 홈(/)과 태그별 목록(/tags/[tag])이 공유하는 레이아웃 (02-design 3.3).
 * 레이아웃이 다시 마운트되지 않으므로 태그 알약의 선택 배경(layoutId)이 페이지 사이를 이어서 움직인다.
 * 정적 출력은 각 page의 ensureStatic이 이 레이아웃까지 보장한다.
 */
export default async function FeedLayout({ children }: LayoutProps<"/">) {
  const [posts, tags] = await Promise.all([getPublishedPosts(), getTagsWithCount()]);
  return (
    <>
      <FeedHeader total={posts.length} tags={tags} />
      {children}
    </>
  );
}
