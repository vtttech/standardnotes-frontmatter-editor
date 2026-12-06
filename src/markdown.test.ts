import { describe, expect, it } from "vitest";
import { markdownToHtml, toggleTask } from "./markdown.js";

describe("markdownToHtml", () => {
  it("renders headings, tables and task lists", () => {
    const html = markdownToHtml("# Title\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- [ ] todo\n- [x] done");
    expect(html).toContain("<h1");
    expect(html).toContain("<table>");
    expect(html.match(/type="checkbox"/g)).toHaveLength(2);
  });

  it("shows [[wikilinks]] as text, using the alias when there is one", () => {
    expect(markdownToHtml("See [[Project X]]")).toContain('<span class="wikilink">Project X</span>');
    expect(markdownToHtml("See [[Project X|the project]]")).toContain('<span class="wikilink">the project</span>');
    expect(markdownToHtml("[[<b>x</b>]]")).toContain("&lt;b&gt;");
  });
});

describe("toggleTask", () => {
  const body = "- [ ] one\n```\n- [ ] not a task\n```\n  - [x] two\n1. [ ] three";

  it("ticks and unticks tasks in order, skipping code blocks", () => {
    expect(toggleTask(body, 0)).toContain("- [x] one");
    expect(toggleTask(body, 1)).toContain("  - [ ] two");
    expect(toggleTask(body, 2)).toContain("1. [x] three");
    expect(toggleTask(body, 0)).toContain("- [ ] not a task");
  });

  it("leaves the text alone for a task that doesn't exist", () => {
    expect(toggleTask(body, 9)).toBe(body);
  });

  it("keeps Windows line endings", () => {
    expect(toggleTask("- [ ] a\r\n- [ ] b", 1)).toBe("- [ ] a\r\n- [x] b");
  });
});
