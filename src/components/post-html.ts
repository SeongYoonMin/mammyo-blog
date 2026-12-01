import "server-only";
import { cacheLife } from "next/cache";
import { bundledLanguages, bundledLanguagesAlias, codeToHtml } from "shiki";
import { imageRenderInfo } from "@/lib/image-key";
import type { PostSummary } from "@/lib/posts";
import { imagePublicBase } from "@/lib/storage";

/*
 * 글 상세 보조 함수 (02-design 3.8~3.11).
 * src/lib/posts.ts를 바꾸지 않고, 그 함수들이 돌려준 값(marked HTML, 글 목록)만 가공한다.
 * 상세 페이지는 정적 출력(ensureStatic)이라 이 가공은 빌드·재생성 때 한 번만 실행된다.
 */

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const stripTags = (html: string) => html.replace(/<[^>]*>/g, "");

function decodeEntities(s: string) {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

/** 제목 텍스트 → id. 한글은 그대로 두고 공백은 '-'로 바꾼다 */
function slugifyHeading(text: string) {
  return (
    decodeEntities(text)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .trim()
      .replace(/\s+/g, "-") || "section"
  );
}

const copyIcon =
  '<svg class="icon-copy" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="5" y="5" width="8.5" height="8.5" rx="2"/><path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5"/></svg>' +
  '<svg class="icon-done" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>';

const isKnownLanguage = (lang: string) => lang in bundledLanguages || lang in bundledLanguagesAlias;

/**
 * 코드 블록 pre. 알려진 언어면 shiki로 GitHub Light/Dark 이중 테마 강조
 * (토큰마다 --shiki-light/--shiki-dark 변수, 색 선택은 globals.css), 아니면 단색.
 * marked는 코드를 HTML 이스케이프해서 넘기므로 강조 전에 되돌린다.
 */
async function renderCodePre(escapedCode: string, language: string, name: string) {
  const code = decodeEntities(escapedCode).replace(/\n$/, "");
  const attrs = { tabindex: "0", role: "region", "aria-label": name };
  if (!language || !isKnownLanguage(language)) {
    return `<pre tabindex="0" role="region" aria-label="${escapeHtml(name)}"><code>${escapeHtml(code)}</code></pre>`;
  }
  return codeToHtml(code, {
    lang: language,
    themes: { light: "github-light", dark: "github-dark" },
    defaultColor: false,
    transformers: [
      {
        pre(node) {
          Object.assign(node.properties, attrs);
          delete node.properties.style; // 배경은 토큰(code-block)으로
        },
      },
    ],
  });
}

const codeBlockPattern = /<pre><code(?: class="language-([^"]*)")?>([\s\S]*?)<\/code><\/pre>/g;

/** 본문 폭 680px(≥760px 화면), 그 아래는 화면 폭 */
export const POST_IMAGE_SIZES = "(min-width: 760px) 680px, 100vw";

/**
 * 본문 이미지 (docs/image-upload 2.6). 모두 lazy·async 디코드.
 * 업로드 이미지(공개 주소 아래, 키에 -{w}x{h})면 width/height와 1440·2400 srcset을 붙인다.
 * 크기는 URL에서만 읽으므로 결과가 입력 HTML(과 빌드 때 고정되는 공개 주소)에만 의존한다.
 */
function enhanceImage(tag: string, base: string | null) {
  const src = /\ssrc="([^"]*)"/.exec(tag)?.[1];
  const add: string[] = [];
  const has = (name: string) => new RegExp(`\\s${name}=`).test(tag);
  const info = src && base ? imageRenderInfo(decodeEntities(src), base) : null;
  if (info) {
    if (info.srcset && !has("srcset")) add.push(`srcset="${escapeHtml(info.srcset)}"`, `sizes="${POST_IMAGE_SIZES}"`);
    if (!has("width") && !has("height")) add.push(`width="${info.width}"`, `height="${info.height}"`);
  }
  if (!has("loading")) add.push('loading="lazy"');
  if (!has("decoding")) add.push('decoding="async"');
  return add.length ? tag.replace(/^<img\b/, `<img ${add.join(" ")}`) : tag;
}

/**
 * marked가 만든 HTML을 상세 페이지 구조로 바꾼다.
 * - h2/h3: 문서 안에서 유일한 id + '#' 앵커 링크 (이미 id가 있으면 그대로 둠)
 * - 코드 블록: 언어 라벨 + 복사 버튼(동작은 CodeCopy) + 키보드 스크롤 가능한 pre(shiki 강조)
 * - 표: 가로 스크롤 래퍼
 */
export async function enhancePostHtml(html: string) {
  // shiki는 문법·테마를 비동기로 불러오므로 캐시해야 정적 출력(ensureStatic)을 통과한다.
  // 결과는 입력 HTML에만 의존(글이 바뀌면 키도 바뀜)하므로 수명은 max.
  "use cache";
  cacheLife("max");
  const blocks = await Promise.all(
    [...html.matchAll(codeBlockPattern)].map(([, lang, code]) => {
      const language = (lang ?? "").trim().toLowerCase();
      return renderCodePre(code, language, language ? `${language} 코드` : "코드");
    }),
  );
  let blockIndex = 0;
  const imageBase = imagePublicBase();

  const used = new Map<string, number>();
  return html
    .replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (_, depth: string, inner: string) => {
      const text = stripTags(inner);
      const base = slugifyHeading(text);
      const n = used.get(base) ?? 0;
      used.set(base, n + 1);
      const id = n === 0 ? base : `${base}-${n}`;
      const label = escapeHtml(decodeEntities(text).trim());
      return `<h${depth} id="${escapeHtml(id)}">${inner}<a class="heading-anchor" href="#${encodeURIComponent(id)}" aria-label="'${label}' 섹션 링크">#</a></h${depth}>`;
    })
    .replace(codeBlockPattern, (_, lang: string | undefined) => {
      const label = escapeHtml((lang ?? "").trim().toLowerCase() || "코드");
      return (
        `<div class="code-block"><div class="code-block-head"><span class="code-block-lang">${label}</span>` +
        `<button type="button" class="code-copy" data-code-copy aria-label="코드 복사">${copyIcon}</button></div>` +
        `${blocks[blockIndex++]}</div>`
      );
    })
    .replace(/<table>([\s\S]*?)<\/table>/g, '<div class="table-wrap"><table>$1</table></div>')
    .replace(/<img\b[^>]*>/g, (tag) => enhanceImage(tag, imageBase));
}

/** 읽는 시간: max(1, round(본문 글자 수 / 500))분. 본문 글자 수는 렌더된 HTML의 텍스트(공백 제외) 기준 */
export function readingMinutes(html: string) {
  const chars = decodeEntities(stripTags(html)).replace(/\s/g, "").length;
  return Math.max(1, Math.round(chars / 500));
}

/**
 * 이어 읽기: 발행순 목록에서 바로 앞뒤 글과 같은 태그의 최신 글.
 * previous = 바로 전에 발행된(더 오래된) 글, next = 바로 뒤에 발행된(더 최신) 글
 */
export function continueReading(posts: PostSummary[], slug: string, tag: string | undefined, limit = 3) {
  const i = posts.findIndex((p) => p.slug === slug);
  return {
    previous: i === -1 ? null : (posts[i + 1] ?? null),
    next: i <= 0 ? null : (posts[i - 1] ?? null),
    related: tag ? posts.filter((p) => p.slug !== slug && p.tags.includes(tag)).slice(0, limit) : [],
  };
}
