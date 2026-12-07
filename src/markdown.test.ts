import { describe, expect, it } from "vitest";
import { tidyMarkdown } from "./markdown.js";

describe("tidyMarkdown", () => {
  it("unescapes wikilinks, with aliases and headings", () => {
    expect(tidyMarkdown("See \\[\\[Project Alpha]] and \\[\\[Note|alias]] and \\[\\[Note#Part]].")).toBe(
      "See [[Project Alpha]] and [[Note|alias]] and [[Note#Part]].",
    );
  });

  it("unescapes #tag at the start of a line, not a heading-like # with a space", () => {
    expect(tidyMarkdown("\\#tag here\n\\# not a tag\n  \\#indented")).toBe("#tag here\n\\# not a tag\n  #indented");
  });

  it("leaves code blocks and inline code alone", () => {
    const md = "```\n\\[\\[x]]\n\\#y\n```\n\nUse `\\[\\[x]]` or \\[\\[x]].";
    expect(tidyMarkdown(md)).toBe("```\n\\[\\[x]]\n\\#y\n```\n\nUse `\\[\\[x]]` or [[x]].");
  });

  it("handles tilde fences and longer closing fences", () => {
    expect(tidyMarkdown("~~~\n\\[\\[a]]\n~~~~\n\\[\\[b]]")).toBe("~~~\n\\[\\[a]]\n~~~~\n[[b]]");
  });

  it("leaves other text unchanged", () => {
    const md = "* one\n* two\n\n| A | B |\n|---|---|\n\n[x](https://e.com) \\[not a link]";
    expect(tidyMarkdown(md)).toBe(md);
  });
});
