# App desk: project guide

## Names

| Use | Name |
|---|---|
| Official name | **App desk** (keep this capitalization) |
| Korean product name | **앱데스크** |
| Repository | `app-desk` |

English is the language of this repository: code comments, documentation, commits, issues, and pull requests.
The product itself is localized into Korean and English.

### What lives in the desk is called an "app"

In every user-facing string, an item added to App desk is an **app** (Korean: `앱`), never a "button".
Internal names (the `buttons` table, the `Button` type) stay as they are.

## What it is

A local macOS desktop app that works as a remote control or portal: several launch items in a grid, run with a click,
much like the macOS Apps view or Launchpad.

## Decisions

| Item | Decision |
|---|---|
| Form | macOS desktop app, built locally or in CI |
| Framework | Tauri |
| Languages | TypeScript (React) for the UI, Rust for the app side |
| Database | SQLite from the start |
| Initial apps | **None.** The app starts empty; never hard-code or seed an app |
| License | AGPL-3.0 |

### App icon

Use the original icon drawn by `scripts/make-icon.py` (`src-tauri/icons/icon.icns`).
A macOS 26 layered icon (`AppIcon.icon` / `Assets.car`) was tried and reverted by the maintainer.
Do not switch to one without showing it to the maintainer first.

### UI language

Korean and English; anything other than Korean is shown in English. Never write UI strings inline.

- `src-tauri/src/i18n.rs` decides the language once, from what macOS picks among the bundle localizations
  (`NSBundle.preferredLocalizations`).
- Menus, alerts, and Rust error messages use `i18n::t("한국어", "English")`.
- The webview asks the `ui_language` command at startup and picks a dictionary from `src/i18n.ts`.
  Add every new string to both dictionaries under the same key.
- To check English without changing system settings:
  `open -n "…/App desk.app" --args -AppleLanguages '(en)'`

## Design rules

- The UI should feel like an app Apple shipped. Follow the macOS Human Interface Guidelines and the real system apps.
- The UI never runs an arbitrary command string; it runs a stored app by id.
- Only the Rust side reads and writes the database. It lives at
  `~/Library/Application Support/com.yhk1038.appdesk/app-desk.sqlite3`, command logs in `logs/` next to it.
- Add migrations by appending to `MIGRATIONS` in `db.rs`. Never edit an applied entry.
- Whether a server is up is not stored; it is checked when needed.
- Icons are currently an emoji or letter plus one of eight colors. The final approach is undecided.

## Layout

| Path | Role |
|---|---|
| `src-tauri/src/db.rs` | SQLite, migrations, CRUD and validation, run records |
| `src-tauri/src/runner.rs` | Running apps. Web pages use `open`; commands run with `/bin/zsh -lc` in a new process group, logging to a file. If the address already responds, it is only opened |
| `src-tauri/src/main.rs` | Tauri commands. Quitting also stops the commands the app started |
| `src/` | React UI: empty state, grid, add/edit sheet, context menu |

## Working on it

See [README.md](README.md) for setup and builds. Both toolchain and package versions are pinned; change them deliberately.

- `src-tauri/.cargo/config.toml` (`incompatible-rust-versions = "fallback"`) with `rust-version = "1.90"` keeps
  dependencies compatible with the pinned compiler. Cargo reads it only when run inside `src-tauri`.
- Use `pnpm`. Do not lower or bypass `minimumReleaseAge`.
- `src-tauri/target` grows to several GB. Check free disk space before a full build.
