import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";

if (process.argv.includes("--prepare")) {
  await writeFile(
    "content/posts/editor-tag-keyboard-qa.mdx",
    '---\ntitle: "Editor tag keyboard QA fixture"\ndate: "2026-12-31"\nexcerpt: "QA fixture"\ntags: ["QA 후보 A", "QA 후보 B", "QA 후보 C", "AI", "한글 후보"]\n---\n\nFixture\n',
  );
  process.exit(0);
}

const browser = await chromium.launch({ channel: process.env.QA_CHROMIUM_CHANNEL });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));
const input = page.getByRole("combobox", { name: "태그 입력" });
const list = page.getByRole("listbox", { name: "추천 태그" });
const chip = name => page.getByRole("button", { name: `${name} 태그 삭제`, exact: true });
const isFocused = () => input.evaluate(element => element === document.activeElement);

async function activeLabel() {
  const id = await input.getAttribute("aria-activedescendant");
  assert.ok(id);
  return input.evaluate((_, activeId) => document.getElementById(activeId)?.textContent, id);
}

try {
  await page.goto("http://127.0.0.1:3017/editor/write");
  await input.waitFor();
  await input.fill("QA 후보");
  await list.waitFor();
  const options = list.getByRole("option");
  const labels = await options.allTextContents();
  assert.equal(labels.length, 3);
  assert.equal(await input.getAttribute("aria-controls"), await list.getAttribute("id"));
  assert.equal(await input.getAttribute("aria-expanded"), "true");
  assert.equal(await input.getAttribute("aria-autocomplete"), "list");
  assert.match(await input.evaluate(el => document.getElementById(el.getAttribute("aria-describedby"))?.textContent ?? ""), /방향키/);
  assert.equal(await input.getAttribute("aria-activedescendant"), null);
  assert.deepEqual(await options.evaluateAll(elements => elements.map(option => option.tabIndex)), [-1, -1, -1]);

  await input.press("ArrowDown");
  assert.equal(await activeLabel(), labels[0]);
  await input.press("ArrowDown");
  assert.equal(await activeLabel(), labels[1]);
  await input.press("ArrowUp");
  assert.equal(await activeLabel(), labels[0]);
  await input.press("ArrowUp");
  assert.equal(await activeLabel(), labels[2]);
  assert.ok(await isFocused());
  const active = list.getByRole("option", { selected: true });
  assert.equal(await active.textContent(), labels[2]);
  const selectedColor = await active.evaluate(e => getComputedStyle(e).backgroundColor);
  const inactiveColor = await options.first().evaluate(e => getComputedStyle(e).backgroundColor);
  assert.notEqual(selectedColor, inactiveColor);
  await page.screenshot({ path: "editor-tag-combobox-qa.png" });
  await input.press("Enter");
  await chip(labels[2]).waitFor();
  assert.ok(await isFocused());
  assert.equal(await input.getAttribute("aria-expanded"), "false");
  console.log("PASS: arrow navigation, wrapping, visible selection, ARIA references and Enter on an active option");

  await input.fill("QA 후보");
  await input.press("ArrowDown");
  await input.press("Escape");
  assert.equal(await input.inputValue(), "QA 후보");
  assert.equal(await input.getAttribute("aria-expanded"), "false");
  assert.equal(await input.getAttribute("aria-activedescendant"), null);
  assert.ok(await isFocused());
  await input.press("ArrowDown");
  await input.press("Tab");
  assert.ok(!(await isFocused()));
  assert.equal(await input.inputValue(), "");
  assert.equal(await input.getAttribute("aria-expanded"), "false");
  await chip("QA 후보").waitFor();
  assert.equal(await chip(labels[0]).count(), 0);
  await input.fill("직접 입력");
  await input.press("Enter");
  await chip("직접 입력").waitFor();
  console.log("PASS: Escape retains text, Tab saves the typed value without selecting a suggestion, and Enter adds free text");

  await input.fill("AI, 직접입력태그, ai,");
  await chip("직접입력태그").waitFor();
  assert.equal(await chip("AI").count(), 1);
  assert.equal(await input.inputValue(), "");
  await input.press("Backspace");
  await chip("직접입력태그").waitFor({ state: "detached" });
  await chip("AI").click();
  await chip("AI").waitFor({ state: "detached" });
  await input.fill("QA 후보");
  const clickOption = list.getByRole("option", { name: labels[0], exact: true });
  await clickOption.click();
  await chip(labels[0]).waitFor();
  assert.ok(await isFocused());
  console.log("PASS: click, comma, canonical casing and duplicate protection, empty Backspace, and accessible removal");

  await input.fill("");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.imeSetComposition", { text: "한", selectionStart: 1, selectionEnd: 1 });
  assert.equal(await input.inputValue(), "한");
  await input.press("ArrowDown");
  assert.equal(await input.getAttribute("aria-activedescendant"), null);
  await input.press("Enter");
  assert.equal(await chip("한").count(), 0);
  await cdp.send("Input.insertText", { text: "한글 테스트" });
  assert.equal(await input.inputValue(), "한글 테스트");
  await input.press("Enter");
  await chip("한글 테스트").waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS: Chromium IME composition keeps arrows and Enter from prematurely adding a Korean tag");
} finally {
  await browser.close();
}
