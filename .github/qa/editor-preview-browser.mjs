import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
const browserErrors = [];
page.on("pageerror", error => browserErrors.push(error.message));

try {
  await page.goto("http://127.0.0.1:3017/editor/write");
  const editor = page.locator(".cm-content");
  const preview = page.locator(".ved-preview .prose");
  await editor.waitFor();
  await preview.waitFor({ state: "attached" });
  await editor.click();

  async function replaceBody(lines) {
    await editor.press("Control+a");
    await editor.press("Backspace");
    for (const [index, line] of lines.entries()) {
      if (index > 0) await editor.press("Enter");
      if (line !== "") await page.keyboard.insertText(line);
    }
  }

  await replaceBody(["안녕하세요.", "다음 줄이에요.", "", "새 문단이에요."]);
  await page.waitForFunction(() => document.querySelector(".ved-preview .prose")?.textContent?.includes("새 문단이에요."));
  assert.equal(await preview.locator("p").count(), 2);
  assert.equal(await preview.locator("p").first().locator("br").count(), 1);
  console.log("PASS: pressing Enter produces a line break and a blank line produces a paragraph");

  const samples = [];
  await editor.press("End");
  for (const digit of "123456789") {
    await page.evaluate(digit => {
      window.previewMeasurement = null;
      const editor = document.querySelector(".cm-content");
      const preview = document.querySelector(".ved-preview .prose");
      let startedAt;
      editor.addEventListener("input", () => { startedAt = performance.now(); }, { once: true });
      const observer = new MutationObserver(() => {
        if (startedAt !== undefined && preview.textContent.includes(digit)) {
          window.previewMeasurement = performance.now() - startedAt;
          observer.disconnect();
        }
      });
      observer.observe(preview, { subtree: true, childList: true, characterData: true });
    }, digit);
    await page.keyboard.type(digit);
    await page.waitForFunction(() => window.previewMeasurement !== null);
    samples.push(await page.evaluate(() => window.previewMeasurement));
  }
  assert.ok((await preview.textContent()).includes("123456789"));
  const sorted = samples.toSorted((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  console.log(`PASS: preview DOM update median=${median.toFixed(1)}ms, max=${sorted.at(-1).toFixed(1)}ms (warm Chromium, 9 keystrokes)`);
  assert.ok(median < 100, `expected warm median < 100ms, got ${median.toFixed(1)}ms`);

  await replaceBody([
    "## 제목",
    "",
    "| 열 | 값 |",
    "| --- | --- |",
    "| 항목 | ~~이전~~ |",
    "",
    "```js",
    "const value = 1;",
    "```",
  ]);
  await page.waitForFunction(() => !!document.querySelector(".ved-preview pre[data-language='js']"));
  assert.equal(await preview.locator("h2#제목").count(), 1);
  assert.equal(await preview.locator("table del").textContent(), "이전");
  assert.equal(await preview.locator("pre[data-language='js']").count(), 1);
  console.log("PASS: heading anchor, table, strikethrough and highlighted code");

  await replaceBody(["<Widget"]);
  await page.locator(".ved-preview [role=alert]").waitFor();
  await replaceBody(["복구 확인"]);
  await page.waitForFunction(() => document.querySelector(".ved-preview .prose")?.textContent?.includes("복구 확인"));
  assert.equal(await page.locator(".ved-preview [role=alert]").count(), 0);
  console.log("PASS: invalid MDX shows an error and valid typing recovers");

  await replaceBody([]);
  await page.waitForFunction(() => document.querySelector(".ved-preview .prose")?.textContent === "");
  assert.deepEqual(browserErrors, []);
  console.log("PASS: clearing removes the preview without an uncaught browser error");

  await replaceBody(["안녕하세요.", "줄바꿈 확인", "", "별도 문단"]);
  await page.waitForFunction(() => document.querySelector(".ved-preview .prose")?.textContent?.includes("별도 문단"));
  await page.screenshot({ path: "editor-preview-qa.png" });
} finally {
  await browser.close();
}
