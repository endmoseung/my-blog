import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import TagInput from "./TagInput";

const knownTags = ["AI", "AI 도구", "AI 활용", "React", "한글 예시"];

function setup(initial: string[] = []) {
  function Fixture() {
    const [tags, setTags] = useState(initial);
    return (
      <>
        <TagInput tags={tags} knownTags={knownTags} setTags={setTags} />
        <button type="button">다음 항목</button>
      </>
    );
  }
  render(<Fixture />);
  const input = screen.getByRole("combobox", { name: "태그 입력" }) as HTMLInputElement;
  act(() => input.focus());
  return input;
}

describe("태그 추천 콤보박스", () => {
  it("방향키로 후보를 고를 때 입력창 포커스를 유지하고 Enter로 추가한다", () => {
    const input = setup();
    fireEvent.change(input, { target: { value: "AI" } });
    const listbox = screen.getByRole("listbox", { name: "추천 태그" });
    expect(input.getAttribute("aria-controls")).toBe(listbox.id);
    expect(input.getAttribute("aria-expanded")).toBe("true");
    expect(input.hasAttribute("aria-activedescendant")).toBe(false);
    expect(within(listbox).getAllByRole("option").every(option => option.tabIndex === -1)).toBe(true);

    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(within(listbox).getByRole("option", { selected: true }).textContent).toBe("AI 활용");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(within(listbox).getByRole("option", { selected: true }).textContent).toBe("AI");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    const active = within(listbox).getByRole("option", { name: "AI 도구", selected: true });
    expect(input.getAttribute("aria-activedescendant")).toBe(active.id);
    expect(document.activeElement).toBe(input);

    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("button", { name: "AI 도구 태그 삭제" })).toBeDefined();
    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(input.hasAttribute("aria-activedescendant")).toBe(false);
  });

  it("Escape는 입력값을 유지하며 닫고, 후보를 고르지 않은 Enter는 입력값을 추가한다", () => {
    const input = setup();
    fireEvent.change(input, { target: { value: "A" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input.value).toBe("A");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(input.hasAttribute("aria-activedescendant")).toBe(false);

    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("button", { name: "A 태그 삭제" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "AI 태그 삭제" })).toBeNull();
  });

  it("Tab 이동을 막지 않고 포커스가 벗어나면 후보를 닫는다", () => {
    const input = setup();
    fireEvent.change(input, { target: { value: "AI" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(fireEvent.keyDown(input, { key: "Tab" })).toBe(true);
    const next = screen.getByRole("button", { name: "다음 항목" });
    act(() => next.focus());
    expect(document.activeElement).toBe(next);
    expect(input.value).toBe("AI");
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: "AI 태그 삭제" })).toBeNull();
  });

  it("한글 조합 중에는 Enter, 방향키, Backspace와 쉼표를 태그 조작으로 처리하지 않는다", () => {
    const input = setup(["React"]);
    fireEvent.compositionStart(input);
    fireEvent.keyDown(input, { key: "Backspace" });
    expect(screen.getByRole("button", { name: "React 태그 삭제" })).toBeDefined();
    fireEvent.change(input, { target: { value: "한," } });
    expect(input.value).toBe("한,");
    expect(screen.queryByRole("button", { name: "한 태그 삭제" })).toBeNull();
    fireEvent.change(input, { target: { value: "한글" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input.hasAttribute("aria-activedescendant")).toBe(false);
    expect(fireEvent.keyDown(input, { key: "Enter", isComposing: true })).toBe(true);
    expect(screen.queryByRole("button", { name: "한글 태그 삭제" })).toBeNull();
    fireEvent.compositionEnd(input, { data: "한글" });
    expect(fireEvent.keyDown(input, { key: "Enter", keyCode: 229 })).toBe(true);
    expect(screen.queryByRole("button", { name: "한글 태그 삭제" })).toBeNull();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("button", { name: "한글 태그 삭제" })).toBeDefined();
  });

  it("후보 클릭, 쉼표 추가, 중복 방지, 양식 이름이 있는 삭제와 빈칸 Backspace를 유지한다", () => {
    const input = setup();
    fireEvent.click(screen.getByRole("option", { name: "AI", exact: true }));
    expect(screen.getByRole("button", { name: "AI 태그 삭제" })).toBeDefined();
    fireEvent.change(input, { target: { value: "ai, #react," } });
    expect(screen.getAllByRole("button", { name: "AI 태그 삭제" })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "React 태그 삭제" })).toBeDefined();
    fireEvent.keyDown(input, { key: "Backspace" });
    expect(screen.queryByRole("button", { name: "React 태그 삭제" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "AI 태그 삭제" }));
    expect(screen.queryByRole("button", { name: "AI 태그 삭제" })).toBeNull();
  });
});
