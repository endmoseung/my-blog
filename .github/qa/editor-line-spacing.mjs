import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const samples = ["첫 번째 줄입니다.", "두 번째 줄입니다.", "세 번째 줄입니다.", "네 번째 줄입니다."];
const markdown = [samples[0], samples[1], "", samples[2], samples[3]].join("\n");
const slug = "editor-line-spacing-browser-qa";

if (process.argv.includes("--prepare")) {
  await writeFile(`content/posts/${slug}.mdx`, `---\ntitle: "Line spacing QA"\ndate: "2026-12-31"\nexcerpt: "Fixture"\ntags: []\n---\n\n${markdown}\n`);
  process.exit(0);
}

const [mode, port] = process.argv.slice(2);
assert.ok(mode === "fixed" || mode === "baseline");
const origin = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ channel: process.env.QA_CHROMIUM_CHANNEL });

async function measure(locator) {
  const metric = await locator.evaluate((element, lines) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const positions = new Map();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const text of lines) {
        const offset = node.textContent.indexOf(text);
        if (offset === -1) continue;
        const range = document.createRange();
        range.setStart(node, offset);
        range.setEnd(node, offset + text.length);
        const fragments = range.getClientRects();
        if (fragments.length !== 1 || fragments[0].width === 0) throw new Error(`Fixture must fit on one line: ${text}`);
        const css = getComputedStyle(node.parentElement);
        positions.set(text, { top: fragments[0].top, fontSize: css.fontSize, lineHeight: css.lineHeight });
      }
    }
    return lines.map(text => positions.get(text));
  }, samples);
  assert.ok(metric.every(Boolean), "all four text rows exist");
  const [first, second, third, fourth] = metric;
  return {
    font: first.fontSize,
    lineHeight: first.lineHeight,
    gaps: [second.top - first.top, third.top - second.top, fourth.top - third.top],
  };
}

function matchMetrics(actual, published) {
  assert.equal(actual.font, published.font);
  assert.equal(actual.lineHeight, published.lineHeight);
  actual.gaps.forEach((gap, i) => assert.ok(Math.abs(gap - published.gaps[i]) < 0.15, `Gap ${i}: ${gap} vs ${published.gaps[i]}`));
}

try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    try {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
      const editorPage = await context.newPage();
      await editorPage.goto(`${origin}/editor/write`);
      const source = editorPage.locator(".ved-write .cm-content");
      await source.waitFor();
      await source.click();
      await editorPage.evaluate(text => navigator.clipboard.writeText(text), markdown);
      await source.press("Control+v");
      await source.getByText(samples[3], { exact: true }).waitFor();
      await editorPage.evaluate(() => document.fonts.ready);
      const editor = await measure(source);

      if (width < 768) await editorPage.getByRole("tab", { name: "미리보기" }).click();
      const previewBody = editorPage.locator(".ved-preview .prose");
      await previewBody.waitFor();
      await editorPage.waitForFunction(text => document.querySelector(".ved-preview .prose")?.textContent?.includes(text), samples[3]);
      const preview = await measure(previewBody);

      const articlePage = await context.newPage();
      await articlePage.goto(`${origin}/blog/${slug}`);
      const article = articlePage.locator("article .prose");
      await article.waitFor();
      await articlePage.evaluate(() => document.fonts.ready);
      const published = await measure(article);
      matchMetrics(preview, published);

      if (mode === "fixed") {
        matchMetrics(editor, published);
        assert.ok(Math.abs(published.gaps[1] - 2 * published.gaps[0]) < 0.2);
        console.log(`PASS ${width}px: input, preview and published article match: ${JSON.stringify({ editor, preview, published })}`);
        if (width === 1440) await editorPage.screenshot({ path: "editor-line-spacing-qa.png" });
      } else {
        assert.ok(Math.abs(editor.gaps[0] - published.gaps[0]) > 0.5);
        assert.ok(Math.abs(editor.gaps[1] - published.gaps[1]) > 5);
        console.log(`REPRODUCED ${width}px: input differs from identical preview/published spacing: ${JSON.stringify({ editor, preview, published })}`);
      }
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
