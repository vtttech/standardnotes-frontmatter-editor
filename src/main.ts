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
import { createTextFinder, type Finder, type FindResult } from "./find.js";
import { createVisualEditor, type VisualEditor } from "./visual.js";

/**
 * Markdown editor with the note's frontmatter folded into a one-line bar.
 * Notes open in the visual editor, where you edit the formatted note; the
 * Markdown button or Ctrl/Cmd+E switches to the raw markdown text. Click
 * the bar to show and edit the frontmatter.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Note = any;
type Mode = "visual" | "markdown";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const bar = $<HTMLButtonElement>("bar");
const barSummary = $<HTMLSpanElement>("bar-summary");
const barAction = $<HTMLSpanElement>("bar-action");
const modeButton = $<HTMLButtonElement>("mode");
const fmPanel = $<HTMLDivElement>("fm-panel");
const fmInput = $<HTMLTextAreaElement>("fm");
const fmError = $<HTMLParagraphElement>("fm-error");
const bodyInput = $<HTMLTextAreaElement>("body");
const bodyWrap = $<HTMLDivElement>("body-wrap");
const visualRoot = $<HTMLDivElement>("visual");
const notice = $<HTMLParagraphElement>("notice");
const findButton = $<HTMLButtonElement>("find-open");
const findBar = $<HTMLDivElement>("find");
const findInput = $<HTMLInputElement>("find-input");
const findCount = $<HTMLSpanElement>("find-count");
const findCase = $<HTMLInputElement>("find-case");
const replaceRow = $<HTMLDivElement>("replace-row");
const replaceInput = $<HTMLInputElement>("replace-input");

let note: Note | null = null;
let noteUuid: string | null = null;
let eol = "\n";
/** Texts this editor saved recently, so its own saves coming back aren't reloaded mid-typing. */
const recentSaves: string[] = [];
let open = false;
let locked = false;
let mode: Mode = "visual";
/** The body text the visual editor currently holds, so switching views only reloads it when it changed. */
let visualBody: string | null = null;

const relay = new ComponentRelay({
  targetWindow: window,
  options: { coallesedSaving: true, coallesedSavingDelay: 400, acceptsThemes: true },
});

const toLf = (s: string): string => s.replace(/\r\n/g, "\n");
const toEol = (s: string): string => (eol === "\n" ? s : s.replace(/\r?\n/g, eol));

/** The visual editor's change handler: the markdown it wrote after an edit. */
function onVisualChange(markdown: string): void {
  const body = toEol(markdown);
  visualBody = body;
  if (body === bodyInput.value) return;
  bodyInput.value = body;
  save();
}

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

/** Whether Standard Notes has sent a note yet, and how long to wait before saying it hasn't. */
let received = false;
const NOTE_WAIT_MS = 6000;

/** Set when the visual editor failed on this device; the page then stays in markdown mode. */
let visualBroken = false;

/** Shows why the visual view stopped and switches to the markdown text, so the note is never hidden. */
function visualFailed(err: unknown): void {
  console.error("Visual editor failed:", err);
  visualBroken = true;
  const reason = err instanceof Error ? err.message : String(err);
  notice.textContent = `The visual view doesn't work on this device (${reason}). Showing the markdown text instead.`;
  notice.hidden = false;
  modeButton.hidden = true;
  setMode("markdown");
}

/** Puts the current body into the visual editor, unless it already holds it. */
function loadVisual(): void {
  if (visualBody === bodyInput.value) return;
  visualBody = bodyInput.value;
  try {
    visual.set(toLf(bodyInput.value));
  } catch (err) {
    visualFailed(err);
  }
}

function setMode(next: Mode): void {
  if (next === "visual" && visualBroken) next = "markdown";
  if (mode === "visual" && !visualBroken) visual.flush();
  finder().clear();
  mode = next;
  visualRoot.hidden = mode !== "visual";
  bodyWrap.hidden = mode !== "markdown";
  modeButton.textContent = mode === "visual" ? "Markdown" : "Visual";
  modeButton.setAttribute("aria-pressed", String(mode === "markdown"));
  if (mode === "visual") {
    loadVisual();
    if (mode === "visual" && !locked && findBar.hidden) visual.focus(); // loadVisual may have fallen back to markdown
  } else if (findBar.hidden) bodyInput.focus();
  if (!findBar.hidden) runSearch();
}

/* Find and replace, in whichever view is showing. */

const textFinder = createTextFinder(bodyInput, $("body-marks"), save);
const finder = (): Finder => (mode === "visual" ? visual.finder : textFinder);

function showFindResult(r: FindResult): void {
  if (findInput.value === "") findCount.textContent = "";
  else if (r.count === 0) findCount.textContent = "No matches";
  else findCount.textContent = `${r.current + 1} of ${r.count}`;
}

function runSearch(): void {
  showFindResult(finder().search(findInput.value, findCase.checked));
}

function openFind(focusReplace = false): void {
  findBar.hidden = false;
  findButton.setAttribute("aria-expanded", "true");
  replaceRow.hidden = locked;
  // Start from the selected text, like most editors.
  const selected = mode === "markdown" ? bodyInput.value.slice(bodyInput.selectionStart, bodyInput.selectionEnd) : window.getSelection()?.toString() ?? "";
  if (selected && !selected.includes("\n")) findInput.value = selected;
  const target = focusReplace && !locked ? replaceInput : findInput;
  target.focus();
  target.select();
  runSearch();
}

function closeFind(): void {
  findBar.hidden = true;
  findButton.setAttribute("aria-expanded", "false");
  finder().clear();
  if (mode === "visual") visual.focus();
  else bodyInput.focus();
}

function replaceOne(): void {
  if (locked) return;
  showFindResult(finder().replace(replaceInput.value));
}

function replaceEvery(): void {
  if (locked) return;
  const n = finder().replaceAll(replaceInput.value);
  findCount.textContent = n === 0 ? "No matches" : `Replaced ${n}`;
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
  recentSaves.push(text);
  if (recentSaves.length > 10) recentSaves.shift();
  const body = bodyInput.value;
  const current = note;
  relay.saveItemWithPresave(current, () => {
    current.content.text = text;
    current.content.preview_plain = previewOf(body);
    current.content.preview_html = null;
  });
}

/**
 * Whether Standard Notes has the note locked. Read directly: the relay's
 * getItemAppDataValue throws when a note's appData has no
 * "org.standardnotes.sn" entry, which the mobile app sends for some notes.
 */
function isLocked(item: Note): boolean {
  return Boolean(item?.content?.appData?.["org.standardnotes.sn"]?.locked);
}

/**
 * Loads a note, and if that fails shows why instead of an empty page. The
 * editor then stops saving, so a half-loaded note is never written back.
 */
function loadSafely(item: Note): void {
  received = true;
  try {
    load(item);
  } catch (err) {
    console.error("Couldn't load the note:", err);
    note = null;
    fmInput.readOnly = true;
    bodyInput.readOnly = true;
    visual.setEditable(false);
    const reason = err instanceof Error ? err.message : String(err);
    notice.textContent = `This editor couldn't open the note (${reason}). Nothing was changed; open it in another editor.`;
    notice.hidden = false;
  }
}

function load(item: Note): void {
  note = item;
  if (!visualBroken) notice.hidden = true; // clears a previous load error
  locked = isLocked(item);
  fmInput.readOnly = locked;
  bodyInput.readOnly = locked;
  visual.setEditable(!locked);
  // A metadata-only update for the note already shown changes nothing in
  // the text. For a note not loaded yet, load whatever text it carries.
  if (item.isMetadataUpdate && item.uuid === noteUuid) {
    renderBar();
    return;
  }
  const text: string = item.content?.text ?? "";
  const sameNote = item.uuid === noteUuid;
  if (sameNote && recentSaves.includes(text)) return; // our own save coming back
  if (!sameNote) recentSaves.length = 0;
  noteUuid = item.uuid;
  const split = splitNote(text);
  eol = split.eol;
  fmInput.value = split.frontmatter ?? "";
  bodyInput.value = split.body;
  fmError.hidden = true;
  renderBar();
  visualBody = null;
  if (!sameNote) setMode("visual");
  else if (mode === "visual") loadVisual();
  if (!findBar.hidden) {
    replaceRow.hidden = locked;
    runSearch();
  }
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

/** Stands in for the visual editor when it couldn't be created, so the rest of the page still works. */
const noVisual: VisualEditor = {
  set() {},
  flush() {},
  setEditable() {},
  focus() {},
  finder: {
    search: () => ({ count: 0, current: -1 }),
    step: () => ({ count: 0, current: -1 }),
    replace: () => ({ count: 0, current: -1 }),
    replaceAll: () => 0,
    clear() {},
  },
  view() {
    throw new Error("The visual editor isn't available.");
  },
  async destroy() {},
};

let visual: VisualEditor = noVisual;

/** Creates the visual editor, then wires up the page and starts listening to Standard Notes. */
async function start(): Promise<void> {
  // Says so if Standard Notes never sends the note, instead of showing an
  // empty page. Set first, so an error further down can't skip it.
  setTimeout(() => {
    if (received) return;
    notice.textContent = "Standard Notes hasn't sent this note to the editor. Close the note and open it again.";
    notice.hidden = false;
  }, NOTE_WAIT_MS);

  try {
    visual = await createVisualEditor(visualRoot, onVisualChange, { placeholder: "Start writing…" });
  } catch (err) {
    visualFailed(err);
  }

  bar.addEventListener("click", () => setOpen(!open));
  modeButton.addEventListener("click", () => setMode(mode === "visual" ? "markdown" : "visual"));
  document.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === "e") {
      e.preventDefault();
      setMode(mode === "visual" ? "markdown" : "visual");
    } else if (key === "f" || key === "h") {
      e.preventDefault();
      openFind(key === "h");
    }
  });

  findButton.addEventListener("click", () => (findBar.hidden ? openFind() : closeFind()));
  findInput.addEventListener("input", runSearch);
  findCase.addEventListener("change", runSearch);
  $("find-next").addEventListener("click", () => showFindResult(finder().step(1)));
  $("find-prev").addEventListener("click", () => showFindResult(finder().step(-1)));
  $("find-close").addEventListener("click", closeFind);
  $("replace-one").addEventListener("click", replaceOne);
  $("replace-all").addEventListener("click", replaceEvery);
  findBar.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeFind();
    } else if (e.key === "Enter" && e.target === findInput) {
      e.preventDefault();
      showFindResult(finder().step(e.shiftKey ? -1 : 1));
    } else if (e.key === "Enter" && e.target === replaceInput) {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) replaceEvery();
      else replaceOne();
    }
  });
  window.addEventListener("blur", () => {
    if (!visualBroken) visual.flush();
  });
  fmInput.addEventListener("input", () => {
    renderBar();
    save();
  });
  bodyInput.addEventListener("input", save);
  tabInserts(fmInput);
  tabInserts(bodyInput);

  relay.streamContextItem(loadSafely);
  renderBar();
  setMode("visual");
}

void start();
