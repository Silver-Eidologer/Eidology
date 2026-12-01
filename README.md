# Eidology

Per-note version control for [Obsidian](https://obsidian.md).

Eidology is my continuation of [Version Control](https://github.com/Yuichi-Aragi/Version-Control) by [Yuichi-Aragi](https://github.com/Yuichi-Aragi) (MIT), which its author archived in May 2026. The per-note model, the sidebar and the diff tooling come from that project. The storage, recovery and settings layers were developed here under their own plugin id, `eidology`. Data written by the original plugin is not read by Eidology. VC was largely adapted to my needs and views, and so it bears different names and IDs.

For a comprehensive list of its original features, visit [Version Control's own README](https://github.com/Yuichi-Aragi/Version-Control/blob/main/README.md).

# Main Changes and adaptions

## Deleted notes

Deleting a tracked note, or a folder containing tracked notes, does not erase its history. The history moves to `<database>/.trash/<noteId>/`, after the edit history has been written to `.vctrl` files so that it survives in the moved folder.

**Restore deleted note history** lists the entries and can restore one, delete one, or empty the trash. A restored note returns to its original path, or to `Name (restored).md` if that path is taken, with the content of the latest version on its current branch and its edit history read back from disk. Retention is set in General Settings and defaults to 30 days; 0 keeps entries until deleted by hand. Expired entries are purged when the plugin loads. Both Versions and Edits timeline are restored with their notes.

Explicit deletions of history (all versions, all edits, a branch) are permanent and do not use the trash.

## Safeguards

- **Conflicting archives.** If a branch folder holds more than one `.vctrl` file, the newest is loaded and the others are moved to `conflicts/` in that folder. Nothing is deleted and nothing is merged.
- **Unreadable settings.** If `data.json` fails validation or cannot be read, it is copied to `data.json.corrupt.<timestamp>` before any default is written. The central manifest, which links notes to their history, is kept whenever it is valid on its own.
- **Note ids.** The id lives in the note's frontmatter under `eido-id` (configurable). The plugin edits only that key and leaves the rest of the YAML as it was (and it creates the YAML if it doesn't exist). A central manifest in `data.json` follows renames and moves.
- **Exclusion patterns.** Each history has a list of regular expressions, one per line, that keeps matching notes from being registered automatically. The settings form accepts a line exactly when the path filter can use it, names the line and reason otherwise, and applies the list with a Save button. See [`docs/PATH_FILTERS.md`](docs/PATH_FILTERS.md).

## Interface

Settings were adapted to a single page with three categories: General Settings, Version Settings and Edit Settings. The sidebar can override them for one note or branch.

When naming or description is enabled for versions, saving a version opens a dialog for those fields, with the sidebar open or closed. Automatic saves never open it - Versions are automatically created once per newly opened note per default. Auto saving of Versions can be enabled. Auto saving of Edits is enabled by default.

## Command Pallette

| Command | Action |
|---|---|
| Open view | Opens the history view (ribbon icon "Open Eidology") |
| Save a new version of the current note | Saves a version |
| Save a new edit of the current note | Saves an edit |
| Restore deleted note history | Opens the trash dialog |
| Clean up orphaned version data | Removes history that no longer belongs to a tracked note; the trash is skipped |

Supported notes are `.md` and `.base` files.

## Storage

```text
<database>/                      default: .eidologiesdb
├── <noteId>/
│   ├── manifest.json
│   ├── versions/
│   └── branches/<encoded branch name>/<timestamp>_<id>.vctrl
└── .trash/<noteId>/             same layout, plus trash.json
```

A `.vctrl` file is a ZIP archive of one branch's edit-history rows. Timeline data is kept in IndexedDB. Layout, limits and the exact behaviour of each safeguard are in [`docs/STORAGE.md`](docs/STORAGE.md).

## Installation

The plugin is not published Obsidian Community. I build it and copy the files by hand, but a release is available in this repo, which needs to be installed by hand.

Copy `main.js` and `styles.css` from `assets/`, and `manifest.json` from the repository root, into `<vault>/.obsidian/plugins/eidology/`, then enable the plugin under Settings, Community plugins.

The minimum Obsidian version is 1.10.0. The plugin is declared desktop-only (Windows); mobile behaviour is untested.

## Tests

`pnpm test` runs a Vitest suite in Node, without network access. It covers pure logic and services over an in-memory file system. It does not run Obsidian, the interface, the real edit-history worker or the vault adapter. Boundaries are listed in [`docs/TESTING.md`](docs/TESTING.md); the history of changes is in [`CHANGELOG.md`](CHANGELOG.md).

## Limits

- There is no branch merge.
- A note deleted while the plugin is disabled is not trashed, and a note sent to the operating system's trash cannot be recovered through Eidology.
- Exclusion patterns are not guarded against catastrophic backtracking at run time. A pattern with nested quantifiers, such as `^(a+)+$`, is accepted and can freeze Obsidian while paths are checked.
- Folders written under earlier branch-name encodings, and data written by the original plugin (`vc-id`, `.versiondb`), are not read.
- Local history is not a backup. Keep copies of the vault and of the database folder.

## License

MIT. Copyright (c) 2025 Yuichi and (c) 2026 Silver-Eidologer. See [`LICENSE`](LICENSE).
