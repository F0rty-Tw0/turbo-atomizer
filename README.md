# turbo-atomizer

[![BuyMeACoffee](https://raw.githubusercontent.com/pachadotdev/buymeacoffee-badges/main/bmc-donate-yellow.svg)](https://buymeacoffee.com/f0rty_tw0)

Runs one turbo task per Playwright spec file, with a shared web server and merged reports.

Work in progress. See `docs/specs/2026-10-10-turbo-atomizer-design.md` for the design.

## Contributing

CI turns turbo's telemetry off, but local runs send it by default. To opt out on your machine, run this once from the repository root:

```sh
pnpm exec turbo telemetry disable
```
