import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const slug = "list-line-spacing-browser-test";
const cases = [
  {
    name: "ordinary body text and paragraphs",
    lines: ["본문 첫 줄", "본문 둘째 줄", "", "본문 새 문단"],
    labels: ["본문 첫 줄", "본문 둘째 줄", "본문 새 문단"],
    expected: [1, 2],
  },
  {
    name: "ordered list like the reported document",
    lines: ["# 번호 목록 제목", "", "1. 번호 첫 줄", "2. 번호 둘째 줄", "3. 번호 셋째 줄", "4. 번호 넷째 줄"],
    labels: ["번호 첫 줄", "번호 둘째 줄", "번호 셋째 줄", "번호 넷째 줄"],
    expected: [1, 1, 1],
  },
  {
    name: "unordered list",
    lines: ["- 점 목록 첫 항목", "- 점 목록 둘째 항목", "- 점 목록 마지막 항목"],
    labels: ["점 목록 첫 항목", "점 목록 둘째 항목", "점 목록 마지막 항목"],
    expected: [1, 1],
  },
  {
    name: "nested ordered and unordered lists",
    lines: ["1. 상위 번호 항목", "   - 하위 점 항목", "   - 하위 점 다음", "     1. 하위 번호 항목", "2. 상위 번호 다음"],
    labels: ["상위 번호 항목", "하위 점 항목", "하위 점 다음", "하위 번호 항목", "상위 번호 다음"],
    expected: [1, 1, 1, 1],
  },
  {
    name: "ordered list with blank lines",
    lines: ["1. 번호 문단 시작", "", "2. 번호 문단 가운데", "", "3. 번호 문단 끝"],
    labels: ["번호 문단 시작", "번호 문단 가운데", "번호 문단 끝"],
    expected: [2, 2],
  },
  {
    name: "unordered list with blank lines and multiple paragraphs in an item",
    lines: ["- 점 문단 시작", "", "  같은 항목의 문단", "", "- 점 문단 끝"],
    labels: ["점 문단 시작", "같은 항목의 문단", "점 문단 끝"],
    expected: [2, 2],
  },
  {
    name: "task list and soft break within one item",
    lines: ["- [ ] 확인 전 항목", "- [x] 확인된 항목", "  같은 항목의 줄", "- [ ] 확인 목록 끝"],
    labels: ["확인 전 항목", "확인된 항목", "같은 항목의 줄", "확인 목록 끝"],
    expected: [1, 1, 1],
  },
];

if (process.argv.includes("--prepare")) {
  const markdown = cases.map(item => item.lines.join("\n")).join("\n\n---\n\n");
  await writeFile(`content/posts/${slug}.mdx`, `---\ntitle: "List spacing QA"\ndate: "2026-12-31"\nexcerpt: "Fixture"\ntags: []\n---\n\n${markdown}\n`);
  process.exit(0);
}

const [mode, port] = process.argv.slice(2);
assert.ok(mode === "fixed" || mode === "baseline");
const origin = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ channel: process.env.QA_CHROMIUM_CHANNEL });

async function measure(scope, labels) {
  const metrics = await scope.evaluate((element, lines) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const measured = new Map();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const line of lines) {
        const offset = node.textContent.indexOf(line);
        if (offset < 0) continue;
        const range = document.createRange();
        range.setStart(node, offset);
        range.setEnd(node, offset + line.length);
        const rects = range.getClientRects();
        if (rects.length !== 1 || rects[0].width === 0) throw new Error(`Invalid text fixture: ${line}`);
        measured.set(line, {
          top: rects[0].top,
          lineHeight: parseFloat(getComputedStyle(node.parentElement).lineHeight),
        });
      }
    }
    return lines.map(line => measured.get(line));
  }, labels);
  assert.ok(metrics.every(Boolean), "all text rows must exist");
  return {
    lineHeight: metrics[0].lineHeight,
    gaps: metrics.slice(1).map((row, index) => row.top - metrics[index].top),
  };
}

const close = (a, b) => Math.abs(a - b) < 0.2;
const round = values => values.map(value => Number(value.toFixed(2)));

try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 940 } });
    try {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
      const edit = await context.newPage();
      const article = await context.newPage();
      await edit.goto(`${origin}/editor/write`);
      await article.goto(`${origin}/blog/${slug}`);
      const source = edit.locator(".ved-write .cm-content");
      const preview = edit.locator(".ved-preview .prose");
      const published = article.locator("article .prose");
      await published.waitFor();
      await article.evaluate(() => document.fonts.ready);
      await edit.bringToFront();

      for (const fixture of cases) {
        if (width < 768) await edit.getByRole("tab", { name: "작성" }).click();
        await source.waitFor();
        await source.click();
        await source.press("Control+a");
        await edit.evaluate(value => navigator.clipboard.writeText(value), fixture.lines.join("\n"));
        await source.press("Control+v");
        await source.getByText(fixture.labels.at(-1), { exact: false }).waitFor();
        await edit.evaluate(() => document.fonts.ready);

        const editor = await measure(source, fixture.labels);
        if (width < 768) await edit.getByRole("tab", { name: "미리보기" }).click();
        await preview.getByText(fixture.labels.at(-1), { exact: false }).waitFor();
        const rendered = await measure(preview, fixture.labels);
        const live = await measure(published, fixture.labels);
        assert.ok(rendered.gaps.every((gap, i) => close(gap, live.gaps[i])), `Preview and published gaps differ for ${fixture.name}`);

        if (mode === "fixed") {
          assert.ok(editor.gaps.every((gap, i) => close(gap, live.gaps[i])), `Editor gaps ${round(editor.gaps)} vs published ${round(live.gaps)} for ${fixture.name}`);
          assert.ok(live.gaps.every((gap, i) => close(gap, live.lineHeight * fixture.expected[i])), `Unexpected line-height ratios for ${fixture.name}`);
          console.log(`PASS ${width}px ${fixture.name}: all three [${round(live.gaps).join(", ")}] px`);
          if (width === 1440 && fixture.name.startsWith("ordered list like")) await edit.screenshot({ path: "list-line-spacing-qa.png" });
        } else if (fixture.name.startsWith("ordered list like")) {
          assert.ok(editor.gaps.every((gap, i) => live.gaps[i] - gap > 4));
          console.log(`REPRODUCED ${width}px numbered list: editor [${round(editor.gaps)}] px, preview and published [${round(live.gaps)}] px`);
        }
      }
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
