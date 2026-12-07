# Frontmatter MD Editor for Standard Notes

A markdown editor plugin for Standard Notes. Notes open in a visual view (headings, lists, tables, checkboxes rendered), and the frontmatter is folded into a one-line bar so it stops cluttering the top of your notes.

```
[ Lumo: ok ] [ Claude: read-only ]  status: draft · type: meeting   Show | Edit
---------------------------------------------------------------------------
Your note, rendered.
```

- **Visual view by default.** Notes open rendered. Press **Edit** (or Ctrl/Cmd+E, or double-click the note) to change the markdown text; **Preview** switches back. Empty notes open ready to type.
- **Checkboxes work** in the visual view: ticking one updates the `- [ ]` in the text.
- **[[Wikilinks]]** show as link-styled text. Plugins can't open other notes, so they aren't clickable.
- **Links** open in a new tab.

- **The bar** shows the note's AI permission keys (`ai`, `ai-<app>`) as coloured badges, followed by the other keys.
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

Accepted values match standardnotes-mcp: `ok` / `allowed` / `allow` / `yes`, `read-only` / `readonly` / `ro` / `locked`, `no-access` / `none` / `private` / `deny`. `ai` applies to every AI; `ai-lumo`, `ai-claude` and so on apply to one app and override `ai` for it.

## Things to know

- **It replaces the note's editor.** Choosing it for a note switches that note from its current editor to this one. The text stays plain markdown, so you can switch back at any time.
- **No formatting toolbar or live visual editing.** You edit the markdown text and see it rendered in the visual view. Your text is never rewritten by the editor.
- **With standardnotes-mcp:** version 3.1.0 keeps a note in this editor when the AI edits it, and `SN_NEW_NOTE_EDITOR=frontmatter-md-editor` makes notes the AI creates open here.
- **First save tidies the block.** The first time you edit a note here, its frontmatter is rewritten in the format above (blank line before the closing `---`, one blank line before the text). Nothing else in the note changes.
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

**Installed it from `ext.json` before?** The plugin's identifier changed from `com.vtttech.frontmatter-editor` to `frontmatter-md-editor`. Standard Notes remembers each note's editor by identifier, so: install the plugin from the address above, move your notes to it (choose it for each note, or have standardnotes-mcp set `editor` to `frontmatter-md-editor`), then remove the old plugin, which now shows as **Frontmatter MD Editor (old)**. Both work until then.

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
npm test           # unit tests (frontmatter parsing and writing)
npm run typecheck
npm run build      # into dist/
```

- `src/frontmatter.ts`: splitting a note into frontmatter and text, joining them back, reading keys and AI rules. No browser code; fully tested.
- `src/markdown.ts`: markdown rendering ([marked](https://www.npmjs.com/package/marked)) and checkbox toggling. Rendered HTML is cleaned with [DOMPurify](https://www.npmjs.com/package/dompurify) before it's shown.
- `src/main.ts`: the editor, using Standard Notes' plugin library [`@standardnotes/component-relay`](https://www.npmjs.com/package/@standardnotes/component-relay).
- `public/`: the page and styles. Colours follow the active Standard Notes theme.
- `scripts/build.mjs`: bundles the editor and writes the descriptors (`dist/frontmatter-md-editor.json`, and `dist/ext.json` for the old identifier).

On Windows, run commands from a path that starts with an uppercase `C:`; Vitest fails from a lowercase `c:` path.

## License

MIT
