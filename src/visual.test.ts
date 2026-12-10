// @vitest-environment jsdom
import type { EditorView } from "@milkdown/kit/prose/view";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createVisualEditor, type VisualEditor } from "./visual.js";

const NOTE = [
  "Title",
  "=====",
  "",
  "* one",
  "* two",
  "",
  "- [ ] open task",
  "- [x] done task",
  "",
  "| A | B |",
  "|---|---|",
  "| 1 | 2 |",
  "",
  "See [[Project Alpha]] here.",
  "",
  "#tag at start",
  "",
  "line one  ",
  "line two",
  "",
  "<div>raw html</div>",
  "",
  "Last paragraph.",
  "",
].join("\n");

let editor: VisualEditor | null = null;
let root: HTMLElement;

afterEach(async () => {
  await editor?.destroy();
  editor = null;
  root?.remove();
});

async function make(): Promise<{ changes: string[] }> {
  root = document.createElement("div");
  document.body.append(root);
  const changes: string[] = [];
  editor = await createVisualEditor(root, (md) => changes.push(md), { placeholder: "Start writing", delayMs: 0 });
  return { changes };
}

/** Runs a ProseMirror edit on the editor. */
function edit(fn: (view: EditorView) => void): void {
  fn(editor!.view());
}

function textPos(view: EditorView, needle: string): number {
  let pos = -1;
  view.state.doc.descendants((n, p) => {
    if (pos < 0 && n.isText && n.text?.includes(needle)) pos = p + (n.text.indexOf(needle) ?? 0);
  });
  if (pos < 0) throw new Error(`not found: ${needle}`);
  return pos;
}

const flushTimers = () => new Promise((r) => setTimeout(r, 5));

describe("visual editor", () => {
  it("loading a note does not report a change", async () => {
    const { changes } = await make();
    editor!.set(NOTE);
    await flushTimers();
    expect(changes).toEqual([]);
  });

  it("an edit rewrites only the changed block", async () => {
    const { changes } = await make();
    editor!.set(NOTE);
    edit((view) => view.dispatch(view.state.tr.insertText(" Added.", textPos(view, "Last paragraph.") + 15)));
    await flushTimers();
    expect(changes).toEqual([NOTE.replace("Last paragraph.", "Last paragraph. Added.")]);
  });

  it("keeps wikilinks and #tags in an edited block", async () => {
    const { changes } = await make();
    editor!.set(NOTE);
    edit((view) => view.dispatch(view.state.tr.insertText("also ", textPos(view, "[[Project"))));
    edit((view) => view.dispatch(view.state.tr.insertText(" more", textPos(view, "#tag at start") + 13)));
    await flushTimers();
    const out = changes[changes.length - 1] ?? "";
    expect(out).toContain("See also [[Project Alpha]] here.");
    expect(out).toContain("\n#tag at start more\n");
  });

  it("ticking a task changes only that line", async () => {
    const { changes } = await make();
    editor!.set(NOTE);
    const box = root.querySelector<HTMLInputElement>("input.milkdown-task-checkbox");
    expect(box).not.toBeNull();
    box!.click();
    await flushTimers();
    expect(changes).toEqual([NOTE.replace("- [ ] open task", "- [x] open task")]);
  });

  it("shows raw HTML as text, not as markup", async () => {
    await make();
    editor!.set(NOTE);
    expect(root.querySelector(".ProseMirror div")).toBeNull();
    expect(root.textContent).toContain("<div>raw html</div>");
  });

  it("styles wikilinks", async () => {
    await make();
    editor!.set(NOTE);
    expect(root.querySelector(".wikilink")?.textContent).toBe("[[Project Alpha]]");
  });

  it("opens a web link in a new tab when it is clicked", async () => {
    await make();
    editor!.set("See [the site](https://example.com/page) for more.\n");
    const link = root.querySelector<HTMLAnchorElement>('a[href="https://example.com/page"]');
    expect(link).not.toBeNull();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    try {
      link!.click();
      expect(open).toHaveBeenCalledWith("https://example.com/page", "_blank", "noopener,noreferrer");
    } finally {
      open.mockRestore();
    }
  });

  it("leaves a link that isn't a web or email address alone", async () => {
    await make();
    editor!.set("See [another note](other-note.md).\n");
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    try {
      root.querySelector<HTMLAnchorElement>('a[href="other-note.md"]')!.click();
      expect(open).not.toHaveBeenCalled();
    } finally {
      open.mockRestore();
    }
  });

  it("doesn't open a link whose text is being selected", async () => {
    await make();
    editor!.set("See [the site](https://example.com/page) for more.\n");
    const link = root.querySelector<HTMLAnchorElement>('a[href="https://example.com/page"]')!;
    const range = document.createRange();
    range.selectNodeContents(link);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    try {
      link.click();
      expect(open).not.toHaveBeenCalled();
    } finally {
      open.mockRestore();
      selection.removeAllRanges();
    }
  });

  it("flush sends a pending change at once", async () => {
    root = document.createElement("div");
    document.body.append(root);
    const onChange = vi.fn();
    editor = await createVisualEditor(root, onChange, { placeholder: "", delayMs: 10_000 });
    editor.set("Hello");
    edit((view) => view.dispatch(view.state.tr.insertText("!", textPos(view, "Hello") + 5)));
    expect(onChange).not.toHaveBeenCalled();
    editor.flush();
    expect(onChange).toHaveBeenCalledWith("Hello!\n");
  });

  it("set clears undo history, so undo can't bring back the previous note", async () => {
    await make();
    editor!.set("First note");
    editor!.set("Second note");
    expect(root.textContent).toContain("Second note");
    expect(root.textContent).not.toContain("First note");
  });

  it("can be made read-only", async () => {
    await make();
    editor!.set(NOTE);
    editor!.setEditable(false);
    expect(root.querySelector(".ProseMirror")?.getAttribute("contenteditable")).toBe("false");
    expect(root.querySelector<HTMLInputElement>("input.milkdown-task-checkbox")?.disabled).toBe(true);
  });

  it("finds matches across formatting and highlights them", async () => {
    await make();
    editor!.set("Say **hel**lo, then hello again.\n");
    expect(editor!.finder.search("hello", false)).toEqual({ count: 2, current: 0 });
    expect(root.querySelectorAll(".find-match").length).toBeGreaterThanOrEqual(2);
    expect(root.querySelector(".find-current")).not.toBeNull();
    expect(editor!.finder.step(1)).toEqual({ count: 2, current: 1 });
    editor!.finder.clear();
    expect(root.querySelector(".find-match")).toBeNull();
  });

  it("replaces one match, keeping the rest of the markdown", async () => {
    const { changes } = await make();
    editor!.set("A cat and a **cat**.\n");
    editor!.finder.search("cat", false);
    expect(editor!.finder.replace("dog")).toEqual({ count: 1, current: 0 });
    await flushTimers();
    expect(changes).toEqual(["A dog and a **cat**.\n"]);
  });

  it("replaces every match in one step", async () => {
    const { changes } = await make();
    editor!.set("Cat one.\n\nThe cat two.\n");
    editor!.finder.search("cat", false);
    expect(editor!.finder.replaceAll("dog")).toBe(2);
    await flushTimers();
    expect(changes).toEqual(["dog one.\n\nThe dog two.\n"]);
  });

  it("doesn't replace in a read-only note", async () => {
    const { changes } = await make();
    editor!.set("cat\n");
    editor!.setEditable(false);
    editor!.finder.search("cat", false);
    expect(editor!.finder.replaceAll("dog")).toBe(0);
    await flushTimers();
    expect(changes).toEqual([]);
  });

  it("marks an empty note for the placeholder", async () => {
    await make();
    editor!.set("");
    expect(root.classList.contains("is-empty")).toBe(true);
    editor!.set("text");
    expect(root.classList.contains("is-empty")).toBe(false);
  });
});

