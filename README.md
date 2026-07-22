# Inline Commenting for VS Code

Add comments to highlighted text — just like Google Docs, right inside your editor.

**[Download latest release (.vsix)](https://github.com/realkenlee/vscode-in-line-commenting/releases/latest)** → Extensions sidebar → ⋯ → Install from VSIX

---

## How It Works

**1. Highlight text → right-click → Add Inline Comment** (or `Cmd+Alt+M`)

![Context menu showing Add Inline Comment option](docs/screenshot-context-menu.png)

**2. Type your comment in the panel and submit**

![Comment panel with draft card open](docs/screenshot-panel.png)

**3. Hover the highlight to read, resolve, or delete**

![Hover tooltip showing comment with Resolve and Delete links](docs/screenshot-hover.png)

---

## Features

- **Highlight any text** and add a comment with a keyboard shortcut or right-click
- **Compact comment panel** — show the active file or the whole workspace, with selectable text/file/date ordering
- **Hover** over highlighted text to read the comment, resolve it, or delete it inline
- **Resolve** comments with a checkbox — they dim in place without jumping the panel
- **Edit** comment text inline — updates in place without a page reload
- **Delete** from the panel — card disappears instantly
- **Conservative anchor recovery** — on save or focus, uniquely identifiable unchanged text is reattached when its stored line/character range has drifted
- **External JSON reload** — changes made by scripts or teammates are picked up without reloading the VS Code window
- **LaTeX document ordering** — workspace text order follows ordinary `\input{...}` and `\include{...}` relationships when an entry file can be identified
- **Persisted** across sessions in `.vscode/inline-comments.json` — commit it to share with your team

---

## Usage

| Action | How |
|---|---|
| Add comment | Highlight text → `Cmd+Alt+M` (Mac) / `Ctrl+Alt+M` (Win/Linux) |
| Add comment | Highlight text → right-click → **Add Inline Comment** |
| View all comments | Command Palette → **Inline Comment: Show All Comments** |
| Delete a comment | Hover card → click **✕** — or — Command Palette → **Inline Comment: Delete Inline Comment** |
| Resolve a comment | Hover card → check the checkbox — or — hover highlighted text → click **Resolve** |
| Edit a comment | Hover card → click **✎** |
| Change panel scope | Command Palette → **Inline Comment: Select Panel Scope** |
| Change panel order | Command Palette → **Inline Comment: Select Panel Sort Order** |
| Clear everything | Command Palette → **Inline Comment: Clear All Comments** |

---

## Editor Decorations

| State | Decoration |
|---|---|
| Active comment | Yellow highlight + `●` glyph |
| Resolved comment | Dimmed highlight + `✓` glyph |

---

## Data Storage

Comments are saved to `.vscode/inline-comments.json` in your workspace root. Add it to version control to share annotations with teammates.

The extension watches the active comments file. A valid external create or change replaces the in-memory comment list and refreshes decorations and the panel; invalid JSON is reported and ignored. The extension does not immediately rewrite a valid external update, so externally managed coordinates and removed entries are preserved.

The required JSON schema is unchanged. In particular, comment recovery uses the existing `selectedText`, and preserves comment IDs, bodies, timestamps, edited timestamps, and resolved state.

## Anchor Recovery

Stage 1 recovery runs after a document is saved and whenever a non-dirty editor becomes active:

1. If the text at the stored range still equals `selectedText`, the comment stays put.
2. Otherwise, the extension searches for exact occurrences of `selectedText`.
3. One occurrence updates the stored line/character range and saves the JSON.
4. Zero or multiple occurrences leave the range unchanged and report that the comment needs manual reattachment.

Recovery is deliberately exact and conservative. It does not use fuzzy matching, LaTeX parsing, or manuscript meaning, and it never persists a position derived from unsaved text.

## Panel Settings

These settings can be changed in workspace settings. Scope and sort also have Command Palette Quick Picks.

| Setting | Default | Values / behavior |
|---|---|---|
| `inlineComment.panelScope` | `workspace` | `currentFile` shows only the active editor; `workspace` shows all comments |
| `inlineComment.panelSort` | `text` | `text`, `filePath`, or `created` |
| `inlineComment.latexEntryFile` | empty | Optional workspace-relative entry file such as `main.tex` |
| `inlineComment.compactPanel` | `false` | Uses the fork's denser card layout when enabled |

For `currentFile`, text order is line, character, then stable comment ID. For the workspace, text order prefers the configured LaTeX entry file; otherwise it uses the unique `.tex` file containing `\documentclass`. It follows ordinary braced `\input` and `\include` commands depth-first, first resolving each path relative to the including file and then trying the workspace root. It ignores commands after an unescaped `%`, detects cycles, and appends commented files not reached from the entry file in file-path order.

This is intentionally a lightweight ordering pass, not a TeX parser: it does not expand macros, evaluate conditionals, support `\import`, or emulate a build system. If no unique entry file can be resolved, the panel uses file-path order and shows a warning indicator whose tooltip explains the fallback.

---

## Development

```bash
git clone https://github.com/realkenlee/vscode-in-line-commenting.git
cd vscode-in-line-commenting
npm install
npm run compile
# Press F5 in VS Code to launch the Extension Development Host
```

The `.vscode/launch.json` and `.vscode/tasks.json` are included so F5 works out of the box.

---

## Known Limitations

- Stage 1 repairs stale coordinates only when unchanged selected text has one exact occurrence, and only on save or when a clean editor becomes active. It does not yet track ranges through every live insertion, deletion, undo, or redo.
- Rewritten, deleted, or duplicated selected text cannot be reattached automatically; the extension reports it and does not guess.
- Multi-root workspaces use the first workspace folder as the storage root.
- The split-panel ratio is controlled by dragging the VS Code divider — there is no API to set it programmatically.

---

## License

MIT
