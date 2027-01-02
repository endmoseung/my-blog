import assert from "node:assert/strict";
import { chromium } from "playwright";

const [mode, port] = process.argv.slice(2);
assert.ok(mode === "baseline" || mode === "fixed");
const host = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ channel: process.env.QA_CHROMIUM_CHANNEL });

async function openEditor(context) {
  const page = await context.newPage();
  await page.goto(`${host}/editor/write`);
  await page.getByRole("combobox", { name: "태그 입력" }).waitFor();
  return page;
}

const remove = (page, tag) => page.getByRole("button", { name: `${tag} 태그 삭제`, exact: true });

try {
  for (const [method, withTitle] of [
    ["body click", false], ["Tab", false], ["body click", true], ["Tab", true],
  ]) {
    const context = await browser.newContext();
    try {
      const page = await openEditor(context);
      if (withTitle) await page.getByRole("textbox", { name: "제목", exact: true }).fill("Draft with a title");
      const input = page.getByRole("combobox", { name: "태그 입력" });
      const raw = "QA 후보";
      await input.fill(raw);
      await input.press("ArrowDown");
      const active = page.getByRole("option", { selected: true });
      await active.waitFor();
      const suggestion = await active.textContent();
      assert.notEqual(raw, suggestion);
      if (method === "Tab") await input.press("Tab");
      else await page.locator(".ved-write .cm-content").click();

      assert.equal(await input.evaluate(el => el === document.activeElement), false);
      if (mode === "fixed") await remove(page, raw).waitFor({ timeout: 5000 });
      await page.getByRole("button", { name: "임시저장", exact: true }).click();
      const storedTags = await page.evaluate(() => JSON.parse(localStorage.getItem("editor_draft_v1")).value.tags);
      assert.deepEqual(storedTags, mode === "fixed" ? [raw] : []);
      await page.reload();
      await input.waitFor();
      assert.equal(await input.inputValue(), "");
      assert.equal(await remove(page, suggestion).count(), 0);
      if (mode === "fixed") {
        await remove(page, raw).waitFor({ timeout: 5000 });
        console.log(`PASS: ${method} + save draft + reload (${withTitle ? "with title" : "tags only"}) retains only the typed tag`);
      } else {
        assert.equal(await remove(page, raw).count(), 0);
        console.log(`REPRODUCED: ${method} + save draft + reload (${withTitle ? "with title" : "tags only"}) loses the typed tag`);
      }
    } finally {
      await context.close();
    }
  }

  const page = await openEditor(await browser.newContext());
  await page.getByRole("combobox", { name: "태그 입력" }).fill("첫 태그, 가운데 태그, 마지막 태그,");
  const middle = remove(page, "가운데 태그");
  await middle.focus();
  await page.keyboard.press("Enter");
  await middle.waitFor({ state: "detached" });

  if (mode === "fixed") {
    const last = remove(page, "마지막 태그");
    const first = remove(page, "첫 태그");
    assert.equal(await last.evaluate(element => element === document.activeElement), true);
    await page.keyboard.press("Space");
    await last.waitFor({ state: "detached" });
    assert.equal(await first.evaluate(element => element === document.activeElement), true);
    await page.keyboard.press("Enter");
    await first.waitFor({ state: "detached" });
    const input = page.getByRole("combobox", { name: "태그 입력" });
    assert.equal(await input.evaluate(element => element === document.activeElement), true);
    console.log("PASS: keyboard deletion moves focus to next tag, previous tag, then the input");
  } else {
    const focus = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName);
    assert.equal(focus, "BODY");
    console.log("REPRODUCED: deleting a focused tag drops focus to the body");
  }
} finally {
  await browser.close();
}
