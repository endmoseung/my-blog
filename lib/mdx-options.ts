// 블로그 글 화면과 편집기 미리보기가 함께 쓰는 MDX 변환 설정.
// 한 곳에만 두어야 미리보기가 실제 글과 다르게 보이는 일이 없다.
import rehypePrettyCode from "rehype-pretty-code";
import rehypeSlug from "rehype-slug";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import type { serialize } from "next-mdx-remote/serialize";

type MdxOptions = NonNullable<NonNullable<Parameters<typeof serialize>[1]>["mdxOptions"]>;
type HighlightCode = Exclude<ReturnType<typeof rehypePrettyCode>, void>;
type HtmlNode = Parameters<HighlightCode>[0]["children"][number];

function containsCode(node: HtmlNode): boolean {
  return (node.type === "element" && node.tagName === "code")
    || ("children" in node && node.children.some(containsCode));
}

// 코드가 없는 문서는 Shiki의 초기화를 기다리지 않아도 된다.
function rehypeHighlightCode(): HighlightCode {
  return (...args) => {
    if (args[0].children.some(containsCode)) {
      return rehypePrettyCode({ theme: "github-dark", defaultLang: "plaintext" })?.(...args);
    }
  };
}

export const blogMdxOptions: MdxOptions = {
  remarkPlugins: [
    // 취소선·표·맨 주소 자동 링크. singleTilde를 끄지 않으면 「90~97」 같은 범위 표기가 취소선이 된다.
    [remarkGfm, { singleTilde: false }],
    // 엔터 한 번 = 줄바꿈. 글 64편이 모두 이 규칙(velog)으로 쓰였다.
    remarkBreaks,
  ],
  rehypePlugins: [rehypeSlug, rehypeHighlightCode],
};
