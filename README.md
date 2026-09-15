# Inline Commenting: Live Tracked

Add comments to highlighted text — just like Google Docs, right inside your editor.

This is a maintained fork of [Inline Commenting for VS Code](https://github.com/realkenlee/vscode-in-line-commenting). Version 0.3.3 adds selected sidebar cards, adjustable comment text sizes, and a “Show in Sidebar” action on editor highlights, while preserving multiline formatting and durable comment ranges.

**[Download the latest VSIX](https://github.com/weijian-meng/vscode-in-line-commenting/releases/latest)** → Extensions sidebar → ⋯ → Install from VSIX

---

## Distribution

This fork is currently distributed through GitHub Releases as an installable `.vsix`. Marketplace publication is not required: download the latest release, then choose **Extensions → ⋯ → Install from VSIX** in VS Code.

## Fork highlights

- **Compact sidebar experience** — comments live in a dedicated activity-bar view with compact cards, a compact-mode setting, and dates placed in the card header for quick scanning.
- **Theme-aware UI** — the activity-bar icon adapts to light and dark VS Code themes.
- **Panel control** — switch between the current file and whole workspace, and sort by text position, file path, or creation time.
- **Paper-friendly ordering** — optionally order LaTeX comments by ordinary `\input`/`\include` relationships without changing the comment storage model.
- **Stage 1 exact recovery** — saved comments recover after focus, reopen, or external JSON changes using exact text and deterministic duplicate handling.
- **Live range tracking** — open-document edits move and resize comments immediately using UTF-16 offsets.
- **Correct edit boundaries** — insertions at the start or end stay outside the comment; edits inside it extend the range; replacements and deletions follow deterministic edge-affinity rules.
- **Undo and redo support** — both use the same tracking path, including restoration of an orphan when its exact text is reinserted.
- **Dirty-document overlays** — unsaved coordinates live in memory and do not rewrite the persisted JSON until save.
- **Exact recovery** — inactive, reopened, or externally edited documents recover by stored position, exact text, and optional prefix/suffix context; there is no fuzzy matching.
- **Visible unresolved anchors** — missing, ambiguous, and orphaned comments remain in the panel with warning decorations and a direct reattach action.
- **Safe reattachment** — select replacement text and reattach a comment, including moving it to another file while preserving its ID, body, timestamps, edited state, and resolved state.
- **Backward-compatible storage** — existing comments without `anchor` metadata continue to load, and unknown optional metadata is preserved.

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
- **Live tracked comments** — edits, replacements, undo, and redo keep open-document ranges aligned
- **Conservative anchor recovery** — stored positions and exact text are preferred; prefix/suffix context only disambiguates duplicate exact matches
- **Reattach unresolved comments** — repair missing, ambiguous, or orphaned anchors from the panel or Command Palette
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
| Select a sidebar comment | Click its card; the selected card stays outlined |
| Jump from text to its comment | Hover highlighted text → **Show in Sidebar** |
| Resize sidebar text | Settings → **Inline Comment: Panel Font Size** (8–32 px) |
| Change panel scope | Command Palette → **Inline Comment: Select Panel Scope** |
| Change panel order | Command Palette → **Inline Comment: Select Panel Sort Order** |
| Reattach a comment | Select replacement text → Command Palette → **Inline Comment: Reattach Comment** |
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

The required JSON schema is unchanged. Version 0.3.1 may add this backward-compatible optional selector when a comment is created, reattached, or safely saved:

```json
"anchor": {
  "version": 1,
  "exact": "current anchored text",
  "prefix": "up to 32 Unicode characters before it",
  "suffix": "up to 32 Unicode characters after it"
}
```

Existing files without `anchor` load unchanged. Unknown optional metadata is preserved. Comment IDs, bodies, timestamps, edited timestamps, and resolved state remain untouched when a range moves.

## Live Anchor Tracking

While a document is open, the extension transforms comment ranges through every VS Code text-change event using UTF-16 offsets. Insertions and deletions before a comment move it immediately, edits inside it resize the range, and undo/redo follow the same path. Insertions exactly at either edge remain outside the comment. Coordinates and the current `selectedText`/`anchor` are written to JSON when the document is saved, not on every keystroke.

Deleting the whole selected range collapses the anchor and marks it as needing reattachment instead of searching for another copy. The panel keeps missing, ambiguous, and orphaned comments visible with a warning and reattach action.

For files edited while VS Code or the extension was inactive, recovery runs when the document is loaded:

1. If the stored range still contains `anchor.exact` or `selectedText`, it is trusted.
2. Otherwise, the extension searches for exact text candidates.
3. One exact candidate is used; duplicate candidates are accepted only when exact prefix/suffix context identifies one of them.
4. Missing or ambiguous candidates stay visible and require **Reattach Comment**.

Recovery is deliberately exact and conservative. It does not use fuzzy matching, LaTeX parsing, or manuscript meaning, and it never guesses between candidates.

## Panel Settings

These settings can be changed in workspace settings. Scope and sort also have Command Palette Quick Picks.

| Setting | Default | Values / behavior |
|---|---|---|
| `inlineComment.panelScope` | `workspace` | `currentFile` shows only the active editor; `workspace` shows all comments |
| `inlineComment.panelSort` | `text` | `text`, `filePath`, or `created` |
| `inlineComment.latexEntryFile` | empty | Workspace-relative entry file such as `main.tex`; when empty, a unique entry is detected or multiple candidates are offered in a picker |
| `inlineComment.panelFontSize` | `12` | Comment text size in pixels (8–32), including quoted text and draft/edit inputs |
| `inlineComment.compactPanel` | `false` | Uses the denser card layout when enabled |

For `currentFile`, text order is line, character, then stable comment ID. For the workspace, text order prefers the configured LaTeX entry file; otherwise it uses the unique `.tex` file containing `\documentclass`. If several files contain `\documentclass`, the extension asks you to choose one and saves that choice in the workspace setting. It follows ordinary braced `\input` and `\include` commands depth-first, first resolving each path relative to the including file and then trying the workspace root. It ignores commands after an unescaped `%`, detects cycles, and appends commented files not reached from the entry file in file-path order.

This is intentionally a lightweight ordering pass, not a TeX parser: it does not expand macros, evaluate conditionals, support `\import`, or emulate a build system. If no unique entry file can be resolved, the panel uses file-path order and shows a warning indicator whose tooltip explains the fallback.

---

## Development

```bash
git clone https://github.com/weijian-meng/vscode-in-line-commenting.git
cd vscode-in-line-commenting
npm install
npm run compile
# Press F5 in VS Code to launch the Extension Development Host
```

The `.vscode/launch.json` and `.vscode/tasks.json` are included so F5 works out of the box.

---

## Known Limitations

- Live tracking applies only while the document is open and the extension is active. Inactive or external edits rely on exact quote/context recovery.
- Ambiguous external edits and wholesale deletion still require explicit reattachment; the extension never uses fuzzy or semantic guessing.
- Anchor issue status is session-only. A persisted collapsed orphan can reopen as a missing exact quote because no status field is added to the JSON schema.
- Multi-root workspaces use the first workspace folder as the storage root.
- The split-panel ratio is controlled by dragging the VS Code divider — there is no API to set it programmatically.

---

## License

MIT. This project is a maintained fork of [realkenlee/vscode-in-line-commenting](https://github.com/realkenlee/vscode-in-line-commenting). The original copyright and permission notice are preserved in [LICENSE](LICENSE); fork modifications are Copyright (c) 2026 Weijian Meng.
