import { Editor, defaultValueCtx, editorViewCtx, editorViewOptionsCtx, preserveSourceCtx, rootCtx } from "@milkdown/kit/core";
import { clipboard } from "@milkdown/kit/plugin/clipboard";
import { history } from "@milkdown/kit/plugin/history";
import { commonmark } from "@milkdown/kit/preset/commonmark";
import { gfm, taskCheckboxPlugin } from "@milkdown/kit/preset/gfm";
import type { Node } from "@milkdown/kit/prose/model";
import { Plugin, PluginKey } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet, type EditorView } from "@milkdown/kit/prose/view";
import { $prose, getMarkdown, replaceAll } from "@milkdown/kit/utils";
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

const SAFE_LINK = /^(https?:|mailto:)/i;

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
    .use(changes)
    .create();

  // Links: Ctrl/Cmd+click opens them (a plain click places the cursor);
  // when the note can't be edited, a plain click opens them.
  root.addEventListener("click", (e) => {
    const a = (e.target as HTMLElement).closest("a[href]");
    if (!a) return;
    const href = a.getAttribute("href") ?? "";
    if (!(e.ctrlKey || e.metaKey || !editable)) return;
    e.preventDefault();
    if (SAFE_LINK.test(href)) window.open(href, "_blank", "noopener,noreferrer");
  });

  const view = (): EditorView => editor!.action((ctx) => ctx.get(editorViewCtx));

  return {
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
      const v = view();
      v.setProps({ editable: () => editable });
      root.classList.toggle("is-locked", !editable);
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
