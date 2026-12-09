// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { createTextFinder, findRanges, firstAtOrAfter } from "./find.js";

describe("findRanges", () => {
  it("finds every match, ignoring case by default", () => {
    expect(findRanges("Cat cat CAT", "cat", false)).toEqual([
      { from: 0, to: 3 },
      { from: 4, to: 7 },
      { from: 8, to: 11 },
    ]);
  });

  it("matches case exactly when asked", () => {
    expect(findRanges("Cat cat CAT", "cat", true)).toEqual([{ from: 4, to: 7 }]);
  });

  it("doesn't overlap matches", () => {
    expect(findRanges("aaaa", "aa", true)).toEqual([
      { from: 0, to: 2 },
      { from: 2, to: 4 },
    ]);
  });

  it("treats the query as plain text, not a pattern", () => {
    expect(findRanges("a.b axb", "a.b", true)).toEqual([{ from: 0, to: 3 }]);
  });

  it("finds nothing for an empty query", () => {
    expect(findRanges("text", "", false)).toEqual([]);
  });

  it("keeps offsets right when lowercasing changes the text's length", () => {
    const text = "İstanbul and istanbul";
    const ranges = findRanges(text, "and", false);
    expect(ranges.map((r) => text.slice(r.from, r.to))).toEqual(["and"]);
  });
});

describe("firstAtOrAfter", () => {
  const ranges = [
    { from: 2, to: 3 },
    { from: 8, to: 9 },
  ];
  it("picks the first match at or after the cursor, wrapping around", () => {
    expect(firstAtOrAfter(ranges, 0)).toBe(0);
    expect(firstAtOrAfter(ranges, 5)).toBe(1);
    expect(firstAtOrAfter(ranges, 9)).toBe(0);
    expect(firstAtOrAfter([], 0)).toBe(-1);
  });
});

function makeArea(text: string): HTMLTextAreaElement {
  const area = document.createElement("textarea");
  area.value = text;
  document.body.append(area);
  area.setSelectionRange(0, 0);
  return area;
}

describe("text finder", () => {
  it("counts matches and selects the current one", () => {
    const area = makeArea("one two one two one");
    const f = createTextFinder(area, document.createElement("div"), () => {});
    expect(f.search("one", false)).toEqual({ count: 3, current: 0 });
    expect(f.step(1)).toEqual({ count: 3, current: 1 });
    expect(area.value.slice(area.selectionStart, area.selectionEnd)).toBe("one");
    expect(area.selectionStart).toBe(8);
    expect(f.step(-1).current).toBe(0);
    expect(f.step(-1).current).toBe(2); // wraps
  });

  it("replaces the current match, saves, and moves on", () => {
    const area = makeArea("cat cat");
    const onChange = vi.fn();
    const f = createTextFinder(area, document.createElement("div"), onChange);
    f.search("cat", false);
    expect(f.replace("dog")).toEqual({ count: 1, current: 0 });
    expect(area.value).toBe("dog cat");
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("doesn't loop when the replacement contains the query", () => {
    const area = makeArea("a b");
    const f = createTextFinder(area, document.createElement("div"), () => {});
    f.search("a", true);
    // The search goes on after the inserted text, so it wraps to the start
    // instead of finding the a it just wrote.
    expect(f.replace("aa")).toEqual({ count: 2, current: 0 });
    expect(area.value).toBe("aa b");
  });

  it("replaces every match at once", () => {
    const area = makeArea("Cat cat CAT");
    const onChange = vi.fn();
    const f = createTextFinder(area, document.createElement("div"), onChange);
    f.search("cat", false);
    expect(f.replaceAll("dog")).toBe(3);
    expect(area.value).toBe("dog dog dog");
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("draws the matches in the highlight layer, and clears them", () => {
    const area = makeArea("a <b> and <b>");
    const marks = document.createElement("div");
    const f = createTextFinder(area, marks, () => {});
    f.search("<b>", true);
    expect([...marks.querySelectorAll("mark")].map((m) => m.className)).toEqual([
      "find-match find-current",
      "find-match",
    ]);
    expect(marks.textContent).toBe("a <b> and <b>​"); // the text itself, never parsed as HTML
    f.clear();
    expect(marks.childNodes.length).toBe(0);
  });

  it("changes nothing in a read-only note", () => {
    const area = makeArea("cat");
    area.readOnly = true;
    const onChange = vi.fn();
    const f = createTextFinder(area, document.createElement("div"), onChange);
    f.search("cat", false);
    f.replace("dog");
    expect(f.replaceAll("dog")).toBe(0);
    expect(area.value).toBe("cat");
    expect(onChange).not.toHaveBeenCalled();
  });
});
