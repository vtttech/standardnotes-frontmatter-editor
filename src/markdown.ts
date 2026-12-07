/**
 * Clean-up for the markdown the visual editor writes. The editor keeps the
 * text of blocks you didn't change, but writes the blocks you did change in
 * its own style, escaping characters that could start markdown syntax.
 * Two of those escapes change meaning for Standard Notes users:
 *
 * - `[[Note]]` becomes `\[\[Note]]`, which breaks the wikilink (other
 *   tools, such as standardnotes-mcp, no longer see a link).
 * - `#tag` at the start of a line becomes `\#tag`. `#tag` without a space
 *   is not a heading, so the escape isn't needed.
 *
 * Both are undone here, outside code blocks and inline code.
 */

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const INLINE_CODE = /(`+)[^`]*?(?:`(?!\1)[^`]*?)*?\1/g;
const ESCAPED_WIKILINK = /\\\[\\\[([^[\]\r\n]+?)\]\]/g;
const ESCAPED_HASH = /^(\s*)\\#(?=[^\s#\\])/;

function fixText(text: string): string {
  return text.replace(ESCAPED_WIKILINK, "[[$1]]");
}

/** Applies `fix` to the parts of a line outside inline code spans. */
function outsideInlineCode(line: string, fix: (s: string) => string): string {
  let out = "";
  let last = 0;
  for (const m of line.matchAll(INLINE_CODE)) {
    out += fix(line.slice(last, m.index)) + m[0];
    last = (m.index ?? 0) + m[0].length;
  }
  return out + fix(line.slice(last));
}

export function tidyMarkdown(markdown: string): string {
  const lines = markdown.split("\n");
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const m = FENCE.exec(line);
    if (fence !== null) {
      if (m && m[1]?.[0] === fence[0] && (m[1]?.length ?? 0) >= fence.length) fence = null;
      continue;
    }
    if (m) {
      fence = m[1] ?? null;
      continue;
    }
    lines[i] = outsideInlineCode(line.replace(ESCAPED_HASH, "$1#"), fixText);
  }
  return lines.join("\n");
}
