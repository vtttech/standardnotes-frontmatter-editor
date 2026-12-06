import ComponentRelay from "@standardnotes/component-relay";
import {
  aiRulesOf,
  entriesOf,
  frontmatterProblem,
  joinNote,
  previewOf,
  splitNote,
  type AiRule,
} from "./frontmatter.js";

/**
 * Plain text editor with the note's frontmatter shown as a one-line bar.
 * Click the bar to edit the raw frontmatter; click Done to fold it again.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Note = any;

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const bar = $<HTMLButtonElement>("bar");
const barSummary = $<HTMLSpanElement>("bar-summary");
const barAction = $<HTMLSpanElement>("bar-action");
const fmPanel = $<HTMLDivElement>("fm-panel");
const fmInput = $<HTMLTextAreaElement>("fm");
const fmError = $<HTMLParagraphElement>("fm-error");
const bodyInput = $<HTMLTextAreaElement>("body");

let note: Note | null = null;
let eol = "\n";
/** The text this editor last saved or loaded, so its own echo isn't reloaded mid-typing. */
let lastText: string | null = null;
let open = false;
let locked = false;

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
  const fm = fmInput.value;
  const entries = entriesOf(fm);
  if (entries.length === 0) {
    barSummary.append(el("span", "muted", open ? "Frontmatter" : "No frontmatter"));
    barAction.textContent = open ? "Done" : locked ? "" : "Add";
    return;
  }
  const rules = aiRulesOf(entries);
  for (const r of rules) barSummary.append(badge(r));
  const others = entries.filter((e) => e.key.toLowerCase() !== "ai" && !e.key.toLowerCase().startsWith("ai-"));
  if (others.length > 0) {
    barSummary.append(el("span", "pairs", others.map((e) => (e.value ? `${e.key}: ${e.value}` : e.key)).join(" · ")));
  }
  if (rules.length === 0) barSummary.prepend(el("span", "badge badge-none", "No AI rules"));
  barAction.textContent = open ? "Done" : locked ? "View" : "Edit";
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
    return;
  }
  const text: string = item.content?.text ?? "";
  if (text === lastText) return; // our own save coming back
  lastText = text;
  const split = splitNote(text);
  eol = split.eol;
  fmInput.value = split.frontmatter ?? "";
  bodyInput.value = split.body;
  fmError.hidden = true;
  renderBar();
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
fmInput.addEventListener("input", () => {
  renderBar();
  save();
});
bodyInput.addEventListener("input", save);
tabInserts(fmInput);
tabInserts(bodyInput);

relay.streamContextItem(load);
renderBar();
