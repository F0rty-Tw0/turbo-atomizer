# turbo-atomizer for coding agents

How to set up, use and debug turbo-atomizer in a consumer repo. The full reference is [`README.md`](./README.md) in the same folder.

turbo-atomizer makes one turbo task per Playwright or vitest spec file. A package uses one of the two; `"runner": "vitest"` in its atomizer config means vitest, and Playwright is the default. `sync` writes the tasks into a generated workspace package; the test package's `turbo.json` extends it.

## Rules

1. Never edit the generated package (default `tools/<test package dir>-atoms`). Change the specs or the config, then run `sync`.
2. After you add, rename or delete a spec, change the atomizer config, or upgrade turbo-atomizer, run `npx turbo-atomizer sync` and include the generated `turbo.json` in the change.
3. Keep a Playwright config's default export wrapped in `withAtomizer`. Wrap a vitest config only when its tests need a web server.
4. Specs must not depend on each other. Each file runs in its own Playwright or vitest process, in any order.
5. Never add a `package.json` script named like the task (default `e2e-ci`) to the test package.
6. Spec paths must not contain `*`, `?`, `[`, `]`, `{`, `}` or `!`.
7. Put secrets in `passThroughEnv`, never in `env`: `env` values become part of the cache key.
8. On the default branch, set `TURBO_SCM_BASE` (for example `HEAD~1`) for `affected`, or use `turbo run e2e-ci`. Without a base it compares only uncommitted changes. When it finds none, it runs no tests, warns `only uncommitted changes are compared` and still exits 0: do not read that as a pass.

## Is it set up?

It is when the test package has a `turbo-atomizer.json` or a `"turbo-atomizer"` key in its `package.json`. Confirm with:

```sh
npx turbo-atomizer doctor    # exit 0: usable (warnings are fine); exit 1: fix the errors
```

## Set up

Run from the workspace root. Replace `apps/web-e2e` (test package directory), `web-e2e` (its package name) and `web` (the app under test).

1. Check the requirements: Node `>=24`, turbo `>=2.11.17 <2.12.0`, `@playwright/test` `>=1.66.1` or `vitest` `>=5.1.2 <6` in the test package, and pnpm or npm workspaces. Stop and tell the user when one is not met. Yarn and Bun are not supported.
2. Install: `pnpm add -D -w turbo-atomizer`, or `npm install -D turbo-atomizer`.
3. In the test package's `package.json`, add the app under test as a workspace dependency: `"web": "workspace:*"` with pnpm, `"web": "*"` with npm. The app needs a `build` task.
4. Playwright: give every `webServer` entry a `url` or a `port`, and wrap the config. vitest: skip this step, see [Set up a vitest package](#set-up-a-vitest-package).

   ```ts
   import { defineConfig } from '@playwright/test';
   import { withAtomizer } from 'turbo-atomizer/playwright';

   export default withAtomizer(defineConfig({ testDir: './tests' }));
   ```

5. Install again if you changed a `package.json` by hand, then run:

   ```sh
   npx turbo run build --filter=web-e2e^...
   npx turbo-atomizer init --package apps/web-e2e
   npx turbo-atomizer doctor
   npx turbo run e2e-ci
   ```

6. Verify: run `npx turbo run e2e-ci` a second time. The summary must report every task as cached, except specs listed in `uncached.patterns`.

`init` runs an install and edits the root `turbo.json`, the workspace globs, `.gitignore` and the lockfile. Keep the `.turbo/` line it adds to `.gitignore`, or no file task is ever cached. It sets `futureFlags.affectedUsingTaskInputs`, which changes every `turbo run --affected` in the repo to task-level selection: tell the user. It is safe to run again.

### Set up a vitest package

The steps are the same, without step 4. Step 3 is only needed when the tests use an app. `init` finds the test tool from the config file. When the package has both a `playwright.config.*` and a `vitest.config.*`, pass `--runner playwright` or `--runner vitest`, or `init` stops:

```sh
npx turbo-atomizer init --package packages/utils --runner vitest
```

`init` never edits an existing atomizer config. When `--runner` differs from it, change `runner` in that config or drop the option.

Only for tests that need a web server, wrap the whole config, give every server a `url` or a `port`, and do step 3 for the app:

```ts
import { withAtomizer } from 'turbo-atomizer/vitest';
import { defineConfig } from 'vitest/config';

export default withAtomizer(defineConfig({ test: {} }), {
  webServer: { command: 'node ../web/server.js 3000', url: 'http://127.0.0.1:3000' }
});
```

## Commands

| Goal                        | Command                                                      | Exit code                            |
| --------------------------- | ------------------------------------------------------------ | ------------------------------------ |
| Regenerate the tasks        | `npx turbo-atomizer sync`                                    | 1 on error                           |
| Check that they are current | `npx turbo-atomizer sync --check`                            | 1 if stale                           |
| Check the setup             | `npx turbo-atomizer doctor`                                  | 1 on any error                       |
| Run every spec              | `npx turbo run e2e-ci --continue=dependencies-successful`    | turbo's                              |
| Run one spec                | `npx turbo run e2e-ci--tests/login.spec.ts --filter=web-e2e` | turbo's                              |
| Run it without the cache    | the same, with `--force`                                     | turbo's                              |
| Run what the branch changed | `npx turbo-atomizer affected`                                | turbo's; 0 when nothing is affected  |
| Pass Playwright args to all | `TURBO_ATOMIZER_ARGS='--grep @smoke' npx turbo run e2e-ci`   | turbo's                              |
| Merge the reports           | `npx turbo-atomizer merge-reports`                           | 1 on test failures or a missing blob |

Every `turbo-atomizer` command takes `--package <dir>`. An unknown command or option exits 2. `turbo run e2e-ci -- <args>` does not reach the specs; use `TURBO_ATOMIZER_ARGS`.

A vitest file task accepts only `-t`/`--testNamePattern`, `--project`, `--retry`, `--testTimeout`, `--hookTimeout`, `--maxWorkers`, `--bail`, `-u`/`--update` and `--reporter`, and fails on any other arg. In a repo with both test tools, add `--filter=<test package>` when you set `TURBO_ATOMIZER_ARGS`.

A task name is `<task>--<spec path from the test package>`, with forward slashes on every OS. To find file tasks in `turbo query` output, match the tag `atomizer:<task>`, not the name.

## Add a spec

```sh
# after writing apps/web-e2e/tests/orders.spec.ts
npx turbo-atomizer sync
npx turbo run e2e-ci--tests/orders.spec.ts --filter=web-e2e
```

## Read a failure

1. Find the failed task in turbo's `Failed:` line, such as `web-e2e#e2e-ci--tests/cart.spec.ts`.
2. The file's output is in `.atomizer/<slug>/` in the test package: `test-results/` holds what Playwright kept, such as traces if the config records them. A vitest file leaves `blob.json`, plus `report.json`, `junit.xml` and `html/` when the config uses those reporters.
3. Reproduce it without turbo: `npx playwright test tests/cart.spec.ts` or `npx vitest run src/cart.spec.ts` in the test package. Right after a turbo run this can fail with `<url> is already used` (vitest: `is already in use`), because the shared server stays up for `server.idleMs` (5 seconds by default): wait, then retry. Keep `test-results/` in `.gitignore`, or the files this run writes there change the inputs of every file task.
4. Fix it and run the same task again. Failed runs are never cached.

## Fix a doctor error

| Code                     | Fix                                                                                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `stale-generated`        | Run `sync`.                                                                                                                                     |
| `helper-missing`         | Wrap the Playwright config's default export in `withAtomizer`.                                                                                  |
| `test-turbo-json-drift`  | Follow the message: restore `extends` or `dependsOn: ["<task>--all"]`, or run `init`.                                                           |
| `root-flag-missing`      | Set `futureFlags.experimentalTaskCommand: true` in the root `turbo.json`, or run `init`.                                                        |
| `peer-version`           | Upgrade turbo, Playwright or vitest. Ask the user first.                                                                                        |
| `spec-rejected`          | Rename the spec, move it into the package, or extend `specGlobs`.                                                                               |
| `server-unshareable`     | Give the `webServer` entry a `url` or a `port`.                                                                                                 |
| `app-dependency-missing` | Add the app as a workspace dependency with a `build` task, or list its sources in `extraInputs`, also when they are in the test package itself. |
| `outside-import`         | Add the imported file's package as a dependency, or list the file in `extraInputs`.                                                             |
| `turbo-query-failed`     | Run `npx turbo query '{ packages { items { name } } }'` and fix the error it prints.                                                            |

Two warnings are about vitest only:

| Code                | Fix                                                               |
| ------------------- | ----------------------------------------------------------------- |
| `vitest-untested`   | Use vitest 5.x. Ask the user first.                               |
| `coverage-disabled` | Nothing to fix. For coverage, run vitest directly, without turbo. |

`<package> is not installed in <dir>`: add `@playwright/test` or `vitest` to the `devDependencies` of that package, then install.

Do not silence `app-dependency-missing` or `outside-import` with an unrelated glob. They mean an old pass could be replayed after that code changed.

## Config

Optional `turbo-atomizer.json` in the test package; the schema is `turbo-atomizer/schema.json`. Unknown keys are ignored without an error, so check the spelling.

For vitest, set `"runner": "vitest"`. `vitestConfig` names the config file when it is not the first of `vitest.config.*`, then `vite.config.*`. `playwrightConfig` is an error there, and `vitestConfig` is an error for Playwright. `snapshotGlobs` defaults to `["**/*-snapshots/**"]` for Playwright and to `["**/__snapshots__/**/*.snap"]` for vitest.

```json
{
  "$schema": "../../node_modules/turbo-atomizer/schema.json",
  "generatedPackage": "tools/web-e2e-atoms",
  "env": ["BASE_URL"],
  "passThroughEnv": ["E2E_PASSWORD"],
  "extraInputs": ["$TURBO_ROOT$/shared/test-data/**"],
  "uncached": { "patterns": ["tests/live/**"] }
}
```
