/**
 * Splitting a note into its frontmatter block and body, and joining them
 * back. The rules match standardnotes-mcp, so the editor and the MCP read
 * the same block the same way:
 *
 * - A block starts with a `---` line as the very first line and ends at the
 *   next `---` line. No closing fence means no block.
 * - When written, the block always ends with a blank line before the
 *   closing `---`. Standard Notes doesn't know frontmatter, so in its own
 *   editors a line directly above `---` displays as a heading; the blank
 *   line prevents that. One blank line also separates the block from the
 *   body.
 */

export interface SplitNote {
  /** The lines between the fences, without trailing blank lines; null when the note has no block. */
  frontmatter: string | null;
  body: string;
  eol: string;
}

const FENCE = /^---\s*$/;
const KEY_LINE = /^([A-Za-z0-9_-]+):(.*)$/;

export function splitNote(text: string): SplitNote {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  if (!FENCE.test(lines[0] ?? "")) return { frontmatter: null, body: text, eol };
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (FENCE.test(lines[i] ?? "")) {
      end = i;
      break;
    }
  }
  if (end === -1) return { frontmatter: null, body: text, eol };

  const inner = lines.slice(1, end);
  while (inner.length > 0 && (inner[inner.length - 1] ?? "").trim() === "") inner.pop();
  let rest = lines.slice(end + 1);
  if (rest.length > 0 && (rest[0] ?? "").trim() === "") rest = rest.slice(1);
  return { frontmatter: inner.join(eol), body: rest.join(eol), eol };
}

/** A frontmatter text that would end the block early (it contains a `---` line). */
export function frontmatterProblem(frontmatter: string): string | null {
  return frontmatter.split(/\r?\n/).some((l) => FENCE.test(l))
    ? "A line with only --- would end the frontmatter early. Remove it to save."
    : null;
}

/** Joins frontmatter and body. Empty frontmatter removes the block. */
export function joinNote(frontmatter: string | null, body: string, eol = "\n"): string {
  if (frontmatter === null) return body;
  const inner = frontmatter.split(/\r?\n/);
  while (inner.length > 0 && (inner[inner.length - 1] ?? "").trim() === "") inner.pop();
  while (inner.length > 0 && (inner[0] ?? "").trim() === "") inner.shift();
  if (inner.length === 0) return body;
  return ["---", ...inner, "", "---", "", body].join(eol);
}

export interface FrontmatterEntry {
  key: string;
  /** Display value: scalars without quotes, lists joined with commas, nested maps as "…". */
  value: string;
}

function unquote(raw: string): string {
  const v = raw.trim();
  if (v.length >= 2 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) {
    return v.slice(1, -1);
  }
  return v;
}

/** Top-level keys and display values, in order. Comments and nested lines are skipped. */
export function entriesOf(frontmatter: string): FrontmatterEntry[] {
  const lines = frontmatter.split(/\r?\n/);
  const out: FrontmatterEntry[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (/^\s/.test(line) || line.trim() === "" || line.trim().startsWith("#")) continue;
    const m = KEY_LINE.exec(line);
    if (!m) continue;
    const key = m[1] ?? "";
    const raw = (m[2] ?? "").trim();
    if (raw !== "") {
      out.push({ key, value: unquote(raw) });
      continue;
    }
    const block: string[] = [];
    let j = i + 1;
    while (j < lines.length && (/^\s+/.test(lines[j] ?? "") || (lines[j] ?? "") === "")) {
      if ((lines[j] ?? "") !== "") block.push(lines[j] ?? "");
      j++;
    }
    const items = block.map((l) => /^\s+-\s+(.*)$/.exec(l)).filter((x): x is RegExpExecArray => x !== null);
    if (block.length > 0 && items.length === block.length) {
      out.push({ key, value: items.map((x) => unquote(x[1] ?? "")).join(", ") });
    } else {
      out.push({ key, value: block.length > 0 ? "…" : "" });
    }
    i = j - 1;
  }
  return out;
}

export type AiPolicy = "ok" | "read-only" | "no-access";

/** Same values standardnotes-mcp accepts; null for anything else. */
export function toPolicy(raw: string): AiPolicy | null {
  const v = raw.trim().toLowerCase();
  if (["no-access", "none", "private", "deny"].includes(v)) return "no-access";
  if (["read-only", "readonly", "ro", "locked"].includes(v)) return "read-only";
  if (["ok", "allowed", "allow", "yes"].includes(v)) return "ok";
  return null;
}

export interface AiRule {
  /** "All AIs" for the `ai` key, otherwise the name after `ai-`. */
  who: string;
  /** The recognised policy, or null when the value isn't one the MCP understands. */
  policy: AiPolicy | null;
  raw: string;
}

/** The note's AI permission keys (`ai`, `ai-<name>`), `ai` first. */
export function aiRulesOf(entries: FrontmatterEntry[]): AiRule[] {
  const rules: AiRule[] = [];
  for (const e of entries) {
    const k = e.key.toLowerCase();
    if (k === "ai") rules.unshift({ who: "All AIs", policy: toPolicy(e.value), raw: e.value });
    else if (k.startsWith("ai-") && k.length > 4) {
      const name = e.key.slice(3);
      rules.push({ who: name.charAt(0).toUpperCase() + name.slice(1), policy: toPolicy(e.value), raw: e.value });
    }
  }
  return rules;
}

/** Plain-text preview for the note list: the body only, so frontmatter doesn't fill the preview. */
export function previewOf(body: string, max = 90): string {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}
