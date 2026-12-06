import { Marked, type TokenizerAndRendererExtension } from "marked";

/**
 * Markdown → HTML for the visual view (not sanitised here; main.ts runs the
 * result through DOMPurify before showing it). GitHub-style markdown:
 * tables, task lists, strikethrough. [[Wikilinks]] show as link-styled text;
 * a plugin can't open other notes, so they aren't clickable.
 */

const wikilink: TokenizerAndRendererExtension = {
  name: "wikilink",
  level: "inline",
  start: (src) => src.indexOf("[["),
  tokenizer(src) {
    const m = /^\[\[([^[\]\r\n]+?)\]\]/.exec(src);
    if (!m) return undefined;
    const [target, alias] = (m[1] ?? "").split("|");
    return { type: "wikilink", raw: m[0], text: (alias ?? target ?? "").trim() };
  },
  renderer(token) {
    const esc = String(token.text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
    return `<span class="wikilink">${esc}</span>`;
  },
};

const marked = new Marked({ gfm: true, breaks: false });
marked.use({ extensions: [wikilink] });

export function markdownToHtml(body: string): string {
  return marked.parse(body, { async: false });
}

const TASK = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\].*)$/;
const FENCE = /^\s*(```|~~~)/;

/**
 * Ticks or unticks the `index`-th task (`- [ ]` / `- [x]`) in the text,
 * counting in document order and skipping fenced code blocks, the same
 * order the rendered checkboxes appear in. Returns the text unchanged if
 * there is no such task.
 */
export function toggleTask(body: string, index: number): string {
  const eol = body.includes("\r\n") ? "\r\n" : "\n";
  const lines = body.split(/\r?\n/);
  let inFence = false;
  let seen = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (FENCE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = TASK.exec(line);
    if (!m) continue;
    if (seen === index) {
      lines[i] = `${m[1]}${m[2] === " " ? "x" : " "}${m[3]}`;
      return lines.join(eol);
    }
    seen++;
  }
  return body;
}
