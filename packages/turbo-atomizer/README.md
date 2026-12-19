# turbo-atomizer

Turn every Playwright or vitest spec file of a [Turborepo](https://turborepo.com) workspace package into its own turbo task.

Each file then gets turbo's local and remote cache, affected-only selection, and retry-only-what-failed. You add no scripts to any `package.json`.

- With nothing changed, every file replays from cache and no web server starts.
- After you edit one spec, only that file runs.
- After a failed CI attempt, the retry runs only the failed files.
- Adding or removing a spec changes no other file's hash.
- Editing the app under test invalidates every file.

Playwright is the default, and the examples use it. For vitest, start with [Quick start with vitest](#quick-start-with-vitest) and [vitest packages](#vitest-packages).

Version `0.x`: the API can still change. The e2e suite in this repo covers Playwright and vitest packages on Linux, macOS and Windows, with pnpm and npm workspaces.

**Find your way:** [Quick start](#quick-start) · [Everyday tasks](#everyday-tasks) · [Set up a test package](#set-up-a-test-package) · [Run in CI](#run-in-ci) · [Commands](#commands) · [Config](#config-reference) · [`withAtomizer`](#withatomizer) · [Troubleshooting](#troubleshooting) · [Known limits](#known-limits) · [AI agents](#ai-agents)

## Quick start

You need a Turborepo workspace with a Playwright test package, here `apps/web-e2e`, that lists the app under test as a workspace dependency. [Set up a test package](#set-up-a-test-package) explains each step.

```sh
pnpm add -D -w turbo-atomizer                        # npm workspaces: npm install -D turbo-atomizer
```

Wrap the config in `apps/web-e2e/playwright.config.ts`:

```ts
import { defineConfig } from '@playwright/test';
import { withAtomizer } from 'turbo-atomizer/playwright';

export default withAtomizer(
  defineConfig({
    testDir: './tests'
    // ...the rest of your config, unchanged
  })
);
```

Then run these from the workspace root:

```sh
npx turbo run build --filter=web-e2e^...             # build what the specs import
npx turbo-atomizer init --package apps/web-e2e       # set up and generate the tasks
npx turbo-atomizer doctor                            # check the setup
npx turbo run e2e-ci                                 # run every spec file
npx turbo run e2e-ci                                 # run again: everything comes from cache
```

On a package with six spec files, the second run ends like this:

```text
 Tasks:    13 successful, 13 total
Cached:    13 cached, 13 total
  Time:    11ms >>> FULL TURBO
```

The 13 tasks are six file tasks, six [carrier tasks](#how-it-works) and the build of `web`. Commit the files `init` changed.

### Quick start with vitest

You need a Turborepo workspace with a package that has vitest specs and a vitest config, here `packages/utils` with the name `utils`. The config stays as it is. Run these from the workspace root:

```sh
pnpm add -D -w turbo-atomizer                        # npm workspaces: npm install -D turbo-atomizer
npx turbo-atomizer init --package packages/utils     # find vitest from the config file, generate the tasks
npx turbo-atomizer doctor                            # check the setup
npx turbo run e2e-ci                                 # run every spec file
npx turbo run e2e-ci                                 # run again: everything comes from cache
```

If the specs import other workspace packages, build those before `init`: `npx turbo run build --filter=utils^...`. Commit the files `init` changed.

## Everyday tasks

| I want to…                                 | Run                                                                            |
| ------------------------------------------ | ------------------------------------------------------------------------------ |
| Run the whole suite                        | `npx turbo run e2e-ci`                                                         |
| Run one spec file                          | `npx turbo run e2e-ci--tests/login.spec.ts --filter=web-e2e`                   |
| Run what my branch changed                 | `npx turbo-atomizer affected`                                                  |
| Run only tests with a tag                  | `TURBO_ATOMIZER_ARGS='--grep @smoke' npx turbo run e2e-ci`                     |
| Run a spec again although it is cached     | `npx turbo run e2e-ci--tests/login.spec.ts --filter=web-e2e --force`           |
| Debug a test in the Playwright UI          | `npx playwright test --ui` in the test package. Atomizer stays out of the way. |
| Register an added, renamed or removed spec | `npx turbo-atomizer sync`, then commit the generated `turbo.json`              |
| Get one report for all files               | `npx turbo-atomizer merge-reports` after the run                               |
| Find out why the setup misbehaves          | `npx turbo-atomizer doctor`, then [Troubleshooting](#troubleshooting)          |

## How it works

`turbo-atomizer sync` lists your specs with Playwright or vitest and writes one turbo task per file into a generated workspace package. Your test package extends that package, so turbo sees the tasks without any change to your scripts.

| Name                              | Meaning                                                                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| `e2e-ci`                          | Umbrella task. Depends on `e2e-ci--all`. The name is configurable (`task`).                    |
| `e2e-ci--tests/login.spec.ts`     | File task. Runs one spec file with its test tool.                                              |
| `e2e-ci-src--tests/login.spec.ts` | Carrier task. A cached no-op that brings the spec and its snapshots into the file task's hash. |
| `e2e-ci--all`                     | Depends on every file task.                                                                    |

An edit to one spec reaches only that file's hash, through its carrier. Every other file input (helpers, fixtures, the test tool's config, the app under test) is shared by all file tasks. For specs that sit next to the code they test, that includes the package's own source: an edit there reruns every spec file of the package.

The file tasks use turbo's experimental `command` field. See [The experimental-flag risk](#the-experimental-flag-risk).

## Requirements

| Needs              | Version                |
| ------------------ | ---------------------- |
| Node               | `>=24`                 |
| `turbo`            | `>=2.11.17 <2.12.0`    |
| `@playwright/test` | `>=1.66.1`             |
| `vitest`           | `>=5.1.2 <6`           |
| Package manager    | pnpm or npm workspaces |

`@playwright/test` and `vitest` are optional peer dependencies. Install the one you use, in the test package itself.

The repo's `.gitignore` must list `.turbo/`; `init` adds it. turbo writes the log of each task there, and a log that git does not ignore changes the inputs of every file task, so the file tasks run again every time.

## Install

Add the package to the workspace root:

```sh
pnpm add -D -w turbo-atomizer
```

With npm workspaces: `npm install -D turbo-atomizer`.

## Set up a test package

Do these steps once per test package. For vitest, skip step 2 and read [vitest packages](#vitest-packages). The examples use a pnpm workspace with an app `web` and a test package `web-e2e`.

**1. Declare the app under test as a workspace dependency of the test package.** Its build output then reaches every file's hash.

```json
{
  "name": "web-e2e",
  "private": true,
  "version": "0.0.0",
  "dependencies": {
    "web": "workspace:*"
  },
  "devDependencies": {
    "@playwright/test": "1.66.1"
  }
}
```

Under npm workspaces, use `"*"` instead of `"workspace:*"`. The dependency needs a task that `dependsOn` matches (default `^build`), here the `build` script of `web`.

**2. Wrap the Playwright config in `withAtomizer`.** The helper is required: atomizer reads the config's reporters, web servers and setup projects through it. Outside atomizer it returns your config untouched.

```ts
import { defineConfig, devices } from '@playwright/test';
import { withAtomizer } from 'turbo-atomizer/playwright';

const baseURL = 'http://127.0.0.1:3000';

export default withAtomizer(
  defineConfig({
    testDir: './tests',
    reporter: 'list',
    use: { baseURL },
    projects: [
      { name: 'setup', testMatch: /.*\.setup\.ts/ },
      { name: 'chromium', use: { ...devices['Desktop Chrome'] }, dependencies: ['setup'] }
    ],
    webServer: { command: 'node ../web/server.js 3000', url: baseURL }
  })
);
```

**3. Run `init` from the workspace root.**

```sh
npx turbo-atomizer init --package apps/web-e2e
```

`init` is idempotent. A second run changes nothing and installs nothing. Its output on a fresh workspace, where `/repo` is the workspace root:

```text
/repo/apps/web-e2e: initialized
  changed: apps/web-e2e/turbo-atomizer.json
  changed: tools/web-e2e-atoms/ (generated package web-e2e-atoms)
  changed: pnpm-workspace.yaml
  changed: root turbo.json futureFlags
  changed: apps/web-e2e/turbo.json
  changed: .gitignore
Commit pnpm-lock.yaml with these changes; the install added the generated package to it.
/repo/apps/web-e2e: updated
  added: e2e-ci--tests/cart.spec.ts
  added: e2e-ci--tests/login.spec.ts
```

The last lines come from `sync`. If the Playwright config is not wrapped yet, `init` prints the remaining steps instead.

`init` does these steps, checking before each write:

- Detects the package manager from the lockfile (`pnpm-lock.yaml` or `package-lock.json`). Anything else is an error.
- Picks the test tool, see [How `init` picks the test tool](#how-init-picks-the-test-tool).
- Checks the installed versions of turbo and the test tool. A version below the minimum stops `init` before it writes anything.
- Writes `turbo-atomizer.json` in the test package, unless a config exists.
- Creates the generated package (`tools/<test-package-dir>-atoms`, name `<test-package-name>-atoms`) and adds it to the workspace globs. Pass `--generated-dir <dir>` to choose another directory.
- Sets both [root future flags](#the-experimental-flag-risk) in `turbo.json` or `turbo.jsonc`.
- Writes the test package's `turbo.json` (below). It never overwrites an existing one. If the file defines your task without `dependsOn: ["<task>--all"]`, or `package.json` has a script named like the task, `init` stops and prints the edit to make.
- Adds `turbo-atomizer` to the root `devDependencies` unless it is already listed, and adds `.atomizer/`, `playwright.atomizer-merge.config.mjs` and `.turbo/` to `.gitignore`.
- Runs the package manager's install once, so the lockfile includes the generated package.
- Runs `sync` when the Playwright config already uses `withAtomizer`. Otherwise it prints the remaining steps and exits 0. `init` never edits your Playwright config. A vitest package is always synced right away.

The test package's `turbo.json`, written once:

```json
{
  "extends": ["//", "web-e2e-atoms"],
  "tasks": {
    "e2e-ci": {
      "dependsOn": ["e2e-ci--all"]
    }
  }
}
```

The root `turbo.json` gains:

```json
{
  "futureFlags": {
    "experimentalTaskCommand": true,
    "affectedUsingTaskInputs": true
  }
}
```

**4. Build the workspace packages the specs import, then sync and commit.** `sync` loads your specs, so anything they import must exist.

```sh
npx turbo run build --filter=web-e2e^...
npx turbo-atomizer sync
```

Commit the generated package, the lockfile and the changed config files. Re-run `sync` and commit whenever you add, rename or remove a spec, change the atomizer config, or upgrade turbo-atomizer.

**5. Run the suite.**

```sh
npx turbo run e2e-ci
```

The first run after `init` misses every cache once, because the future flags are part of turbo's global hash.

### How `init` picks the test tool

| The test package has                                     | Test tool                                                   |
| -------------------------------------------------------- | ----------------------------------------------------------- |
| An atomizer config                                       | Its `runner` field, which defaults to `playwright`          |
| `playwright.config.*`, with or without a `vite.config.*` | Playwright                                                  |
| `vitest.config.*`, or only a `vite.config.*`             | vitest                                                      |
| `playwright.config.*` and `vitest.config.*`              | `init` stops and asks for `--runner playwright` or `vitest` |

`init` writes `"runner": "vitest"` into the new atomizer config of a vitest package, and no `runner` for Playwright. It never edits an existing atomizer config: a `--runner` that differs from it is an error.

### vitest packages

The steps are the same, except for step 2: vitest needs no wrapped config. Use [`withAtomizer` for vitest](#withatomizer-for-vitest) only when the tests need a web server.

```sh
npx turbo-atomizer init --package packages/utils
```

```text
/repo/packages/utils: initialized
  changed: packages/utils/turbo-atomizer.json
  changed: tools/utils-atoms/ (generated package utils-atoms)
  changed: pnpm-workspace.yaml
  changed: root turbo.json futureFlags
  changed: packages/utils/turbo.json
  changed: .gitignore
Commit pnpm-lock.yaml with these changes; the install added the generated package to it.
/repo/packages/utils: updated
  added: e2e-ci--src/cart.spec.ts
  added: e2e-ci--src/price.spec.ts
```

The task names start with `e2e-ci` here too. To use another name, such as `unit-ci`, write a `turbo-atomizer.json` with `"runner": "vitest"` and `"task": "unit-ci"` before you run `init`.

### What a generated task looks like

The generated package holds a private `package.json` and a `turbo.json` that `sync` rewrites each time. The carrier of one spec:

```json
{
  "tags": ["atomizer:definitions"],
  "tasks": {
    "e2e-ci-src--tests/cart.spec.ts": {
      "command": ["node", "-e", "0"],
      "inputs": ["tests/cart.spec.ts", "tests/cart.spec.ts-snapshots/**"],
      "tags": ["atomizer:carrier"]
    }
  }
}
```

The file task of the same spec runs `node -e "require('turbo-atomizer/exec')" tests/cart.spec.ts cart.spec.ts --atomizer-blob --config=playwright.config.ts`. It inherits turbo's default inputs minus every spec and snapshot folder, depends on `^build` and on its carrier, and caches its output under `.atomizer/<slug>/`. Do not edit the generated `turbo.json`: `sync` overwrites it and `doctor` flags it as stale.

For a vitest spec, the command is `node -e "require('turbo-atomizer/exec')" src/cart.spec.ts src/cart.spec.ts --config=vitest.config.ts --atomizer-runner=vitest`. The snapshot input of its carrier is one file, `<spec dir>/__snapshots__/<spec file name>.snap`, here `src/__snapshots__/cart.spec.ts.snap`.

## Run in CI

```sh
npx turbo run build --filter=web-e2e^...   # specs may import built workspace packages
npx turbo-atomizer sync --check            # exit 1 if the generated tasks are stale
npx turbo-atomizer doctor                  # exit 1 on any setup error
npx turbo-atomizer affected                # runs only the affected file tasks
npx turbo-atomizer merge-reports           # run this step even when the one before failed
```

Replace the build filter with your test package's name. Set `TURBO_SCM_BASE` to the branch or commit that `affected` compares with. To run the whole suite, as on the default branch, swap the `affected` step for:

```sh
npx turbo run e2e-ci --continue=dependencies-successful
```

`--continue=dependencies-successful` keeps the other file tasks running after one fails. Together with a turbo cache that outlives the CI attempt (remote cache, or a persisted cache folder), a retry of the job replays the passed files and runs only the failed ones.

### Example: GitHub Actions

Pull requests run the affected files, and pushes to `main` run the whole suite. The cache is saved even when tests fail, so "Re-run failed jobs" replays the files that passed.

```yaml
name: e2e

on:
  pull_request:
  push:
    branches: [main]

jobs:
  e2e:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0 # affected compares with the base branch

      - uses: pnpm/setup@v3.2.0
        with:
          runtime: node@24

      - run: pnpm --filter web-e2e exec playwright install --with-deps chromium

      - uses: actions/cache/restore@v6
        with:
          path: .turbo/cache
          key: turbo-${{ github.sha }}-${{ github.run_attempt }}
          restore-keys: |
            turbo-${{ github.sha }}-
            turbo-

      - run: pnpm exec turbo run build --filter=web-e2e^...
      - run: pnpm exec turbo-atomizer sync --check
      - run: pnpm exec turbo-atomizer doctor

      - name: Affected spec files
        if: github.event_name == 'pull_request'
        env:
          TURBO_SCM_BASE: origin/${{ github.base_ref }}
        run: pnpm exec turbo-atomizer affected

      - name: Whole suite
        if: github.event_name == 'push'
        run: pnpm exec turbo run e2e-ci --continue=dependencies-successful

      - name: Merge reports
        if: ${{ !cancelled() }}
        run: pnpm exec turbo-atomizer merge-reports

      - uses: actions/cache/save@v6
        if: ${{ !cancelled() }}
        with:
          path: .turbo/cache
          key: turbo-${{ github.sha }}-${{ github.run_attempt }}
```

With a remote cache, drop both `actions/cache` steps and set `TURBO_TOKEN` and `TURBO_TEAM`.

### Why `affected` and not `turbo run --affected`

`turbo run e2e-ci --affected` runs every file task as soon as one is affected, because the umbrella and `e2e-ci--all` become affected through their dependencies. `turbo-atomizer affected` asks turbo which file tasks are affected, then runs exactly those:

```sh
npx turbo-atomizer affected
npx turbo-atomizer affected -- --concurrency=4
```

- It compares with `TURBO_SCM_BASE`, a branch or commit, such as `TURBO_SCM_BASE=origin/main`. `TURBO_SCM_HEAD` sets the other end. Uncommitted changes always count.
- Without `TURBO_SCM_BASE` it compares with the local `main` branch, or with `master` when there is no `main`. CI checkouts often lack that branch, and turbo then counts every file as affected.
- On the default branch, set `TURBO_SCM_BASE`, for example to `HEAD~1`. Without it only uncommitted changes are compared. When that finds nothing, `affected` prints a warning and exits 0. On a GitHub Actions `push` turbo compares with the commit before the push, so there is no warning.
- It exits 1 when `TURBO_SCM_BASE` names a commit the checkout does not have. Fetch more history (`fetch-depth: 0`).
- Args after `--` go to `turbo run`.
- With nothing affected it prints `no affected file tasks in <test package name>` and exits 0 without running turbo.
- Otherwise it exits with turbo's exit code.

The command relies on `futureFlags.affectedUsingTaskInputs`. Without that flag, `doctor` warns, and `affected` runs every file task of an affected package.

### Playwright args for a whole run

`turbo run e2e-ci -- <args>` never reaches the file tasks: turbo forwards args only to tasks you name on the command line. Put Playwright args for every file in `TURBO_ATOMIZER_ARGS` instead:

```sh
TURBO_ATOMIZER_ARGS='--grep @smoke' npx turbo run e2e-ci
```

- The variable is part of every file task's hash, so a filtered run never reuses an unfiltered run's cache entries.
- A value that starts with `[` is read as a JSON array of strings, for args that contain spaces: `TURBO_ATOMIZER_ARGS='["--grep","sign in"]'`. Any other value splits on whitespace. An invalid JSON value fails the run.
- A file that has no test matching a filter still passes. A run that selects zero tests without any filter fails, so a false green is never cached.

`-- <args>` still works when you name a single file task on the command line.

### vitest args for a whole run

The same variable works for vitest, with the rules above:

```sh
TURBO_ATOMIZER_ARGS='--testNamePattern cart' npx turbo run e2e-ci --filter=utils
```

A vitest file task accepts only these args. Any other arg fails the task, and the error names it.

| Arg                                                                   | Effect                                                       |
| --------------------------------------------------------------------- | ------------------------------------------------------------ |
| `-t`, `--testNamePattern`                                             | Filter: runs the tests whose name matches.                   |
| `--project`                                                           | Filter: runs the named vitest project. Can be repeated.      |
| `--retry`, `--testTimeout`, `--hookTimeout`, `--maxWorkers`, `--bail` | As in vitest.                                                |
| `-u`, `--update`                                                      | Updates snapshots. Takes an optional `all`, `new` or `none`. |
| `--reporter`                                                          | Adds a reporter to the configured ones. Can be repeated.     |

With a filter, a file without a matching test passes. A file that holds no tests at all fails, unless `--project` leaves it out.

Every file task reads the variable, and the two test tools take different args. In a repo with both, set it for one package at a time, with `--filter`.

### Run one file or the whole group

`turbo run e2e-ci--all`, or a direct `turbo run e2e-ci--tests/login.spec.ts`, also schedules the generated package's copies of those tasks. The copies exit 0 without running anything, and print:

```text
turbo-atomizer: skipped tests/login.spec.ts in the generated package; add --filter=<test package> to avoid scheduling it
```

Add `--filter=<test package>` to leave them out:

```sh
npx turbo run e2e-ci--tests/login.spec.ts --filter=web-e2e
```

## Commands

All commands except `init` target every package that has an atomizer config. Pass `--package <dir>` to choose one test package. `init` uses the current directory when it holds a Playwright or vitest config, or the directory from `--package`. `--runner playwright` or `--runner vitest` is for `init` only, see [How `init` picks the test tool](#how-init-picks-the-test-tool).

| Command                                                            | What it does                                                                                                         | Exit code                       |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `init [--package <dir>] [--generated-dir <dir>] [--runner <name>]` | Sets up a test package. See [Set up a test package](#set-up-a-test-package).                                         | 1 on any error                  |
| `sync [--check]`                                                   | Regenerates the file tasks. With `--check`, writes nothing and prints a summary of added, removed and changed tasks. | `--check`: 1 if stale           |
| `doctor`                                                           | Checks the setup. See below.                                                                                         | 1 on any error finding          |
| `affected [-- <turbo run args>]`                                   | Runs only the affected file tasks.                                                                                   | turbo's, else 0                 |
| `merge-reports`                                                    | Merges the per-file blob reports into one report. See below.                                                         | 1 on failures or a missing blob |
| `--version`, `--help`                                              | Print the version or the usage text.                                                                                 | 0                               |

An unknown command or option prints the usage text and exits 2.

### `doctor`

`doctor` prints one status line per package, then one line per finding. It exits 1 when any finding is an error.

```text
/repo/apps/web-e2e: 1 error, 1 warning
  error stale-generated: The generated file tasks are stale (1 added, 0 removed, 0 changed); run `turbo-atomizer sync`.
  warning setup-projects: Setup projects (setup) run once per spec file, not once per suite.
```

A clean package prints `/repo/apps/web-e2e: ok`. Finding codes are stable, so scripts can match on them:

| Code                     | Level   | Meaning                                                                                                                                                                                                                                                                                                                                           |
| ------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stale-generated`        | error   | The generated file differs from what `sync` would write.                                                                                                                                                                                                                                                                                          |
| `helper-missing`         | error   | Playwright only. The config is not wrapped in `withAtomizer`.                                                                                                                                                                                                                                                                                     |
| `test-turbo-json-drift`  | error   | The test package's `turbo.json` is missing, no longer extends the generated package, or its task no longer depends on `<task>--all`.                                                                                                                                                                                                              |
| `root-flag-missing`      | error   | The root `turbo.json` lacks `futureFlags.experimentalTaskCommand: true`.                                                                                                                                                                                                                                                                          |
| `affected-flag-missing`  | warning | The root `turbo.json` lacks `futureFlags.affectedUsingTaskInputs: true`.                                                                                                                                                                                                                                                                          |
| `peer-version`           | error   | turbo, Playwright or vitest is below the minimum version.                                                                                                                                                                                                                                                                                         |
| `turbo-untested`         | warning | turbo is outside the tested range.                                                                                                                                                                                                                                                                                                                |
| `vitest-untested`        | warning | vitest is outside the tested range.                                                                                                                                                                                                                                                                                                               |
| `spec-rejected`          | error   | A spec is not matched by `specGlobs`, lies outside the package root, or has a glob character in its path.                                                                                                                                                                                                                                         |
| `server-unshareable`     | error   | A web server entry has neither `url` nor `port`, so file runs cannot share it.                                                                                                                                                                                                                                                                    |
| `app-dependency-missing` | error   | The config has a web server, but no workspace dependency of the test package has a task matched by `dependsOn`. Add the app as a dependency with a build task, or list its sources in `extraInputs`, also when they are in the test package itself. Any entry without `!` clears the error, because `doctor` cannot tell where the app's code is. |
| `outside-import`         | error   | A spec imports a file outside the package that no workspace dependency or `extraInputs` entry covers.                                                                                                                                                                                                                                             |
| `turbo-query-failed`     | error   | `turbo query` failed, so the `app-dependency-missing` and `outside-import` checks did not run.                                                                                                                                                                                                                                                    |
| `setup-projects`         | warning | Playwright only. Setup projects run once per spec file.                                                                                                                                                                                                                                                                                           |
| `custom-snapshot-path`   | warning | A custom `snapshotPathTemplate` or `snapshotDir`, or `resolveSnapshotPath` for vitest, makes snapshots a shared input.                                                                                                                                                                                                                            |
| `custom-reporter`        | warning | A reporter that is not built in gets no per-file output redirect, so it must not write to a fixed path.                                                                                                                                                                                                                                           |
| `coverage-disabled`      | warning | Coverage is on in the vitest config, but file tasks and `merge-reports` turn it off. Run vitest directly for coverage.                                                                                                                                                                                                                            |

### `merge-reports`

Each file task writes a Playwright blob report to `.atomizer/<slug>/blob.zip`, and turbo caches it with the task. `merge-reports` collects the blobs of the current file tasks and runs `playwright merge-reports` with your configured reporters, so cache-restored files appear in the merged report.

- Run it after the suite, even when the suite failed. It exits 1 when the merged report has failures.
- It exits 1 when a file task ran (its `.atomizer/<slug>/` dir exists) but left no `blob.zip`, because that file crashed before Playwright reported. The blobs that do exist are still merged.
- It warns when some file tasks never ran, so the merged report covers only the files that did. That is expected after `affected` or a filter. When no file task ran at all, it warns and exits 0.
- It warns and exits 0 when the generated `turbo.json` lists no file tasks.
- It exits 1 when the Playwright config is not wrapped in `withAtomizer`, or the generated package has no `turbo.json` (run `sync`).
- It writes a temporary `playwright.atomizer-merge.config.mjs` next to your Playwright config and deletes it afterwards.
- On a developer machine it can merge blobs left by earlier runs of tasks the current run did not select. A fresh CI checkout does not.

For vitest the same rules hold, with these differences:

- The blob is `.atomizer/<slug>/blob.json`. No temporary config is written, and the config needs no wrapping.
- The merge runs the reporters of your vitest config, and their reports go where that config says. Keep that folder in `.gitignore`, or a new report changes the inputs of every file task. Coverage is off.
- It exits 1 when a test failed or a run had an unhandled error. The line `the merge fails on an unhandled error: <message>` names the error.
- `cannot read the blob <name>` means that blob file is damaged. Delete `.atomizer/` in the test package and rerun.
- A blob holds the absolute paths of the checkout that wrote it. When the cache comes from a checkout in another folder, the merged report shows the old paths.

## Config reference

Configuration is optional. `init` writes `turbo-atomizer.json` in the test package. As an alternative, use a `"turbo-atomizer"` key in the test package's `package.json`. Having both is an error. With neither, all defaults apply.

Editing the `package.json` key invalidates every file's cache, because turbo always hashes `package.json`. `turbo-atomizer.json` is excluded from the task inputs.

The package validates the config with zod and ships the JSON schema as `turbo-atomizer/schema.json`. Unknown keys are ignored, so a misspelled key has no effect.

```json
{
  "$schema": "../../node_modules/turbo-atomizer/schema.json",
  "generatedPackage": "tools/web-e2e-atoms",
  "failOnFlaky": true
}
```

| Field                | Type                         | Default                                                                       | Meaning                                                                                                                                                                                                                                                                                    |
| -------------------- | ---------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `task`               | string                       | `"e2e-ci"`                                                                    | Umbrella task name and the prefix of every task name.                                                                                                                                                                                                                                      |
| `generatedPackage`   | string                       | `tools/<test-package-dir>-atoms`                                              | Path of the generated package, relative to the workspace root. `init` writes it.                                                                                                                                                                                                           |
| `runner`             | `"playwright"` or `"vitest"` | `"playwright"`                                                                | Test tool that runs the spec files. `init` writes it for vitest.                                                                                                                                                                                                                           |
| `playwrightConfig`   | string                       | first of `playwright.config.{ts,js,mts,mjs,cts,cjs}`                          | Playwright config file name, in the test package root. Not allowed with `"runner": "vitest"`.                                                                                                                                                                                              |
| `vitestConfig`       | string                       | first of `vitest.config.*`, then `vite.config.*`                              | vitest or Vite config file name, in the test package root. Only allowed with `"runner": "vitest"`.                                                                                                                                                                                         |
| `specGlobs`          | string[]                     | `["**/*.{e2e,spec,test}.{ts,tsx,js,jsx,mts,cts,mjs,cjs}"]`                    | Spec files, excluded from every task's inputs. Every discovered spec must match one (`sync` and `doctor` check). A value here replaces the default. It does not pick the files to run: `testMatch` in Playwright and `include` in vitest do, and their defaults do not match `.e2e` files. |
| `snapshotGlobs`      | string[]                     | Playwright: `["**/*-snapshots/**"]`, vitest: `["**/__snapshots__/**/*.snap"]` | Snapshot files, excluded from every task's inputs. A spec's own snapshots reach its hash through its [carrier](#what-a-generated-task-looks-like).                                                                                                                                         |
| `extraInputs`        | string[]                     | `[]`                                                                          | Copied verbatim into every file task's `inputs`, in turbo glob syntax. Use `$TURBO_ROOT$/…` for files outside the package.                                                                                                                                                                 |
| `env`                | string[]                     | `[]`                                                                          | Hashed environment variables, such as a base URL or feature flags. `TURBO_ATOMIZER_ARGS` is always added.                                                                                                                                                                                  |
| `passThroughEnv`     | string[]                     | `[]`                                                                          | Environment variables the server or tests need under turbo's strict env mode, without hashing them.                                                                                                                                                                                        |
| `dependsOn`          | string[]                     | `["^build"]`                                                                  | Dependencies of every file task.                                                                                                                                                                                                                                                           |
| `uncached.patterns`  | string[]                     | `[]`                                                                          | Globs matched against a spec's path relative to the test package (`tests/checkout.spec.ts`). A match gets `cache: false` and the tag `atomizer:live`.                                                                                                                                      |
| `uncached.commitEnv` | string                       | unset                                                                         | A variable name. When set, matched specs stay cacheable with this variable in `env`, so a result is reused only while the variable holds the same value, for example the commit SHA. They keep the `atomizer:live` tag.                                                                    |
| `failOnFlaky`        | boolean                      | `false`                                                                       | Fails a file with a test that passed only on a retry, so that pass is not stored. See [Retries](#retries).                                                                                                                                                                                 |
| `server.idleMs`      | integer ≥ 0                  | `5000`                                                                        | The server supervisor stops its web servers after this many milliseconds with no file task connected.                                                                                                                                                                                      |

### Config examples

Each example is a whole `turbo-atomizer.json`. Run `sync` after every change. Keep the `generatedPackage` line that `init` wrote.

**Tests read environment variables.** `env` values are part of the cache key. `passThroughEnv` values are not, so use it for secrets.

```json
{
  "generatedPackage": "tools/web-e2e-atoms",
  "env": ["BASE_URL"],
  "passThroughEnv": ["E2E_PASSWORD"]
}
```

**Specs read files outside the test package.** Changes to them must invalidate the cache.

```json
{
  "generatedPackage": "tools/web-e2e-atoms",
  "extraInputs": ["$TURBO_ROOT$/shared/test-data/**"]
}
```

**Files named `.e2e.ts` are helpers, not specs.** Leave `e2e` out of `specGlobs`, so that a change to them invalidates the cache.

```json
{
  "generatedPackage": "tools/web-e2e-atoms",
  "specGlobs": ["**/*.{spec,test}.ts"]
}
```

**Some specs talk to a live backend.** They always run; every other spec stays cached.

```json
{
  "generatedPackage": "tools/web-e2e-atoms",
  "uncached": { "patterns": ["tests/live/**"] }
}
```

**Reuse live results within one commit.** The variable must be set wherever the suite runs.

```json
{
  "generatedPackage": "tools/web-e2e-atoms",
  "uncached": { "patterns": ["tests/live/**"], "commitEnv": "GITHUB_SHA" }
}
```

**The specs are vitest specs.** `init` writes this for a vitest package.

```json
{
  "runner": "vitest",
  "generatedPackage": "tools/utils-atoms"
}
```

### Environment variables

| Variable                           | Set by   | Meaning                                                                                                                                                                                                    |
| ---------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TURBO_ATOMIZER_ARGS`              | you      | Extra Playwright or [vitest](#vitest-args-for-a-whole-run) args for every file task.                                                                                                                       |
| `TURBO_SCM_BASE`, `TURBO_SCM_HEAD` | you      | Git refs that `affected` compares, as for `turbo run --affected`.                                                                                                                                          |
| `TURBO_ATOMIZER`                   | atomizer | `1` in every Playwright or vitest run atomizer starts. `withAtomizer` then leaves the web servers to atomizer: for Playwright it sets `reuseExistingServer: true` on every one, for vitest it starts none. |
| `TURBO_ATOMIZER_DESCRIBE`          | atomizer | Playwright only. `1` only in the `--list` runs of `sync`, `doctor`, `merge-reports` and the supervisor. `withAtomizer` then publishes the config facts atomizer needs.                                     |

## `withAtomizer`

```ts
import { withAtomizer } from 'turbo-atomizer/playwright';

withAtomizer(config); // returns a config of the same type
```

The public function for Playwright, also exported from `turbo-atomizer`. It takes any Playwright config, from `defineConfig` or a plain object.

| Where Playwright runs                        | What it returns                                                                  |
| -------------------------------------------- | -------------------------------------------------------------------------------- |
| `playwright test`, the UI, an editor         | Your config, untouched.                                                          |
| A file task                                  | A copy with `reuseExistingServer: true` on every web server.                     |
| A listing run of `sync`, `doctor` and others | The same copy, plus the facts atomizer needs under `metadata['turbo-atomizer']`. |

Wrap the outermost value, so that `withAtomizer` sees the final config. Do not set `TURBO_ATOMIZER` or `TURBO_ATOMIZER_DESCRIBE` yourself.

### `withAtomizer` for vitest

A vitest config needs `withAtomizer` only when its tests need a web server. vitest has no `webServer` option, so the servers are the second argument:

```ts
import { withAtomizer } from 'turbo-atomizer/vitest';
import { defineConfig } from 'vitest/config';

export default withAtomizer(
  defineConfig({
    test: { include: ['src/**/*.spec.ts'] }
  }),
  { webServer: { command: 'node ../web/server.js 3000', url: 'http://127.0.0.1:3000' } }
);
```

- It takes a config object, a promise of one, or a function, and returns the same kind.
- Wrap the whole config, not a single inline entry of `projects`. When a root config lists packages as `projects`, each of those packages can have its own wrapped config.
- `webServer` is one server or an array. The fields are described under [Web servers for vitest](#web-servers-for-vitest).

As in [step 1](#set-up-a-test-package), declare the app (`web` in the example) as a workspace dependency of the test package and give it a `build` script. Without that, `doctor` reports `app-dependency-missing`. When the server's code is in the test package itself, list it in [`extraInputs`](#config-reference), for example `"server/**"`, to clear the error.

## Retries

Playwright's per-test retries need no package support. Set them in your Playwright config:

```ts
export default withAtomizer(
  defineConfig({
    testDir: './tests',
    retries: 2
  })
);
```

A retry happens inside one file task, so a flaky test costs a rerun of that test, not of the suite. turbo stores a task that passes after a retry. Set `failOnFlaky: true` to keep flaky passes out of the cache.

vitest works the same way with its `test.retry` option. With `failOnFlaky: true`, a vitest file with a test that passed only on a retry fails, and the output names it: `flaky test: <name>`.

## Web server

Playwright's `webServer` (a single entry or an array) stays the source of truth. A detached supervisor process starts each server once and shares it between all file tasks that run at the same time. It stops the servers after `server.idleMs` without a connected file task, and also when it gets SIGINT or SIGTERM itself. SIGKILL can leave them running, and so can any forced end of the supervisor on Windows, which has no such signals.

- Every entry needs a `url` or a `port`; otherwise it cannot be shared.
- A server that already answers is reused and never stopped.
- A fully cached run starts no file task, so no server starts.
- Give each test package its own port. Two packages that share a port share the first package's server, and it stops when the first supervisor goes idle.
- A server reused from an earlier run inside its idle window, or one you left running, serves the code it started with. Atomizer cannot see that.

### Web servers for vitest

[`withAtomizer` for vitest](#withatomizer-for-vitest) takes the fields of Playwright's `webServer`:

| Field                 | Meaning                                                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `command`             | Shell command that starts the server. Required.                                                                                                            |
| `cwd`                 | Working directory of the command, relative to the folder of the config file. Default: that folder.                                                         |
| `env`                 | Variables added to the environment of the vitest process.                                                                                                  |
| `url`                 | The server is ready when this URL answers.                                                                                                                 |
| `port`                | The server is ready when this port accepts connections.                                                                                                    |
| `ignoreHTTPSErrors`   | Accept an invalid certificate on `url`.                                                                                                                    |
| `wait`                | `{ stdout, stderr }`, regular expressions. The server is ready when its output matches. Named groups reach the tests as upper-cased environment variables. |
| `timeout`             | Milliseconds to wait until the server is ready. Default: 60000.                                                                                            |
| `reuseExistingServer` | Plain runs only. `true` uses a server that already answers on `url` or `port`. Default: `false`, which fails instead.                                      |
| `gracefulShutdown`    | `{ signal, timeout }`, how to stop the server before it is killed. Default: `SIGTERM`, then 5 seconds. Windows always kills it.                            |

The same config serves both kinds of run:

|                                        | Plain `vitest run`, watch mode, an editor          | File task                                          |
| -------------------------------------- | -------------------------------------------------- | -------------------------------------------------- |
| Who starts and stops the servers       | vitest, before the first test and after the last   | The supervisor, as for Playwright                  |
| A server already answers               | Fails, unless `reuseExistingServer` is `true`      | Always reused                                      |
| A server with neither `url` nor `port` | Ready when `wait` matches; without `wait`, at once | Refused, and `doctor` reports `server-unshareable` |
| Values captured by `wait`              | Environment variables in the tests                 | Environment variables in the tests                 |

- Right after a file task, a plain run can fail with `<url> is already in use`, because the shared server stays up for `server.idleMs`. Wait, or set `reuseExistingServer: true`.
- When a server fails to start in a file task, later file tasks get the same error until the supervisor has been idle for `server.idleMs`. After a fix, wait that long before you run again.
- Keep `gracefulShutdown.timeout` below vitest's `teardownTimeout` (10 seconds by default). Otherwise vitest can exit first, and the server is then killed without its graceful stop.
- A plain run stops its servers on Ctrl-C and SIGTERM. SIGHUP, such as a closed terminal, and SIGKILL can leave a server running.

## Console contract

Tools that read the task graph, such as Turbo Console, rely on these conventions. They are stable across minor versions; changing one is a major release.

| Item              | Convention                                                                                                                    |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| File task name    | `<task>--<posix path relative to the test package>`, for example `e2e-ci--tests/login.spec.ts`.                               |
| File task tag     | `atomizer:<task>`, for example `atomizer:e2e-ci`. Identify file tasks by this tag, never by name prefix.                      |
| Live specs        | Also carry `atomizer:live`.                                                                                                   |
| Carrier task      | Named `<task>-src--<posix path relative to the test package>`. Carries `atomizer:carrier` and never `atomizer:<task>`.        |
| Aggregate task    | `<task>--all` depends on every file task, not on carriers.                                                                    |
| Generated package | Carries `atomizer:definitions`. It also lists every file task and carrier, so read file tasks from packages without this tag. |

Read file tasks from `turbo query`, cache state from `turbo run <task> --dry=json`, and last results from `.turbo/runs`. File tasks and carriers both report a cache status in `--dry=json`.

## Correctness rules

A task whose inputs miss a file can replay an old pass after that file changes. These rules come before speed.

- **Inputs.** A file task's inputs are the whole test package minus all specs and snapshot folders, plus its own spec and snapshots through its carrier. New helpers and fixtures are covered without configuration. Editing a spec never replays its old pass.
- **The app under test** and any other outside code reach the hash through workspace dependencies and `dependsOn` tasks, or through `extraInputs`. `doctor` catches a spec import that does neither, and a web server whose app no dependency task covers.
- **Upgrades.** turbo hashes the package's `package.json` and the lockfile, so a Playwright, vitest or turbo-atomizer upgrade invalidates every file. After a turbo-atomizer upgrade, run `turbo-atomizer sync` again: the generated tasks can change. After 0.0.3 the default `specGlobs` also leaves `.e2e` files out of the inputs. If yours are helpers and not specs, [set `specGlobs`](#config-examples), or an edit to them can replay an old pass. Since 0.1.0 the test package must be able to resolve its test tool itself, so list `@playwright/test` in its `devDependencies`. npm no longer installs Playwright along with turbo-atomizer, and the upgrade removes a copy that was there only for that reason. With pnpm, a copy that was found only through `NODE_PATH`, which pnpm's command shims in `node_modules/.bin` set, no longer counts.
- **Only passes are stored.** A flaky pass is stored unless `failOnFlaky` is set. A run that selects zero tests fails unless you forwarded a filter, so a stale list line (`no tests selected for <path>; run turbo-atomizer sync`) fails and caches nothing.
- **Live-backend specs** are uncached by default. Use `uncached.patterns`.
- **Specs must not depend on each other.** Any order, any concurrency and any subset must work.
- **Stored passes should expire.** Vercel's remote cache expires entries after 7 days; a self-hosted cache needs its own limit.

## Troubleshooting

Run `npx turbo-atomizer doctor` first. It explains most setup problems, and its codes are listed under [`doctor`](#doctor).

| What you see                                                   | Why, and what to do                                                                                                                                                         |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stale; run turbo-atomizer sync and commit the result`         | A spec was added, renamed or removed, the config changed, or turbo-atomizer was upgraded. Run `sync` and commit.                                                            |
| `carries no turbo-atomizer metadata; wrap its export`          | The Playwright config's default export is not wrapped in `withAtomizer`.                                                                                                    |
| `no test package with an atomizer config found`                | No package has a `turbo-atomizer.json` or a `"turbo-atomizer"` key. Run `init`, or pass `--package <dir>`.                                                                  |
| `playwright test --list failed`                                | Playwright could not load the specs. Build the packages they import: `npx turbo run build --filter=web-e2e^...`.                                                            |
| `<package> is not installed in <dir>`                          | The test package does not list its test tool. Add `@playwright/test` or `vitest` to its `devDependencies` and install. A copy that only another package has does not count. |
| `has config files of Playwright and vitest`                    | `init` cannot tell which one you want. Pass `--runner playwright` or `--runner vitest`.                                                                                     |
| `"<arg>" is not accepted for vitest`                           | A vitest file task takes only [some args](#vitest-args-for-a-whole-run). In a repo with both test tools, add `--filter`.                                                    |
| `webServer "…" cannot start: … is already in use`              | A plain vitest run found a server on the port, often the shared one of a file task. See [Web servers for vitest](#web-servers-for-vitest).                                  |
| Nothing is cached on a second run                              | `.turbo/` or a report folder is not in `.gitignore`, so its files are inputs. Add it. If git already tracks the files, also run `git rm -r --cached <folder>` and commit.   |
| `no tests selected for <path>` or `<path> does not exist`      | The generated tasks are out of date. Run `sync`.                                                                                                                            |
| `skipped <path> in the generated package`                      | Harmless. Add `--filter=<test package>` to leave the extra copy out.                                                                                                        |
| `no affected file tasks in <package>`, although a spec changed | You are on the default branch without `TURBO_SCM_BASE`, so only uncommitted changes are compared. Set it, or run `turbo run e2e-ci`.                                        |
| `affected` runs every file in CI                               | The checkout has no local `main` or `master`. Set `TURBO_SCM_BASE`, as in the [GitHub Actions example](#example-github-actions).                                            |
| `turbo query failed: … ambiguous argument`                     | `TURBO_SCM_BASE` or `TURBO_SCM_HEAD` names a commit the checkout does not have. Fetch more history.                                                                         |
| Every file reruns after a small edit                           | The edited file is shared by all specs: a helper, the Playwright config, `package.json`, the lockfile or the app. `npx turbo run e2e-ci --dry=json` shows the inputs.       |
| A test needs a variable that is empty in the file task         | turbo's strict env mode removed it. Add it to `env`, or to `passThroughEnv` for a secret.                                                                                   |
| `web server failed: …`                                         | The `webServer` command exited or never answered. The error ends with its last log lines.                                                                                   |
| Tests run against old app code                                 | A server from an earlier run still holds the port. Stop it, or wait for `server.idleMs`.                                                                                    |
| `merge-reports` exits 1 although the suite step was green      | A file task ran but left no blob report, or an earlier failed run is still in `.atomizer/`. Delete `.atomizer/` in the test package and rerun.                              |

## Known limits

- **Experimental turbo feature.** See the next section.
- **One test tool and one config per package, in the package root.** To use Playwright and vitest, make two packages. A config outside the test package root is not supported.
- **Spec paths** may not contain `*`, `?`, `[`, `]`, `{`, `}` or `!`. `sync` rejects them and asks for a rename. Spaces are fine.
- **Setup projects run once per file**, inside each file's Playwright process. Keep them cheap. `doctor` warns about them.
- **Custom `snapshotPathTemplate` or `snapshotDir`** make snapshots a shared input: editing one snapshot reruns every file. `resolveSnapshotPath` does the same for vitest.
- **Other files in `__snapshots__`**, such as those of vitest's `toMatchFileSnapshot`, are an input of every file task.
- **Reporter instances.** A file task moves the reports of vitest's built-in reporters to `.atomizer/<slug>/`. A reporter that the vitest config passes as an instance keeps its own `outputFile`, so parallel file tasks overwrite each other's report. Pass it by name.
- **Not supported for vitest:** browser mode, type tests, benchmarks, and coverage from file tasks (use a plain `vitest run --coverage`). Versions below 5.1.2 are rejected. Version 6 is not tested.
- **`sync` loads your specs**, so workspace packages they import must be built first.
- **`--affected` changes repo-wide.** `futureFlags.affectedUsingTaskInputs` makes every `turbo run --affected` in the repo select tasks by their inputs instead of whole packages.
- **Long `affected` runs.** `affected` names every affected file task on the `turbo run` command line. On Windows, the command-line limit is about 32,000 characters, roughly 800 tasks of 40 characters each.
- **Windows starts the web server through WMI.** turbo runs each task in a Windows job that kills the task's children when it exits, so the shared web server's supervisor is started with `powershell.exe` and WMI to outlive the task. Without them, the file task fails with an error naming WMI. On a cold start each parallel file task launches a supervisor and one wins; six parallel launches took 0.8–2 s on a CI runner.
- **Not supported:** sharding over machines, test tools other than Playwright and vitest, and writing CI vendor config.

## The experimental-flag risk

turbo-atomizer generates tasks with turbo's `command` field, which turbo gates behind `futureFlags.experimentalTaskCommand`. An experimental flag can change or disappear in any turbo release.

- The peer range is narrow (`>=2.11.17 <2.12.0`). `doctor` warns when turbo is outside it and errors when turbo is below it.
- If turbo drops `command`, the same generator can write scripts into the generated package's `package.json` instead. That fallback is designed (spec section 12) but not built.
- `init` sets two root flags. Both are part of turbo's global hash, so the first run after `init` misses every cache once. `affectedUsingTaskInputs` also changes every `--affected` run in the repo from package-level to task-level selection.

Pin turbo to an exact version in your repo, and upgrade it in its own commit so a breakage has one suspect.

## Per-file start-up cost

Every file task starts its own Playwright process, and runs the setup projects again. That cost is the price of per-file caching.

Measured on the six-file fixture in this repo's e2e suite (one Linux machine, one shared web server):

| Run                | Wall time   |
| ------------------ | ----------- |
| Cold, 6 file tasks | about 2.4 s |
| Fully cached       | about 50 ms |

A cold file task pays for a Playwright process, a browser launch and the setup projects. A cached file task pays for almost nothing. For a large suite, set turbo's `--concurrency` (default 10) near your CPU count. A file runs in one Playwright worker unless the config sets `fullyParallel`.

```sh
npx turbo run e2e-ci --concurrency=4
```

For vitest, every file task starts its own vitest process. The split pays off for slow suites. For fast unit tests, a plain `vitest run` is quicker.

## AI agents

The package ships an [`AGENTS.md`](./AGENTS.md) with setup steps, checks and rules written for coding agents. After an install it is at `node_modules/turbo-atomizer/AGENTS.md`. Point your agent to it from your repo's own `AGENTS.md` or `CLAUDE.md`:

```md
E2E tests run through turbo-atomizer. Before you add, rename or debug a Playwright spec, read node_modules/turbo-atomizer/AGENTS.md.
```

## License

MIT
