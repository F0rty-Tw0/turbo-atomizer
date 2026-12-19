# turbo-atomizer

[![CI](https://github.com/F0rty-Tw0/turbo-atomizer/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/F0rty-Tw0/turbo-atomizer/actions/workflows/ci.yml)
[![BuyMeACoffee](https://raw.githubusercontent.com/pachadotdev/buymeacoffee-badges/main/bmc-donate-yellow.svg)](https://buymeacoffee.com/f0rty_tw0)

Runs one turbo task per Playwright or vitest spec file, with a shared web server and merged reports. Unchanged files replay from turbo's cache, and a retry runs only the files that failed.

```sh
npx turbo-atomizer init --package apps/web-e2e   # once
npx turbo run e2e-ci                             # every spec file, cached one by one
npx turbo-atomizer affected                      # only the files your branch affects
```

> **Status:** `0.x`, [on npm](https://www.npmjs.com/package/turbo-atomizer). A minor version can hold breaking changes.

## Documentation

| You want to…                              | Read                                                                                                                          |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Use it in your repo                       | [Package README](./packages/turbo-atomizer/README.md): quick start, CI, config, troubleshooting                               |
| Let a coding agent set it up or use it    | [Package `AGENTS.md`](./packages/turbo-atomizer/AGENTS.md), shipped with the package                                          |
| Change this repo, as a person or an agent | [Contributing](#contributing), then [`AGENTS.md`](./AGENTS.md)                                                                |
| Know why it works this way                | [Design spec](./docs/specs/2026-10-10-turbo-atomizer-design.md) and [spike results](./docs/spikes/2026-10-11-verify-first.md) |
| See what changed                          | [Changelog](./packages/turbo-atomizer/CHANGELOG.md)                                                                           |

## Contributing

You need Node `>=24` and pnpm, in the version that `packageManager` in `package.json` names.

```sh
pnpm install
pnpm build        # writes dist/packages/turbo-atomizer
pnpm typecheck
pnpm lint
pnpm test         # unit tests
```

The e2e suite installs the built package into fixture workspaces and runs real browsers. It takes minutes, and needs Chromium once:

```sh
pnpm --filter turbo-atomizer exec playwright install --only-shell chromium
pnpm e2e
```

CI turns turbo's telemetry off, but local runs send it by default. To opt out on your machine, run this once from the repository root:

```sh
pnpm exec turbo telemetry disable
```

### Try a local build

```sh
pnpm build
npm pack ./dist/packages/turbo-atomizer --pack-destination /path/to/your-repo
cd /path/to/your-repo
pnpm add -D -w ./turbo-atomizer-0.1.0.tgz
```

Use the file name that `npm pack` prints.

## License

[MIT](./LICENSE)
