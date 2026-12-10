# Changelog

## 0.5.0

- A link to a web page or an email address now opens in a new tab when you click it in the visual view. Before, a plain click only put the cursor in the link, and only Ctrl/Cmd+click opened it. Ctrl/Cmd+click still opens a link too.
- A relative link (one that would point at another note) still only puts the cursor in the link: a plugin can't open other notes. Text selected by dragging across a link keeps its selection instead of opening the link.
- The editor's own page can no longer be navigated away from by a link in a note, so a link can't replace the editor with another page.

## 0.4.0

- Find and replace in the note, in both the visual view and the markdown text: the **Find** button, Ctrl/Cmd+F, or Ctrl/Cmd+H for replace. Matches are highlighted and counted, Enter and Shift+Enter move between them, and **Replace all** changes every match in one step. Plain-text search, case-insensitive unless **Match case** is on; the frontmatter isn't searched. A locked note can be searched but not changed.
- License changed from MIT to AGPL-3.0: the editor bundles Standard Notes' component-relay, which is AGPL-3.0. Removed a copyright line that was copied in from another project by mistake.

## 0.3.4

- Fixed: notes opened empty in the Standard Notes Android app (the website worked). The app loads from `file://`, so the editor sees its origin as `null`, and the bundled component-relay 2.2.2 then failed every message to the app. The build applies the upstream fix (component-relay commit 632daf1), which isn't on npm yet.
- The "Standard Notes hasn't sent this note" message now appears even if the editor fails while starting.

## 0.3.3

- The page's files carry the version in their address, so phones load an update instead of a cached older copy.
- The frontmatter panel shows the editor's version.
- If Standard Notes doesn't send the note within a few seconds, the editor says so instead of showing an empty page.
- A note is loaded even when the first message about it is marked as a metadata-only update.

## 0.3.2

- Fixed: on the mobile app, some notes opened empty ("No frontmatter", "Start writing…"). Notes whose app data has no Standard Notes entry made loading fail; they now open normally.
- If a note still can't be loaded, the editor says why and stops saving, so the note is never overwritten.

## 0.3.1

- If the visual view fails on a device, the editor shows why and opens the note's markdown text instead of a blank page.

## 0.3.0

- Visual editing (Milkdown), alongside the Markdown mode. Only the blocks you change are rewritten; the rest of the note keeps its exact text.

### Identifier change

The plugin's identifier changed from `com.vtttech.frontmatter-editor` to `frontmatter-md-editor`, and it is now installed from `frontmatter-md-editor.json` instead of `ext.json`. Standard Notes remembers each note's editor by identifier, so if you installed it from `ext.json` before:

1. Install the plugin from `https://vtttech.github.io/standardnotes-frontmatter-editor/frontmatter-md-editor.json`.
2. Move your notes to it: choose it for each note, or have standardnotes-mcp set `editor` to `frontmatter-md-editor`.
3. Remove the old plugin, which now shows as **Frontmatter MD Editor (old)**.

Both work until then.

Works best with standardnotes-mcp 3.2.0 or newer, which keeps notes in this editor when the AI edits them and supports `SN_NEW_NOTE_EDITOR=frontmatter-md-editor`.
