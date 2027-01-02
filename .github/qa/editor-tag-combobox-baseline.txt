"use client";

import { useEffect, useId, useRef, useState, type Dispatch, type KeyboardEvent, type SetStateAction } from "react";
import { addTags } from "@/lib/editor";

type Props = {
  tags: string[];
  knownTags: string[];
  setTags: Dispatch<SetStateAction<string[]>>;
};

export default function TagInput({ tags, knownTags, setTags }: Props) {
  const id = useId();
  const listId = `${id}-options`;
  const hintId = `${id}-hint`;
  const composing = useRef(false);
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const query = value.trim().toLowerCase();
  const selectedTags = new Set(tags.map(tag => tag.toLowerCase()));
  const suggestions = knownTags.filter(tag => {
    const normalized = tag.toLowerCase();
    return normalized.includes(query) && !selectedTags.has(normalized);
  }).slice(0, 8);

  const expanded = focused && open && suggestions.length > 0;
  const activeIndex = expanded ? suggestions.findIndex(tag => tag === activeTag) : -1;
  const activeId = activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
  }, [activeId]);

  function closeSuggestions() {
    setOpen(false);
    setActiveTag(null);
  }

  function commit(raw: string) {
    setTags(previous => addTags(previous, raw, knownTags));
    setValue("");
    closeSuggestions();
  }

  function updateValue(raw: string) {
    setActiveTag(null);
    if (composing.current) {
      setValue(raw);
      return;
    }
    if (raw.includes(",")) {
      commit(raw);
      return;
    }
    setValue(raw);
    setOpen(true);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Safari can use keyCode 229 for a key that confirms an IME composition.
    if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        if (!suggestions.length) return;
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        const last = suggestions.length - 1;
        const next = activeIndex < 0 ? (step > 0 ? 0 : last) : (activeIndex + step + suggestions.length) % suggestions.length;
        setOpen(true);
        setActiveTag(suggestions[next]);
        break;
      }
      case "Enter":
        event.preventDefault();
        commit(activeIndex < 0 ? value : suggestions[activeIndex]);
        break;
      case "Escape":
        if (expanded) {
          event.preventDefault();
          closeSuggestions();
        }
        break;
      case "ArrowLeft":
      case "ArrowRight":
      case "Home":
      case "End":
        setActiveTag(null);
        break;
      case "Backspace":
        if (!value && tags.length) {
          setTags(previous => previous.slice(0, -1));
          setActiveTag(null);
        }
        break;
    }
  }

  return (
    <>
      <div className="ved-tags">
        {tags.map(tag => (
          <button
            key={tag}
            type="button"
            className="ved-tag"
            aria-label={`${tag} 태그 삭제`}
            onClick={() => setTags(previous => previous.filter(value => value !== tag))}
          >
            {tag}
          </button>
        ))}
        <div className="ved-tag-input-wrap">
          <input
            className="ved-tag-input"
            value={value}
            placeholder={tags.length ? "" : "태그를 입력하세요"}
            role="combobox"
            aria-label="태그 입력"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={expanded ? listId : undefined}
            aria-activedescendant={activeId}
            aria-describedby={hintId}
            onFocus={() => {
              setFocused(true);
              setOpen(true);
            }}
            onBlur={() => {
              setFocused(false);
              closeSuggestions();
            }}
            onCompositionStart={() => {
              composing.current = true;
              setActiveTag(null);
            }}
            onCompositionEnd={event => {
              composing.current = false;
              updateValue(event.currentTarget.value);
            }}
            onChange={event => updateValue(event.target.value)}
            onKeyDown={handleKeyDown}
          />
          {expanded && (
            <div id={listId} className="ved-suggest" role="listbox" aria-label="추천 태그">
              {suggestions.map((tag, index) => (
                <button
                  key={tag}
                  id={`${listId}-${index}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === activeIndex}
                  onPointerDown={event => event.preventDefault()}
                  onClick={() => commit(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <p id={hintId} className={focused ? "ved-hint" : "sr-only"}>
        위아래 방향키로 추천 태그를 고르고 Enter로 추가하거나 Esc로 닫을 수 있어요. 직접 입력한 태그는 Enter나 쉼표로 추가하고, 빈칸에서 Backspace를 누르면 마지막 태그를 지울 수 있어요.
      </p>
    </>
  );
}
