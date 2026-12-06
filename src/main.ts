import ComponentRelay from "@standardnotes/component-relay";
import DOMPurify from "dompurify";
import {
  aiRulesOf,
  entriesOf,
  frontmatterProblem,
  joinNote,
  previewOf,
  splitNote,
  type AiRule,
} from "./frontmatter.js";
import { markdownToHtml, toggleTask } from "./markdown.js";

/**
 * Markdown editor with the note's frontmatter folded into a one-line bar.
 * Notes open in the visual (rendered) view; the Edit button, a double-click
 * or Ctrl/Cmd+E switches to the markdown text. Click the bar to show and
 * edit the frontmatter.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Note = any;
type Mode = "visual" | "edit";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const bar = $<HTMLButtonElement>("bar");
const barSummary = $<HTMLSpanElement>("bar-summary");
const barAction = $<HTMLSpanElement>("bar-action");
const modeButton = $<HTMLButtonElement>("mode");
const fmPanel = $<HTMLDivElement>("fm-panel");
const fmInput = $<HTMLTextAreaElement>("fm");
const fmError = $<HTMLParagraphElement>("fm-error");
const bodyInput = $<HTMLTextAreaElement>("body");
const visual = $<HTMLDivElement>("visual");

let note: Note | null = null;
let noteUuid: string | null = null;
let eol = "\n";
/** The text this editor last saved or loaded, so its own echo isn't reloaded mid-typing. */
let lastText: string | null = null;
let open = false;
let locked = false;
let mode: Mode = "visual";

const relay = new ComponentRelay({
  targetWindow: window,
  options: { coallesedSaving: true, coallesedSavingDelay: 400, acceptsThemes: true },
});

function el(tag: string, cls: string, text: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
}

function badge(rule: AiRule): HTMLElement {
  const label = rule.policy === null ? `${rule.who}: ${rule.raw} (not recognised)` : `${rule.who}: ${rule.policy}`;
  return el("span", `badge badge-${rule.policy ?? "unknown"}`, label);
}

/** Redraws the bar from the frontmatter text currently in the editor. */
function renderBar(): void {
  barSummary.replaceChildren();
  const entries = entriesOf(fmInput.value);
  if (entries.length === 0) {
    barSummary.append(el("span", "muted", open ? "Frontmatter" : "No frontmatter"));
    barAction.textContent = open ? "Hide" : locked ? "" : "Add";
    return;
  }
  const rules = aiRulesOf(entries);
  for (const r of rules) barSummary.append(badge(r));
  const others = entries.filter((e) => e.key.toLowerCase() !== "ai" && !e.key.toLowerCase().startsWith("ai-"));
  if (others.length > 0) {
    barSummary.append(el("span", "pairs", others.map((e) => (e.value ? `${e.key}: ${e.value}` : e.key)).join(" · ")));
  }
  if (rules.length === 0) barSummary.prepend(el("span", "badge badge-none", "No AI rules"));
  barAction.textContent = open ? "Hide" : "Show";
}

/** Renders the body as markdown, sanitised, with working checkboxes. */
function renderVisual(): void {
  const html = DOMPurify.sanitize(markdownToHtml(bodyInput.value));
  visual.innerHTML = html;
  if (bodyInput.value.trim() === "") {
    visual.append(el("p", "muted", locked ? "Empty note." : "Empty note. Double-click or press Edit to write."));
  }
  visual.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((a) => {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  });
  visual.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((box, i) => {
    box.disabled = locked;
    box.addEventListener("change", () => {
      bodyInput.value = toggleTask(bodyInput.value, i);
      save();
      renderVisual();
    });
  });
}

function setMode(next: Mode): void {
  mode = next;
  visual.hidden = mode !== "visual";
  bodyInput.hidden = mode !== "edit";
  modeButton.textContent = mode === "visual" ? "Edit" : "Preview";
  modeButton.setAttribute("aria-pressed", String(mode === "edit"));
  if (mode === "visual") renderVisual();
  else bodyInput.focus();
}

function setOpen(next: boolean): void {
  open = next;
  fmPanel.hidden = !open;
  bar.setAttribute("aria-expanded", String(open));
  renderBar();
  if (open) fmInput.focus();
}

function save(): void {
  if (!note || locked) return;
  const problem = frontmatterProblem(fmInput.value);
  fmError.textContent = problem ?? "";
  fmError.hidden = problem === null;
  if (problem) return;
  const text = joinNote(fmInput.value, bodyInput.value, eol);
  lastText = text;
  const body = bodyInput.value;
  const current = note;
  relay.saveItemWithPresave(current, () => {
    current.content.text = text;
    current.content.preview_plain = previewOf(body);
    current.content.preview_html = null;
  });
}

function load(item: Note): void {
  note = item;
  locked = Boolean(relay.getItemAppDataValue(item, "locked"));
  fmInput.readOnly = locked;
  bodyInput.readOnly = locked;
  if (item.isMetadataUpdate) {
    renderBar();
    if (mode === "visual") renderVisual();
    return;
  }
  const text: string = item.content?.text ?? "";
  const sameNote = item.uuid === noteUuid;
  if (sameNote && text === lastText) return; // our own save coming back
  noteUuid = item.uuid;
  lastText = text;
  const split = splitNote(text);
  eol = split.eol;
  fmInput.value = split.frontmatter ?? "";
  bodyInput.value = split.body;
  fmError.hidden = true;
  renderBar();
  // A newly opened note starts in the visual view, unless it's empty.
  if (!sameNote) setMode(text.trim() === "" && !locked ? "edit" : "visual");
  else if (mode === "visual") renderVisual();
}

/** Tab inserts a tab character instead of leaving the field, like Standard Notes' plain editor. */
function tabInserts(area: HTMLTextAreaElement): void {
  area.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || area.readOnly) return;
    e.preventDefault();
    area.setRangeText("\t", area.selectionStart, area.selectionEnd, "end");
    area.dispatchEvent(new Event("input"));
  });
}

bar.addEventListener("click", () => setOpen(!open));
modeButton.addEventListener("click", () => setMode(mode === "visual" ? "edit" : "visual"));
visual.addEventListener("dblclick", (e) => {
  const target = e.target as HTMLElement;
  if (target.closest("a, input")) return;
  setMode("edit");
});
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "e") {
    e.preventDefault();
    setMode(mode === "visual" ? "edit" : "visual");
  }
});
fmInput.addEventListener("input", () => {
  renderBar();
  save();
});
bodyInput.addEventListener("input", save);
tabInserts(fmInput);
tabInserts(bodyInput);

relay.streamContextItem(load);
renderBar();
setMode("visual");
