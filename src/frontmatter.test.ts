import { describe, expect, it } from "vitest";
import { aiRulesOf, entriesOf, frontmatterProblem, joinNote, previewOf, splitNote } from "./frontmatter.js";

describe("splitNote", () => {
  it("separates the block from the body", () => {
    const s = splitNote("---\nai-lumo: ok\nstatus: draft\n\n---\n\nHello\nworld");
    expect(s.frontmatter).toBe("ai-lumo: ok\nstatus: draft");
    expect(s.body).toBe("Hello\nworld");
  });

  it("treats a note without a block as all body", () => {
    expect(splitNote("Hello")).toEqual({ frontmatter: null, body: "Hello", eol: "\n" });
  });

  it("needs the fence on the first line and a closing fence", () => {
    expect(splitNote("x\n---\na: 1\n---").frontmatter).toBeNull();
    expect(splitNote("---\na: 1\nno closing fence").frontmatter).toBeNull();
  });

  it("keeps Windows line endings", () => {
    const s = splitNote("---\r\na: 1\r\n---\r\nbody\r\nmore");
    expect(s).toEqual({ frontmatter: "a: 1", body: "body\r\nmore", eol: "\r\n" });
  });

  it("keeps the body's own extra blank lines after the first", () => {
    expect(splitNote("---\na: 1\n---\n\n\nbody").body).toBe("\nbody");
  });
});

describe("joinNote", () => {
  it("writes the blank line before the closing fence (the heading fix) and before the body", () => {
    expect(joinNote("a: 1", "body")).toBe("---\na: 1\n\n---\n\nbody");
  });

  it("removes the block when the frontmatter is empty", () => {
    expect(joinNote("  \n", "body")).toBe("body");
    expect(joinNote(null, "body")).toBe("body");
  });

  it("round-trips a note already in that format unchanged", () => {
    const text = "---\nai: read-only\ntags:\n  - a\n  - b\n\n---\n\n# Title\n\ntext";
    const s = splitNote(text);
    expect(joinNote(s.frontmatter, s.body, s.eol)).toBe(text);
  });

  it("adds the missing blank line to a block written without it", () => {
    const s = splitNote("---\nstatus: testing\n---\nbody");
    expect(joinNote(s.frontmatter, s.body, s.eol)).toBe("---\nstatus: testing\n\n---\n\nbody");
  });

  it("uses the note's line endings", () => {
    expect(joinNote("a: 1", "b", "\r\n")).toBe("---\r\na: 1\r\n\r\n---\r\n\r\nb");
  });
});

describe("frontmatterProblem", () => {
  it("flags a --- line that would end the block early", () => {
    expect(frontmatterProblem("a: 1\n---\nb: 2")).toMatch(/end the frontmatter early/);
    expect(frontmatterProblem("a: ---")).toBeNull();
  });
});

describe("entriesOf", () => {
  it("reads scalars, quoted values, lists and nested maps", () => {
    const fm = 'title: "Hi"\n# comment\ntags:\n  - a\n  - b\nmeta:\n  x: 1\nempty:';
    expect(entriesOf(fm)).toEqual([
      { key: "title", value: "Hi" },
      { key: "tags", value: "a, b" },
      { key: "meta", value: "…" },
      { key: "empty", value: "" },
    ]);
  });
});

describe("aiRulesOf", () => {
  it("lists ai first, then per-app keys, with the same values the MCP accepts", () => {
    const rules = aiRulesOf(entriesOf("ai-lumo: readonly\nstatus: x\nai: ok\nai-claude: maybe"));
    expect(rules).toEqual([
      { who: "All AIs", policy: "ok", raw: "ok" },
      { who: "Lumo", policy: "read-only", raw: "readonly" },
      { who: "Claude", policy: null, raw: "maybe" },
    ]);
  });

  it("ignores keys the MCP ignores (one-letter app names)", () => {
    expect(aiRulesOf(entriesOf("ai-x: ok"))).toEqual([]);
  });
});

describe("previewOf", () => {
  it("flattens and shortens the body", () => {
    expect(previewOf("a\n\nb   c")).toBe("a b c");
    expect(previewOf("x".repeat(100), 10)).toBe("xxxxxxxxx…");
  });
});
