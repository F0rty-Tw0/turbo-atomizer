# Working on turbo-atomizer

For agents and people who change this repo. To use the package in another repo, read [`packages/turbo-atomizer/AGENTS.md`](./packages/turbo-atomizer/AGENTS.md).

## Commands

Run from the root; turbo caches all but `e2e`.

| Command                      | What it does                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| `pnpm install`               | Install. Versions live in the catalogs of `pnpm-workspace.yaml`, not in `package.json`               |
| `pnpm build`                 | Build the npm package into `dist/packages/turbo-atomizer`                                            |
| `pnpm typecheck`             | TypeScript 7, no emit                                                                                |
| `pnpm lint`                  | ESLint, no warnings allowed                                                                          |
| `pnpm test`                  | Unit tests (vitest)                                                                                  |
| `pnpm e2e`                   | Builds, then runs fixture workspaces with real turbo, Playwright and package managers. Takes minutes |
| `pnpm exec turbo run e2e-ci` | The same e2e specs, one cached turbo task per spec file. CI runs this on pull requests               |

One unit spec: `pnpm --filter turbo-atomizer exec vitest run --config vitest.config.ts src/sync/utils/atom-slug.util.spec.ts`. Format: `pnpm exec prettier --write <files>`; CI fails on an unformatted file.

## Layout

| Path                                | Contents                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------- |
| `packages/turbo-atomizer`           | The published package                                                                       |
| `packages/turbo-atomizer-e2e`       | E2E specs and fixture workspaces, private                                                   |
| `packages/turbo-atomizer-e2e-atoms` | The `e2e-ci` tasks, written by `turbo-atomizer sync`. Do not edit                           |
| `tools`                             | Package build and release scripts, private                                                  |
| `docs`                              | Design spec and spike results. They record decisions; the package README describes behavior |

Entry points in `packages/turbo-atomizer/src`:

| File                                                 | Runs as                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------ |
| `cli.ts`                                             | The `turbo-atomizer` command                                             |
| `playwright.ts`, `index.ts`                          | `withAtomizer`, the public API                                           |
| `vitest.ts`                                          | `withAtomizer` for vitest, the public API                                |
| `vitest-global-setup.ts`                             | vitest global setup that starts and stops the web servers of a plain run |
| `exec.ts`                                            | The command of every generated file task                                 |
| `supervisor.ts`                                      | The detached process that shares web servers between file tasks          |
| `count-reporter.ts`, `merge-status-reporter.ts`      | Playwright reporters, loaded by path                                     |
| `vitest-list.ts`, `vitest-run.ts`, `vitest-merge.ts` | Child processes that list, run and merge through vitest's Node API       |

Each feature folder (`affected`, `doctor`, `exec`, `init`, `reports`, `server`, `sync`, and the ones in `shared`) uses these layers:

- `feature/`: the command handler. Prints and returns the exit code.
- `domain-logic/`: the steps of the feature.
- `data-access/`: files, processes, sockets. The suffix names the kind: `.store.ts`, `.process.ts`, `.socket.ts`, `.path.ts`.
- `utils/`: pure functions, `.util.ts`.
- `common/`: types, constants, schemas and exceptions.

## Rules

- A spec sits next to its source as `<name>.spec.ts`, with GIVEN, WHEN and THEN in the titles. New behavior needs one.
- Parse outside data (config, JSON, command output) with zod in a `.schema.ts` file. Do not cast it.
- It must work on Linux, macOS and Windows, with pnpm and npm. Write generated paths with `/`.
- The [Console contract](./packages/turbo-atomizer/README.md#console-contract) (task names and tags) and the `doctor` finding codes are public. Changing one is breaking.
- Keep the generated output deterministic. `src/sync/test/fixtures` is compared byte for byte, so prettier skips it.
- A changed command, option, config field, finding code or message also changes the package's `README.md` and `AGENTS.md`. Config field descriptions live in `atomizer-config.schema.ts` and end up in `schema.json`.
- Minimum versions are in two places: the `peer` catalog in `pnpm-workspace.yaml` and `src/shared/workspace/common/workspace.const.ts`.
- `packages/turbo-atomizer/CHANGELOG.md` is written by `tools/src/release.ts` from Conventional Commits. Do not edit it.
- The e2e suite is split by the npm version of turbo-atomizer, not by your build. After you add, rename or remove an e2e spec, run `pnpm --filter @turbo-atomizer/e2e exec turbo-atomizer sync` and commit the result; CI checks it. To move to a newer version, change it in the `dev` catalog and in `minimumReleaseAgeExclude` of `pnpm-workspace.yaml`, install, then run the same `sync`.
- Never publish by hand. The Release workflow does it from `master`.
