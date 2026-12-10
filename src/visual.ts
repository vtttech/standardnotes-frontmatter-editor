import { Editor, defaultValueCtx, editorViewCtx, editorViewOptionsCtx, preserveSourceCtx, rootCtx } from "@milkdown/kit/core";
import { clipboard } from "@milkdown/kit/plugin/clipboard";
import { history } from "@milkdown/kit/plugin/history";
import { commonmark } from "@milkdown/kit/preset/commonmark";
import { gfm, taskCheckboxPlugin } from "@milkdown/kit/preset/gfm";
import type { Node } from "@milkdown/kit/prose/model";
import { Plugin, PluginKey, TextSelection, type Transaction } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet, type EditorView } from "@milkdown/kit/prose/view";
import { $prose, getMarkdown, replaceAll } from "@milkdown/kit/utils";
import { findRanges, firstAtOrAfter, type Finder, type FindResult, type Range } from "./find.js";
import { tidyMarkdown } from "./markdown.js";

/**
 * The visual (WYSIWYG) markdown editor, built on Milkdown.
 *
 * Source preservation is on: a note that is only read comes back byte for
 * byte, and an edit rewrites only the blocks that changed, so the rest of
 * the note keeps its exact markdown. `onChange` is called with the new
 * markdown after the user edits, never when a note is loaded.
 */

export interface VisualEditor {
  /** Loads markdown (LF line endings). Doesn't call onChange, and clears undo history. */
  set(markdown: string): void;
  /** Sends a pending change to onChange now (before switching views or closing). */
  flush(): void;
  setEditable(editable: boolean): void;
  focus(): void;
  /** Find and replace in the formatted note. */
  finder: Finder;
  /** The ProseMirror view, for tests. */
  view(): EditorView;
  destroy(): Promise<void>;
}

const WIKILINK = /\[\[[^[\]\r\n]+?\]\]/g;
const wikilinkKey = new PluginKey<DecorationSet>("FM_WIKILINKS");

function wikilinkDecorations(doc: Node): DecorationSet {
  const found: Decoration[] = [];
  doc.descendants((node, pos, parent) => {
    if (!node.isText || !node.text) return;
    if (parent?.type.spec.code || node.marks.some((m) => m.type.spec.code)) return;
    for (const m of node.text.matchAll(WIKILINK)) {
      const from = pos + (m.index ?? 0);
      found.push(Decoration.inline(from, from + m[0].length, { class: "wikilink" }));
    }
  });
  return DecorationSet.create(doc, found);
}

/** Shows [[wikilinks]] styled like links. They stay plain text in the note. */
const wikilinks = $prose(
  () =>
    new Plugin({
      key: wikilinkKey,
      state: {
        init: (_, state) => wikilinkDecorations(state.doc),
        apply: (tr, set) => (tr.docChanged ? wikilinkDecorations(tr.doc) : set),
      },
      props: { decorations: (state) => wikilinkKey.getState(state) },
    }),
);

/**
 * Matches of a search in the document. Each text block is searched as one
 * string, so a match can span bold or italic text. A non-text inline node
 * (an image, a line break) counts as one character that never matches, so
 * string offsets map straight to document positions.
 */
function docRanges(doc: Node, query: string, matchCase: boolean): Range[] {
  const out: Range[] = [];
  if (query === "") return out;
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    let text = "";
    node.forEach((child) => {
      text += child.isText ? (child.text ?? "") : "￼".repeat(child.nodeSize);
    });
    for (const r of findRanges(text, query, matchCase)) out.push({ from: pos + 1 + r.from, to: pos + 1 + r.to });
    return false;
  });
  return out;
}

interface FindState {
  query: string;
  matchCase: boolean;
  ranges: Range[];
  current: number;
  decorations: DecorationSet;
}

/** Sent with a transaction: search again (making the first match at or after `anchor` current), move, or stop. */
type FindMeta = { query: string; matchCase: boolean; anchor: number } | { current: number } | { clear: true };

const findKey = new PluginKey<FindState>("FM_FIND");

function findState(doc: Node, query: string, matchCase: boolean, ranges: Range[], current: number): FindState {
  const decorations = DecorationSet.create(
    doc,
    ranges.map((r, i) => Decoration.inline(r.from, r.to, { class: i === current ? "find-match find-current" : "find-match" })),
  );
  return { query, matchCase, ranges, current, decorations };
}

/** Highlights the matches of the current search, and keeps them up to date as the note changes. */
const findHighlights = $prose(
  () =>
    new Plugin<FindState>({
      key: findKey,
      state: {
        init: () => ({ query: "", matchCase: false, ranges: [], current: -1, decorations: DecorationSet.empty }),
        apply: (tr, prev) => {
          const meta = tr.getMeta(findKey) as FindMeta | undefined;
          if (meta && "clear" in meta) {
            return { query: "", matchCase: false, ranges: [], current: -1, decorations: DecorationSet.empty };
          }
          if (meta && "query" in meta) {
            const ranges = docRanges(tr.doc, meta.query, meta.matchCase);
            return findState(tr.doc, meta.query, meta.matchCase, ranges, firstAtOrAfter(ranges, meta.anchor));
          }
          if (meta && "current" in meta) {
            return findState(tr.doc, prev.query, prev.matchCase, prev.ranges, meta.current);
          }
          if (tr.docChanged && prev.query !== "") {
            const ranges = docRanges(tr.doc, prev.query, prev.matchCase);
            return findState(tr.doc, prev.query, prev.matchCase, ranges, Math.min(prev.current, ranges.length - 1));
          }
          return prev;
        },
      },
      props: { decorations: (state) => findKey.getState(state)?.decorations },
    }),
);

/**
 * Links that open in a browser tab: web pages and email addresses. Any other
 * address (a relative one, which would point at another note) is left alone,
 * because a plugin can only ever see the note that is open.
 */
const EXTERNAL_LINK = /^(https?:|mailto:)/i;

export async function createVisualEditor(
  root: HTMLElement,
  onChange: (markdown: string) => void,
  options: { placeholder: string; delayMs?: number },
): Promise<VisualEditor> {
  let loading = false;
  let editable = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const delay = options.delayMs ?? 250;

  const markEmpty = (view: EditorView): void => {
    const doc = view.state.doc;
    const empty = doc.childCount <= 1 && doc.textContent === "" && doc.firstChild?.type.name === "paragraph";
    root.classList.toggle("is-empty", empty);
  };

  let editor: Editor | null = null;
  const emit = (): void => {
    timer = null;
    if (editor) onChange(tidyMarkdown(editor.action(getMarkdown())));
  };

  const changes = $prose(
    () =>
      new Plugin({
        view: (view) => {
          markEmpty(view);
          return {
            update: (view, prev) => {
              markEmpty(view);
              if (loading || view.state.doc.eq(prev.doc)) return;
              if (timer) clearTimeout(timer);
              timer = setTimeout(emit, delay);
            },
          };
        },
      }),
  );

  root.style.setProperty("--placeholder", JSON.stringify(options.placeholder));
  editor = await Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, root);
      ctx.set(defaultValueCtx, "");
      ctx.set(preserveSourceCtx, true);
      ctx.update(editorViewOptionsCtx, (prev) => ({
        ...prev,
        editable: () => editable,
        attributes: { class: "markdown", spellcheck: "true", "aria-label": "Note" },
      }));
    })
    .use(commonmark)
    .use(gfm)
    .use(taskCheckboxPlugin)
    .use(history)
    .use(clipboard)
    .use(wikilinks)
    .use(findHighlights)
    .use(changes)
    .create();

  // Links to a web or email address open in a new tab when clicked, like a
  // link anywhere else, and also with Ctrl/Cmd+click. A drag that selects
  // text inside a link keeps the selection instead of opening the link, so
  // the text can still be edited.
  root.addEventListener("click", (e) => {
    const a = (e.target as HTMLElement).closest("a[href]");
    if (!a) return;
    // The editor is a page of its own: following a link in it would replace
    // the note with the target page, so the browser's own navigation is
    // always turned off and only the opened tab is let through.
    e.preventDefault();
    const href = a.getAttribute("href") ?? "";
    if (!EXTERNAL_LINK.test(href)) return;
    if (window.getSelection()?.isCollapsed === false) return;
    window.open(href, "_blank", "noopener,noreferrer");
  });

  const view = (): EditorView => editor!.action((ctx) => ctx.get(editorViewCtx));

  const found = (): FindState => findKey.getState(view().state)!;
  const result = (): FindResult => ({ count: found().ranges.length, current: found().current });

  /** Dispatches `tr` with a find update, then selects and scrolls to the current match. */
  const dispatchFind = (tr: Transaction, meta: FindMeta): FindResult => {
    const v = view();
    v.dispatch(tr.setMeta(findKey, meta));
    const s = found();
    const r = s.ranges[s.current];
    if (r) {
      v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, r.from, r.to)));
      // ProseMirror only scrolls to the selection while it has the focus,
      // and the focus stays in the find bar.
      root.querySelector(".find-current")?.scrollIntoView?.({ block: "center" });
    }
    return result();
  };

  const finder: Finder = {
    search(query, matchCase) {
      const v = view();
      return dispatchFind(v.state.tr, { query, matchCase, anchor: v.state.selection.from });
    },
    step(direction) {
      const s = found();
      if (s.ranges.length === 0) return result();
      const current = s.current < 0 ? 0 : (s.current + direction + s.ranges.length) % s.ranges.length;
      return dispatchFind(view().state.tr, { current });
    },
    replace(replacement) {
      const s = found();
      const r = s.ranges[s.current];
      if (!r || !editable) return result();
      const tr = view().state.tr;
      if (replacement === "") tr.delete(r.from, r.to);
      else tr.insertText(replacement, r.from, r.to);
      return dispatchFind(tr, { query: s.query, matchCase: s.matchCase, anchor: r.from + replacement.length });
    },
    replaceAll(replacement) {
      const s = found();
      if (s.ranges.length === 0 || !editable) return 0;
      const tr = view().state.tr;
      // From the end, so earlier positions stay valid; one transaction, so one undo.
      for (const r of [...s.ranges].reverse()) {
        if (replacement === "") tr.delete(r.from, r.to);
        else tr.insertText(replacement, r.from, r.to);
      }
      dispatchFind(tr, { query: s.query, matchCase: s.matchCase, anchor: 0 });
      return s.ranges.length;
    },
    clear() {
      view().dispatch(view().state.tr.setMeta(findKey, { clear: true } satisfies FindMeta));
    },
  };

  return {
    finder,
    set(markdown) {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      loading = true;
      try {
        editor!.action(replaceAll(markdown, true));
      } finally {
        loading = false;
      }
      markEmpty(view());
    },
    flush() {
      if (timer) {
        clearTimeout(timer);
        emit();
      }
    },
    setEditable(next) {
      editable = next;
      view().setProps({ editable: () => editable });
    },
    focus() {
      view().focus();
    },
    view,
    async destroy() {
      if (timer) clearTimeout(timer);
      await editor?.destroy();
      editor = null;
    },
  };
}
