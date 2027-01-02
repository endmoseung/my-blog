// @vitest-environment node
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MDXRemote } from "next-mdx-remote";
import { serialize } from "next-mdx-remote/serialize";
import { describe, expect, it } from "vitest";
import { blogMdxOptions } from "./mdx-options";

async function renderPreview(markdown: string) {
  const compiled = await serialize(markdown, { mdxOptions: blogMdxOptions });
  return renderToStaticMarkup(createElement(MDXRemote, compiled));
}

describe("편집기 미리보기 마크다운", () => {
  it("엔터 한 번은 줄바꿈으로, 빈 줄은 문단 구분으로 표시한다", async () => {
    const html = await renderPreview("안녕하세요.\n다음 줄이에요.\n\n새 문단이에요.");
    expect(html).toMatch(/<p>안녕하세요\.<br\s*\/?>\s*다음 줄이에요\.<\/p>\s*<p>새 문단이에요\.<\/p>/);
  });

  it("제목 앵커, 표와 취소선, 코드 하이라이트를 유지한다", async () => {
    const html = await renderPreview([
      "## 확인",
      "",
      "| 항목 | 값 |",
      "| --- | --- |",
      "| 상태 | ~~이전~~ |",
      "",
      "<section>",
      "",
      "```js",
      "const value = 1;",
      "```",
      "",
      "</section>",
    ].join("\n"));
    expect(html).toContain('<h2 id="확인">확인</h2>');
    expect(html).toContain("<table>");
    expect(html).toContain("<del>이전</del>");
    expect(html).toContain("data-rehype-pretty-code-figure");
    expect(html).toContain('data-language="js"');
  });
});
