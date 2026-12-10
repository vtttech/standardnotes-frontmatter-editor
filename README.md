# Frontmatter MD Editor for Standard Notes

A visual markdown editor plugin for Standard Notes. You edit the formatted note directly (headings, lists, tables, checkboxes), the note is still saved as plain markdown, and the frontmatter is folded into a one-line bar so it stops cluttering the top of your notes.

A note saved with this frontmatter:

```markdown
---
ai-lumo: ok
ai-claude: read-only
status: draft
type: meeting
---

Your note, formatted and editable.
```

opens with the block folded into the bar, each AI key shown as a badge named after it:

```
[ Lumo: ok ] [ Claude: read-only ]  status: draft · type: meeting   Show | Find | Markdown
-------------------------------------------------------------------------------
Your note, formatted and editable.
```

`ai-lumo` and `ai-claude` are the AI permission keys from [standardnotes-mcp](https://github.com/vtttech/standardnotes-mcp) — the same keys and values the server enforces — so the bar tells you what each AI may do with the note. `status` and `type` are ordinary keys, shown as plain text after the badges.

- **Edit visually.** Type straight into the formatted note. Markdown shortcuts work as you type (`# ` for a heading, `- ` for a list, `**bold**`), as do Ctrl/Cmd+B, Ctrl/Cmd+I and undo.
- **Or edit the markdown.** Press **Markdown** (or Ctrl/Cmd+E) to edit the raw text; **Visual** switches back.
- **Find and replace.** Press **Find** (or Ctrl/Cmd+F; Ctrl/Cmd+H puts you in the replace box) to search the note's text in either view. Matches are highlighted; Enter and Shift+Enter move between them. **Replace** changes the current match, **Replace all** changes every one at once (one undo in the visual view). The search is plain text, ignores case unless **Match case** is on, and doesn't search the frontmatter. In a locked note you can search but not replace.
- **Checkboxes work:** ticking one updates the `- [ ]` in the text.
- **[[Wikilinks]]** show as link-styled text. Plugins can't open other notes, so they aren't clickable.
- **Links** to a web page or an email address open in a new tab when you click them in the visual view (Ctrl/Cmd+click works too). To edit a link instead of opening it, use the arrow keys to move into its text, drag to select it, or switch to **Markdown** mode. A link to a relative address, which would point at another note, isn't opened: a plugin can't open other notes.
- **Raw HTML** in a note is shown as its source, never run.

- **The bar** shows the note's AI permission keys (`ai`, `ai-<app>`) as coloured badges, each named after its key (`ai-lumo: ok` reads as **Lumo: ok**), followed by the other keys.
- **Click the bar** (**Show**) to edit the frontmatter as plain text. **Hide** folds it again.
- **No frontmatter?** The bar says so; click **Add** to start one.
- **The note list preview** shows the note's text, not its frontmatter.

It is built to go with [standardnotes-mcp](https://github.com/vtttech/standardnotes-mcp), and reads frontmatter and AI permissions by the same rules. It works on its own too.

## Why

Standard Notes doesn't understand frontmatter. In its own editors, the `---` that closes a frontmatter block turns the line above it into a heading, and the block sits at the top of every note. This editor shows the block as a tidy bar instead.

When it saves, it writes the block in the format that also displays correctly in Standard Notes' other editors: a blank line before the closing `---`, and one blank line before the text. A note saved here still looks right if you switch it back to another editor.

## Badges

| Badge | Meaning |
|---|---|
| green | `ok`: the AI may read and edit |
| amber | `read-only`: the AI may read but not edit |
| red | `no-access`: the AI may not see the note |
| grey | a value the MCP doesn't recognise (it is ignored), or no AI rules at all |

Accepted values match standardnotes-mcp: `ok` / `allowed` / `allow` / `yes`, `read-only` / `readonly` / `ro` / `locked`, `no-access` / `none` / `private` / `deny`. `ai` applies to every AI. `ai-lumo`, `ai-claude` and so on apply to one app — the suffix is matched case-insensitively against that app's `SN_CLIENT_NAME`, so `ai-claude` covers `claude-desktop` — and beat `ai` for that app. standardnotes-mcp's [per-note rules](https://github.com/vtttech/standardnotes-mcp#per-note-rules-frontmatter) are the authority on all of this.

## Things to know

- **It replaces the note's editor.** Choosing it for a note switches that note from its current editor to this one. The text stays plain markdown, so you can switch back at any time.
- **Visual edits can reformat what you change.** The note is saved as markdown. Opening or reading a note changes nothing, and when you edit in the visual view, only the paragraphs, lists or tables you changed are rewritten; the rest keeps its exact text. A rewritten block uses the editor's markdown style, for example a line break written as two trailing spaces becomes `\`, and extra blank lines next to it are reduced to one. The meaning stays the same. To keep a block's exact text, edit it in **Markdown** mode, which saves exactly what you type.
- **No formatting toolbar.** Use markdown shortcuts and keyboard shortcuts.
- **If the visual view fails on a device,** the editor shows the error above the note and opens the markdown text instead.
- **With standardnotes-mcp:** a note stays in this editor when the AI edits it, and `SN_NEW_NOTE_EDITOR=frontmatter-md-editor` makes notes the AI creates open here.
- **First save tidies the frontmatter.** The first time you edit a note here, its frontmatter block is rewritten in the format above (blank line before the closing `---`, one blank line before the text).
- **A `---` line inside the frontmatter box** would end the block early, so the editor refuses to save until it is removed.
- **Locked notes** (locked in Standard Notes) open read-only.
- **Needs a paid plan:** Standard Notes doesn't let free accounts install custom plugins. On a free account, use any editor; the frontmatter still works with standardnotes-mcp, it just shows as text.
- **Third-party plugin:** Standard Notes doesn't review third-party plugins ([their help page](https://standardnotes.com/help/85/how-do-i-install-third-party-plugins)). This one is open source: read the code in `src/` before installing.

## Install

In Standard Notes:

1. Open **Preferences > Plugins**.
2. Paste this address into **Install Custom Plugin** and install it:
   ```
   https://vtttech.github.io/standardnotes-frontmatter-editor/frontmatter-md-editor.json
   ```
3. Open a note, choose **Frontmatter MD Editor** from the editor menu under the note title.

The plugin is served from GitHub Pages and updates itself when a new version is published. Your notes never leave Standard Notes: the plugin runs inside the app and only loads its own files from that address.

## Try it (local)

Requires [Node.js](https://nodejs.org/en/download) 20 or newer.

```
npm install
npm run dev
```

This builds the plugin and serves it at `http://localhost:8001/`, following Standard Notes' [Running a plugin locally](https://standardnotes.com/help/plugins/local-setup) guide.

Then in Standard Notes:

1. Open **Preferences > Plugins**.
2. Paste `http://localhost:8001/frontmatter-md-editor.json` into **Install Custom Plugin** and install it.
3. Open a note, choose **Frontmatter MD Editor** from the editor menu under the note title.

The local server must be running whenever you use the plugin this way. For everyday use, install it from the address above.

## Hosting your own copy

The official copy is published by `.github/workflows/pages.yml` on every push to `develop`. To host a copy elsewhere, build with the address `dist/` will be served from (it must end with `/`), then upload `dist/` there:

```
BASE_URL=https://example.com/frontmatter-editor/ npm run build
```

In PowerShell: `$env:BASE_URL = "https://example.com/frontmatter-editor/"; npm run build`

Install from `<BASE_URL>frontmatter-md-editor.json`. Standard Notes checks that address for updates (`latest_url`).

The desktop app's offline install (`download_url`, a zip) isn't built yet; the desktop app can still load the plugin from its web address.

## Development

```
npm test           # unit tests (frontmatter, markdown clean-up, the visual editor in jsdom)
npm run typecheck
npm run build      # into dist/
```

- `src/frontmatter.ts`: splitting a note into frontmatter and text, joining them back, reading keys and AI rules. No browser code; fully tested.
- `src/visual.ts`: the visual editor, built on [Milkdown](https://milkdown.dev) (MIT) with source preservation on, so blocks you don't change keep their exact markdown. Raw HTML is shown as text, never rendered.
- `src/markdown.ts`: undoes two escapes the editor adds to blocks it rewrites (`\[\[wikilinks]]` and `\#tag`), outside code.
- `src/main.ts`: the editor, using Standard Notes' plugin library [`@standardnotes/component-relay`](https://www.npmjs.com/package/@standardnotes/component-relay).
- `public/`: the page and styles. Colours follow the active Standard Notes theme.
- `scripts/build.mjs`: bundles the editor and writes the descriptors (`dist/frontmatter-md-editor.json`, and `dist/ext.json` for the old identifier).

On Windows, run commands from a path that starts with an uppercase `C:`; Vitest fails from a lowercase `c:` path.

## License

Copyright (c) 2026 VTT Tech. Licensed under [AGPL-3.0](./LICENSE), because the editor bundles Standard Notes' [component-relay](https://github.com/standardnotes/component-relay), which is AGPL-3.0.
