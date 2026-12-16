---
sidebar_label: 'CI & tsconfig'
sidebar_position: 5
title: 'Check Target CI gates and tsconfig.json inspection'
description: 'How Check Target inspects tsconfig.json, skips non-UI packages cleanly, and enforces safe TypeScript targets in CI with --check and --strict.'
keywords:
  [
    tsconfig target,
    typescript ci gate,
    tsconfig extends,
    noEmit bundler,
    browserslist monorepo,
    check-target strict,
  ]
---

# CI quality gates and `tsconfig.json` inspection

Use `@ladamczyk/check-target` in CI pipelines and monorepos to verify that `tsconfig.json` never outpaces your supported browser audience—and optionally to flag conservative targets that can be upgraded safely.

## How does `check-target` inspect `tsconfig.json` and `package.json`?

`check-target` reads `tsconfig.json` and `package.json` in the target directory (`[dir]` or `process.cwd()`) without spawning `tsc`:

- **JSONC support:** Strips `//` line comments, `/* ... */` block comments, and trailing commas while preserving quoted strings such as path aliases (`"~/*"`).
- **Relative `extends`:** Follows relative `extends` entries (string or string array starting with `.`, automatically appending `.json` when omitted, up to depth 5) and merges `compilerOptions.target`, `compilerOptions.lib`, and `compilerOptions.noEmit`. Non-relative package extends (such as `@tsconfig/recommended`) are skipped.
- **Effective target rank:** Computes `effectiveRank = Math.max(currentTargetRank ?? 0, highestLibRank ?? 0)` across `compilerOptions.target` and ES entries in `compilerOptions.lib` (`ES3` = `3`, `ES5` = `5`, `ES6` / `ES2015` = `2015`, `ES2016`–`ES2025` = year, `ESNext` / `Latest` / `LatestStandard` = `9999`). If both `target` and ES `lib` are omitted, TypeScript's default `ES5` is assumed and marked `ok`.
- **Bundler detection:** Checks `package.json` `dependencies` and `devDependencies` for `vite`, `esbuild`, `rolldown`, `@swc/core`, `webpack`, `parcel`, `@rspack/core`, `tsup`, and `unbuild`. When `"noEmit": true` is set alongside a detected bundler, a caveat notes that the bundler controls emitted JavaScript syntax while `tsconfig.json` gates typechecking.
- **Node.js runtime check:** Reads `package.json` `engines.node` and compares it against the suggested target's Node.js baseline (`minVersions.nodejs`).

For example, when `tsconfig.json` extends `./tsconfig.base.json` containing `"target": "ES2022"` in a project targeting `ie 11`:

```bash
npx -y @ladamczyk/check-target --check
```

```text
Suggested TypeScript target: ES5 (threshold >= 95%, mode: config-relative, region: global)

Project tsconfig.json
  Current target: ES2022 [UNSAFE] — tsconfig.json (ES2022) exceeds suggested ES5 — browsers below threshold may lack support.
```

## Why does `check-target` skip backend or Node.js projects?

By default, `check-target` applies a UI-project guard: it checks for a Browserslist configuration via `browserslist.findConfig(cwd)` (`package.json`, `.browserslistrc`, `browserslist`) or the `BROWSERSLIST` environment variable. If none is found and you did not pass `--query`, `--config`, `--global`, `--region` (other than `global`), or `--stats`, `check-target` skips cleanly with exit code `0`—even when `--check` is enabled.

This makes it safe to run `check-target --check` across every package in a mixed frontend/backend monorepo without false failures on Node.js services or CLI packages:

```bash
npx -y @ladamczyk/check-target ./packages/api --check
```

```text
Skipped: no browserslist config found (checks apply only to UI projects with browserslist configured).

  • No browserslist configuration found; pass --query, --config, --global, --region, or --stats to run without a project browserslist.

Sources
  MDN BCD v8.1.13: https://github.com/mdn/browser-compat-data/releases/tag/v8.1.13
  Can I Use / Browserslist: https://caniuse.com/
  TypeScript target docs: https://www.typescriptlang.org/tsconfig/#target
  Targets feed: https://check-target.adamczyk.ovh/targets.json
```

In `--json` output, a skipped run reports `"skipped": true`, `"mode": "skipped"`, `"suggestedTarget": null`, and `"checkStatus": { "passed": true, "status": "no-browserslist", ... }`.

## When should I use `--check` vs. `--check --strict`?

Every `tsconfig.json` inspection produces one of five `checkStatus.status` values:

| `checkStatus.status` | Badge in CLI    | `--check` exit code | `--check --strict` exit code | Meaning                                                                 |
| -------------------- | --------------- | ------------------- | ---------------------------- | ----------------------------------------------------------------------- |
| `ok`                 | `[OK]`          | `0`                 | `0`                          | `tsconfig.json` matches the suggested target (or omits `target`/`lib`). |
| `lagging`            | `[CAN UPGRADE]` | `0`                 | `1`                          | `tsconfig.json` is more conservative than the suggested target.         |
| `unsafe`             | `[UNSAFE]`      | `1`                 | `1`                          | `tsconfig.json` `target` or ES `lib` exceeds the suggested target.      |
| `no-tsconfig`        | —               | `0`                 | `0`                          | No `tsconfig.json` found in the target directory.                       |
| `no-browserslist`    | —               | `0`                 | `0`                          | Skipped because no Browserslist config or override was given.           |

- Use **`--check`** as your default CI safety gate: it blocks PRs that bump `target` or `lib` past what your Browserslist audience supports, while allowing conservative targets to pass with an informational `[CAN UPGRADE]` note.
- Add **`--strict`** when you also want CI to prompt you whenever browser market share shifts enough to upgrade `tsconfig.json` to a newer ECMAScript edition.

```bash
npx -y @ladamczyk/check-target --check --strict
```

```text
Suggested TypeScript target: ES2024 (threshold >= 95%, mode: config-relative, region: global)

Project tsconfig.json
  Current target: ES2023 [CAN UPGRADE] — tsconfig.json (ES2023) is conservative; you can safely upgrade to ES2024.
  Configured lib: DOM, ES2023
```

With `--check --strict`, that `[CAN UPGRADE]` result exits with code `1`.

## How do I wire `check-target` into npm scripts and CI workflows?

Add a script to `package.json` so developers and CI run the exact same check:

```json
{
  "scripts": {
    "check:target": "check-target --check",
    "check:target:strict": "check-target --check --strict --threshold 98"
  }
}
```

Or run it in GitHub Actions without adding a dependency:

```yaml
name: Verify TypeScript target
on: [pull_request]

jobs:
  check-target:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npx -y @ladamczyk/check-target --check --threshold 95
```

For air-gapped CI runners that block outbound fetches during `npm install`, install `@ladamczyk/check-target` with `CHECK_TARGET_SKIP_POSTINSTALL=1` (or `--ignore-scripts`) so it uses its bundled `lib/targets.fallback.json`, or point `CHECK_TARGET_URL` at an internal mirror. See [Sources & caveats](./sources-and-caveats.md) for dataset loading details.
