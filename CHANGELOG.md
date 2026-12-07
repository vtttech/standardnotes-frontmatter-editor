# Changelog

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
