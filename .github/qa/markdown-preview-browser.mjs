import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const host = "http://127.0.0.1:3017";
const slug = "markdown-preview-browser-audit";
const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==", "base64");
const markdown = [
  "# Heading one", "", "## Heading two", "", "### Heading three", "",
  "#### Heading four", "", "##### Heading five", "", "###### Heading six", "",
  "Setext heading", "==============", "", "First line", "Second line", "", "New paragraph", "",
  "**Strong**, *emphasis*, ***both***, ~~removed~~, and `inline()`.", "",
  "[Direct](https://example.com/direct) [Reference][ref] https://example.com/auto", "",
  "[ref]: https://example.com/reference", "",
  "![Direct image](/images/markdown-preview-browser-audit/pixel.png \"Fixture\")", "",
  "![Reference image][image]", "",
  "[image]: /images/markdown-preview-browser-audit/pixel.png", "",
  "> Quoted line", "> Second quoted line", "",
  "1. Ordered parent", "   - Bullet inside order", "2. Ordered sibling", "",
  "- Unordered parent", "  1. Order inside bullet", "- Unordered sibling", "",
  "- [ ] Incomplete task", "- [x] Complete task", "",
  "---", "",
  "| Left | Center | Right | Column four | Column five | Column six | Column seven |",
  "| :--- | :---: | ---: | --- | --- | --- | --- |",
  "| First | Second | Third | Fourth | Fifth | Sixth | Seventh |", "",
  "```js", "const value = 1;", "  console.log(value);", "```", "",
  "~~~", "plain fence", "~~~", "",
  "Escaped \\*asterisk\\* and footnote[^note].", "",
  "[^note]: Footnote text.", "",
  "<details>", "<summary>Open native details</summary>", "", "Expanded Markdown", "", "</details>", "",
  "<ColorPlayground />",
].join("\n");

if (process.argv.includes("--prepare")) {
  const imageDir = `public/images/${slug}`;
  await mkdir(imageDir, { recursive: true });
  await writeFile(`${imageDir}/pixel.png`, pixel);
  await writeFile(`content/posts/${slug}.mdx`, `---\ntitle: "Browser audit fixture"\ndate: "2026-12-31"\nexcerpt: "Browser audit fixture"\ntags: ["QA"]\n---\n\n${markdown}\n`);
  process.exit(0);
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: host });
const page = await context.newPage();
const errors = [];
const results = [];
page.on("pageerror", error => errors.push(error.message));
const editor = page.locator(".ved-write .cm-content");
const preview = page.locator(".ved-preview .prose");
const toolbar = page.getByRole("toolbar", { name: "서식" });

async function check(name, callback) {
  try {
    await callback();
    results.push({ name, pass: true });
    console.log(`PASS: ${name}`);
  } catch (error) {
    results.push({ name, pass: false });
    console.log(`FAIL: ${name} — ${error.message}`);
  }
}

async function resetAndPaste(body) {
  await editor.click();
  await editor.press("Control+a");
  if (body) {
    await page.evaluate(text => navigator.clipboard.writeText(text), body);
    await editor.press("Control+v");
  } else {
    await editor.press("Backspace");
  }
}

const css = (locator, property) => locator.evaluate((element, key) => getComputedStyle(element)[key], property);
const inspectHeadings = async scope => {
  const body = parseFloat(await css(scope.getByText("New paragraph", { exact: true }), "fontSize"));
  const headings = await Promise.all(Array.from({ length: 6 }, async (_, index) => {
    const heading = scope.locator(`h${index + 1}`).first();
    return { size: parseFloat(await css(heading, "fontSize")), weight: Number(await css(heading, "fontWeight")) };
  }));
  console.log(`Heading styles: body=${body}px; ${headings.map(({ size, weight }, index) => `H${index + 1}=${size}px/${weight}`).join(", ")}`);
  assert.ok(headings.slice(0, 4).every(h => h.size > body), "H1–H4 must be larger than the body");
  assert.ok(headings.every(h => h.weight >= 650), "all six headings must be visually distinct");
  assert.ok(headings.slice(1).every((h, index) => h.size < headings[index].size), "heading sizes must descend from H1 to H6");
  assert.equal(await scope.locator("h1").filter({ hasText: "Setext heading" }).count(), 1);
  return headings;
};

try {
  await page.goto(`${host}/editor/write`);
  await editor.waitFor();
  await page.getByRole("textbox", { name: "제목", exact: true }).fill("Markdown browser audit");
  await resetAndPaste(markdown);
  await preview.getByText("Footnote text.", { exact: true }).waitFor();

  await check("desktop H1–H6 and Setext headings have visibly distinct styles", () => inspectHeadings(preview));
  await check("one Enter renders BR, and a blank line starts a separate paragraph", async () => {
    assert.equal(await preview.locator("p").filter({ hasText: "First line" }).locator("br").count(), 1);
    assert.equal(await preview.getByText("New paragraph", { exact: true }).evaluate(e => e.tagName), "P");
  });
  await check("bold, italic, combined emphasis, strikethrough and escaped punctuation", async () => {
    assert.ok(Number(await css(preview.locator("strong").filter({ hasText: /^Strong$/ }), "fontWeight")) >= 650);
    assert.equal(await css(preview.locator("em").filter({ hasText: /^emphasis$/ }), "fontStyle"), "italic");
    assert.equal(await preview.locator("em strong, strong em").filter({ hasText: "both" }).count(), 1);
    assert.match(await css(preview.locator("del").filter({ hasText: "removed" }), "textDecorationLine"), /line-through/);
    assert.ok((await preview.textContent()).includes("Escaped *asterisk*"));
  });
  await check("literal links, reference links and bare URLs resolve to their href", async () => {
    for (const [name, path] of [["Direct", "direct"], ["Reference", "reference"], ["https://example.com/auto", "auto"]]) {
      assert.equal(await preview.getByRole("link", { name, exact: true }).getAttribute("href"), `https://example.com/${path}`);
    }
  });
  await check("direct and reference images load with their alt text", async () => {
    for (const label of ["Direct image", "Reference image"]) {
      assert.ok(await preview.getByRole("img", { name: label }).evaluate(e => e.decode().then(() => e.naturalWidth > 0)));
    }
  });
  await check("blockquotes, horizontal rules and nested ordered/unordered markers", async () => {
    assert.ok(parseFloat(await css(preview.locator("blockquote"), "borderLeftWidth")) > 0);
    assert.equal(await preview.locator("blockquote br").count(), 1);
    assert.equal(await preview.locator("hr").count(), 1);
    assert.equal(await css(preview.locator("ol ul > li").filter({ hasText: "Bullet inside order" }), "listStyleType"), "disc");
    assert.equal(await css(preview.locator("ul ol > li").filter({ hasText: "Order inside bullet" }), "listStyleType"), "decimal");
  });
  await check("GFM task boxes show checked state without an extra bullet", async () => {
    const tasks = preview.locator("li.task-list-item");
    assert.equal(await tasks.count(), 2);
    assert.equal(await tasks.nth(0).getByRole("checkbox").isChecked(), false);
    assert.equal(await tasks.nth(1).getByRole("checkbox").isChecked(), true);
    assert.equal(await css(tasks.first(), "listStyleType"), "none");
  });
  await check("GFM table column alignment, footnote reference and backlink", async () => {
    const headers = preview.locator("table th");
    assert.equal(await headers.count(), 7);
    assert.deepEqual(await Promise.all([0, 1, 2].map(index => css(headers.nth(index), "textAlign"))), ["left", "center", "right"]);
    const note = preview.locator("a[data-footnote-ref]");
    const backlink = preview.locator("a[data-footnote-backref]");
    for (const link of [note, backlink]) {
      const href = await link.getAttribute("href");
      assert.ok(await page.evaluate(id => Boolean(document.getElementById(id)), decodeURIComponent(href.slice(1))));
    }
  });
  await check("inline code, fenced highlighting and code indentation", async () => {
    assert.equal(await preview.locator("p code").filter({ hasText: "inline()" }).count(), 1);
    assert.match(await preview.locator("pre[data-language=js]").textContent(), /  console\.log/);
    assert.match(await preview.locator("pre[data-language=plaintext]").textContent(), /plain fence/);
  });
  await check("native MDX details and registered MDX widget render and interact", async () => {
    await preview.getByText("Open native details", { exact: true }).click();
    assert.ok(await preview.getByText("Expanded Markdown", { exact: true }).isVisible());
    assert.ok(await preview.getByLabel("색상 조절").isVisible());
  });
  await check("published article and preview share heading sizes and nested list markers", async () => {
    const article = await context.newPage();
    try {
      await article.goto(`${host}/blog/${slug}`);
      const prose = article.locator("article .prose");
      await prose.getByText("New paragraph", { exact: true }).waitFor();
      const styles = async (scope) => Promise.all([1, 2, 3, 4, 5, 6].map(n => css(scope.locator(`h${n}`).first(), "fontSize")));
      assert.deepEqual(await styles(prose), await styles(preview));
      assert.equal(await css(prose.locator("ol ul > li").filter({ hasText: "Bullet inside order" }), "listStyleType"), "disc");
    } finally { await article.close(); }
  });
  await page.screenshot({ path: "markdown-preview-qa.png" });
  await check("mobile preview tab preserves H1 and keeps wide table scrolling inside the preview", async () => {
    await page.setViewportSize({ width: 390, height: 850 });
    await page.getByRole("tab", { name: "미리보기" }).click();
    assert.ok(await preview.isVisible());
    assert.ok(parseFloat(await css(preview.getByRole("heading", { name: "Heading one" }), "fontSize")) > 16.5);
    const table = preview.locator("table");
    assert.equal(await css(table, "overflowX"), "auto");
    assert.ok(await table.evaluate(e => e.clientWidth <= e.closest(".prose").clientWidth));
    await page.getByRole("tab", { name: "작성" }).click();
    await page.setViewportSize({ width: 1440, height: 1000 });
  });
  await page.setViewportSize({ width: 1440, height: 1000 });

  await check("H1–H4, bold, italic, strike, quote, inline code and code-block toolbar actions", async () => {
    const actions = [
      ["제목 1", "h1"], ["제목 2", "h2"], ["제목 3", "h3"], ["제목 4", "h4"],
      [/^굵게/, "strong"], [/^기울임/, "em"], [/^취소선/, "del"], ["인용", "blockquote"],
      [/^인라인 코드/, "p code"], ["코드 블록", "pre code"],
    ];
    for (const [name, selector] of actions) {
      await resetAndPaste("Toolbar sample");
      await editor.press("Control+a");
      await toolbar.getByRole("button", { name, exact: typeof name === "string" }).click();
      await preview.locator(selector).filter({ hasText: "Toolbar sample" }).waitFor({ timeout: 5000 });
      console.log(`PASS toolbar: ${name}`);
    }
  });
  await check("link toolbar inserts a working link in the preview", async () => {
    await resetAndPaste("Toolbar link");
    await editor.press("Control+a");
    await toolbar.getByRole("button", { name: /^링크/ }).click();
    await page.keyboard.insertText("https://example.com/toolbar");
    const link = preview.getByRole("link", { name: "Toolbar link" });
    await link.waitFor({ timeout: 5000 });
    assert.equal(await link.getAttribute("href"), "https://example.com/toolbar");
  });
  await check("image toolbar upload renders a real image in the preview", async () => {
    await resetAndPaste("");
    await toolbar.locator('input[type="file"]').setInputFiles({ name: "fixture.png", mimeType: "image/png", buffer: pixel });
    const image = preview.locator("img");
    await image.waitFor({ timeout: 5000 });
    const src = await image.getAttribute("src");
    assert.ok(src.startsWith("/images/"));
    assert.ok(await image.evaluate(e => e.decode().then(() => e.naturalWidth > 0)));
  });
  await check("invalid MDX recovers and clearing the body empties the preview", async () => {
    await resetAndPaste("<Widget");
    await page.locator(".ved-preview [role=alert]").waitFor();
    await resetAndPaste("Recovered text");
    await preview.getByText("Recovered text", { exact: true }).waitFor();
    assert.equal(await page.locator(".ved-preview [role=alert]").count(), 0);
    await resetAndPaste("");
    await page.waitForFunction(() => document.querySelector(".ved-preview .prose")?.textContent === "");
  });
  await check("no uncaught errors in the editor page", async () => assert.deepEqual(errors, []));
  const failed = results.filter(({ pass }) => !pass);
  console.log(`Browser audit: ${results.length - failed.length}/${results.length} groups passed`);
  assert.deepEqual(failed.map(({ name }) => name), []);
} finally {
  await browser.close();
}
