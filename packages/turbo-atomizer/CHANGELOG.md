## 0.1.1 (2026-12-19)

### 🩹 Fixes

- **doctor:** accept extraInputs for a web server inside the test package
- **affected:** do not warn on master when the repository also has a main

## 0.1.0 (2026-12-19)

### ⚠️ Breaking Changes

- **runner:** require the test tool in the test package, also when only its empty folder is left

### 🚀 Features

- **config:** accept .e2e spec files by default
- **package:** make Playwright and vitest optional peers
- **runner:** say which test tool to install when it is missing
- **doctor:** run the vitest checks for vitest packages
- **doctor:** check the facts of a vitest config
- **doctor:** check the vitest version range
- **vitest:** find the blobs that cannot be read
- **server:** kill a server at once when the process exits
- **cli:** add --runner to init
- **init:** write the vitest runner to the atomizer config
- **init:** pick the runner from the package
- **server:** kill a server at once when the process exits
- **vitest:** put the web servers into a vitest config
- **vitest:** add withAtomizer for vitest
- **vitest:** find the global setup next to withAtomizer
- **server:** start and stop the servers of a plain vitest run
- **server:** stop servers before a signal ends the process
- **reports:** merge the blobs of a vitest package
- **server:** launch a web server for a plain run
- **vitest:** sync and run the spec files of a vitest package
- **vitest:** start the vitest run script with the lease env
- **vitest:** run one spec file in a child script
- **vitest:** send the reports of a vitest config to one folder
- **vitest:** list vitest spec files and config facts
- **vitest:** merge vitest specifications into one entry per file
- **vitest:** build the env of a vitest child process
- **vitest:** load vitest from the test package
- **vitest:** check the exec args of a vitest file task
- **config:** add the runner and vitestConfig fields
- **runner:** add the runner interface with a Playwright runner

### 🩹 Fixes

- **server:** keep waiting file tasks while a supervisor that got a signal stops its servers
- **server:** let the supervisor finish every web server stop and answer no task after a signal
- **server:** stop the shared web servers when the supervisor gets SIGINT or SIGTERM
- **runner:** require the test tool in the test package, also when only its empty folder is left
- **init:** ignore turbo's log folder, so file tasks can be cached
- **init:** count a .gitignore folder without its slash as present
- **server:** do not taskkill a server that has already exited
- **doctor:** look at the version of the test tool only when its config cannot be listed
- **vitest:** show the value of a rejection that is not an error
- **doctor:** name an unsupported vitest when its config cannot be listed
- **vitest:** say why a merge fails
- **vitest:** read the message of an error that went through JSON
- **init:** name the config field when its file is missing
- **vitest:** keep a synchronous config function synchronous
- **server:** limit how long an exiting process waits for taskkill
- **server:** leave no server when vitest exits during the teardown
- **server:** stop the servers of every project on a signal
- **server:** leave no server when vitest exits during the teardown
- **server:** stop the servers of every project on a signal
- **reports:** merge vitest blobs that hold no test
- **vitest:** run the teardown when a run throws
- **exec:** name the runner when its config is missing
- **exec:** refuse a runner flag forwarded to a Playwright task
- **server:** show the runner name in the supervisor usage
- **vitest:** name the config that ends the process while listing
- **config:** name the file when package.json is invalid
- **exec:** keep the runner flag out of the Playwright args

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
