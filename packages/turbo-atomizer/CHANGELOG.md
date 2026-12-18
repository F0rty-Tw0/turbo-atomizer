## 0.0.3 (2026-12-18)

This was a version bump only, there were no code changes.

## 0.0.2 (2026-12-18)

### 🚀 Features

- **turbo-atomizer:** warn when affected finds nothing on the default branch without a base

### 🩹 Fixes

- **turbo-atomizer:** make affected respect TURBO_SCM_BASE and TURBO_SCM_HEAD
- **turbo-atomizer:** let the supervisor exit once its servers have stopped
- **turbo-atomizer:** match the version checks to the new peer ranges

## 0.0.1 (2026-12-14)

First release.

### 🚀 Features

- `init` sets up a test package: config, generated package, root future flags, `.gitignore` entries and the test package's `turbo.json`.
- `sync` generates one turbo task and one carrier task per spec file, and `sync --check` fails when they are stale.
- `affected` runs only the affected file tasks.
- `doctor` checks the setup and exits 1 on any error.
- `merge-reports` merges the per-file blob reports into one report and exits 1 when it has failures.
- `withAtomizer` from `turbo-atomizer/playwright` wraps a Playwright config.
- A shared web server serves every concurrent file task.
- `TURBO_ATOMIZER_ARGS` passes Playwright args to every file task.
- `turbo-atomizer/schema.json` describes the config for editors.
- Runs on Linux, macOS and Windows, in pnpm and npm workspaces.
