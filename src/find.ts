/**
 * Find and replace in the note's body. The search is plain text (no
 * patterns), and ignores case unless "Match case" is on. The visual editor
 * and the markdown text each have a Finder; both search the same body.
 */

export interface Range {
  from: number;
  to: number;
}

/** What the find bar shows: how many matches, and which one is current (-1 for none). */
export interface FindResult {
  count: number;
  current: number;
}

export interface Finder {
  /** Searches for `query` and makes the first match at or after the cursor current. */
  search(query: string, matchCase: boolean): FindResult;
  /** Moves to the next (1) or previous (-1) match, wrapping around. */
  step(direction: 1 | -1): FindResult;
  /** Replaces the current match and moves to the next one. */
  replace(replacement: string): FindResult;
  /** Replaces every match; returns how many were replaced. */
  replaceAll(replacement: string): number;
  /** Removes the highlights. */
  clear(): void;
}

/** Where `query` occurs in `text`, without overlaps. */
export function findRanges(text: string, query: string, matchCase: boolean): Range[] {
  if (query === "") return [];
  const hay = matchCase ? text : text.toLowerCase();
  const needle = matchCase ? query : query.toLowerCase();
  // Lowercasing can change a string's length for a few characters (such as
  // "İ"); offsets are only safe to use when it didn't.
  if (!matchCase && (hay.length !== text.length || needle.length !== query.length)) {
    return findRangesSlow(text, query);
  }
  const out: Range[] = [];
  for (let i = hay.indexOf(needle); i !== -1; i = hay.indexOf(needle, i + needle.length)) {
    out.push({ from: i, to: i + needle.length });
  }
  return out;
}

/** Case-insensitive search that compares character by character, for text whose length lowercasing changes. */
function findRangesSlow(text: string, query: string): Range[] {
  const out: Range[] = [];
  const n = query.length;
  for (let i = 0; i + n <= text.length; ) {
    if (text.slice(i, i + n).localeCompare(query, undefined, { sensitivity: "accent" }) === 0) {
      out.push({ from: i, to: i + n });
      i += n;
    } else i++;
  }
  return out;
}

/** The index of the first range starting at or after `pos`, wrapping to the first; -1 when there are none. */
export function firstAtOrAfter(ranges: Range[], pos: number): number {
  if (ranges.length === 0) return -1;
  const i = ranges.findIndex((r) => r.from >= pos);
  return i === -1 ? 0 : i;
}

/**
 * Finder for the markdown text. A textarea can't color parts of its text, so
 * the matches are drawn in `marks`, a layer behind the textarea with the same
 * text in the same font. `onChange` runs after a replace, so the note is saved.
 */
export function createTextFinder(area: HTMLTextAreaElement, marks: HTMLElement, onChange: () => void): Finder {
  let query = "";
  let matchCase = false;
  let ranges: Range[] = [];
  let current = -1;

  const result = (): FindResult => ({ count: ranges.length, current });

  /** Redraws the highlight layer to match the textarea's text, size and scroll. */
  const paint = (): void => {
    marks.replaceChildren();
    if (query === "") return;
    const text = area.value;
    let at = 0;
    ranges.forEach((r, i) => {
      marks.append(text.slice(at, r.from));
      const m = document.createElement("mark");
      m.className = i === current ? "find-match find-current" : "find-match";
      m.textContent = text.slice(r.from, r.to);
      marks.append(m);
      at = r.to;
    });
    // A trailing newline needs a character after it to take up a line.
    marks.append(text.slice(at) + "​");
    marks.style.width = `${area.clientWidth}px`;
    marks.style.transform = `translateY(${-area.scrollTop}px)`;
  };

  area.addEventListener("scroll", () => {
    marks.style.transform = `translateY(${-area.scrollTop}px)`;
  });
  // Typing while the find bar is open keeps the highlights in step.
  area.addEventListener("input", () => {
    if (query === "") return;
    ranges = findRanges(area.value, query, matchCase);
    current = Math.min(current, ranges.length - 1);
    paint();
  });

  /**
   * Redraws the highlights, selects the current match (so closing the find
   * bar leaves the cursor there) and scrolls it to the middle of the view.
   */
  const show = (): void => {
    paint();
    const r = ranges[current];
    if (!r) return;
    area.setSelectionRange(r.from, r.to);
    const m = marks.querySelector<HTMLElement>(".find-current");
    if (m) area.scrollTop = Math.max(0, m.offsetTop - area.clientHeight / 2);
    marks.style.transform = `translateY(${-area.scrollTop}px)`;
  };

  const run = (anchor: number): FindResult => {
    ranges = findRanges(area.value, query, matchCase);
    current = firstAtOrAfter(ranges, anchor);
    show();
    return result();
  };

  return {
    search(q, mc) {
      query = q;
      matchCase = mc;
      return run(Math.min(area.selectionStart, area.selectionEnd));
    },
    step(direction) {
      ranges = findRanges(area.value, query, matchCase);
      if (ranges.length === 0) {
        current = -1;
        return result();
      }
      current = current < 0 ? 0 : (current + direction + ranges.length) % ranges.length;
      show();
      return result();
    },
    replace(replacement) {
      ranges = findRanges(area.value, query, matchCase);
      const r = ranges[current];
      if (!r || area.readOnly) return result();
      area.setRangeText(replacement, r.from, r.to, "end");
      onChange();
      return run(r.from + replacement.length);
    },
    replaceAll(replacement) {
      ranges = findRanges(area.value, query, matchCase);
      if (ranges.length === 0 || area.readOnly) return 0;
      let text = area.value;
      for (const r of [...ranges].reverse()) text = text.slice(0, r.from) + replacement + text.slice(r.to);
      const count = ranges.length;
      area.value = text;
      onChange();
      run(0);
      return count;
    },
    clear() {
      query = "";
      ranges = [];
      current = -1;
      paint();
    },
  };
}
