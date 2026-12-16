---
sidebar_label: 'Command line'
sidebar_position: 2
title: 'Check Target CLI options and exit codes'
description: 'How to use Check Target CLI options, Browserslist overrides, global and regional modes, JSON output, and tsconfig.json CI exit codes.'
keywords:
  [
    check-target cli,
    browserslist query,
    typescript target,
    tsconfig check,
    cli exit codes,
    json output,
  ]
---

# Command-line options, modes, and exit codes

Run `check-target` against the current working directory or pass an explicit directory path to inspect a project's Browserslist config, `tsconfig.json`, and `package.json`.

```bash
check-target [dir] [options]
```

`[dir]` defaults to the current working directory (`process.cwd()`). You can invoke the CLI without installing it via `npx -y @ladamczyk/check-target`, or install `@ladamczyk/check-target` as a dev dependency (requires Node.js `^22.22.2 || ^24.15.0 || >=26.0.0`).

## What options does the CLI support?

All flags can be passed in any order before or after `[dir]`.

| Flag                          | Default  | Description                                                                        |
| ----------------------------- | -------- | ---------------------------------------------------------------------------------- |
| `-t, --threshold <pct>`       | `95`     | Minimum coverage percentage required (greater than `0` up to `100`).               |
| `-q, --query <query>`         | —        | Browserslist query string (overrides project config for what-if checks).           |
| `-c, --config <path>`         | —        | Path to a custom Browserslist config file.                                         |
| `-e, --env <name>`            | —        | Browserslist environment section to evaluate (for example `production`).           |
| `-r, --region <code\|global>` | `global` | Country or region code for `caniuse-lite` coverage (for example `PL`, `US`).       |
| `-s, --stats <path>`          | —        | Path to a custom `browserslist-stats.json` file.                                   |
| `-g, --global`                | `false`  | Evaluate against all global browser traffic instead of local config.               |
| `--check`                     | `false`  | Exit `1` if `tsconfig.json` `target` or ES `lib` exceeds the suggested target.     |
| `--strict`                    | `false`  | With `--check`, also exit `1` if `tsconfig.json` lags behind the suggested target. |
| `--json`                      | `false`  | Emit structured JSON (`ICheckTargetResult`) to `stdout`.                           |
| `--refresh`                   | `false`  | Re-download `targets.json` from `https://check-target.adamczyk.ovh/targets.json`.  |
| `-h, --help`                  | —        | Display CLI usage and options text.                                                |
| `-v, --version`               | —        | Display the CLI version number.                                                    |

Passing `--threshold` with a value at or below `0`, above `100`, or non-numeric prints an error to `stderr` and exits with code `1`:

```bash
npx -y @ladamczyk/check-target --threshold 150
```

```text
check-target: Threshold must be between 0 and 100 (received 150).
```

## What does a standard CLI run output?

Running `check-target` in a frontend project with a `browserslist` config prints the suggested TypeScript target, coverage breakdown, `tsconfig.json` status, supported browser families, caveats (including next-target blockers), and source links. Interactive TTYs render OSC 8 clickable terminal hyperlinks; redirected or non-color output prints plain URLs.

```bash
npx -y @ladamczyk/check-target
```

```text
Suggested TypeScript target: ES2024 (threshold >= 95%, mode: config-relative, region: global)

Coverage
  Within browserslist: 100.00% (list total: 23.14% in global)
  Global traffic:      23.14%

Project tsconfig.json
  Current target: ES2023 [CAN UPGRADE] — tsconfig.json (ES2023) is conservative; you can safely upgrade to ES2024.
  Configured lib: DOM, ES2023

Supported browsers (3 families)
  Chrome: 159, 158, 157, 156, 155, 154
  Edge: 159, 158, 157, 156
  Safari on iOS: 18.5-18.7

Caveats & details
  • TypeScript "target" (ES2024) only downlevels syntax; built-in APIs require matching "lib" plus runtime support or polyfills.
  • tsconfig.json sets "noEmit": true with vite — your bundler controls emitted JS syntax, while tsconfig target/lib gates typechecking.
  • Next target ES2025 reached 91.96% (blocked by: Safari on iOS 18.5-18.7 (8.04%); key feature: RegExp modifiers).

Sources
  ES2024 (Promise.withResolvers): https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Promise/withResolvers
  ES2024 (RegExp /v flag): https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/RegExp/unicodeSets
  ES2024 (Object.groupBy): https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Object/groupBy
  ES2025 blocker (RegExp modifiers): https://developer.mozilla.org/docs/Web/JavaScript/Reference/Regular_expressions/Modifier
  MDN BCD v8.1.13: https://github.com/mdn/browser-compat-data/releases/tag/v8.1.13
  Can I Use / Browserslist: https://caniuse.com/
  TypeScript target docs: https://www.typescriptlang.org/tsconfig/#target
  Targets feed: https://check-target.adamczyk.ovh/targets.json

Dataset: downloaded (BCD 8.1.13, generated 2026-12-16)
```

When syntax features alone qualify for a higher target than built-in APIs, the header also adds a `Syntax-only target` line. See [Target selection](./target-selection.md) for details.

## How do I run what-if Browserslist overrides without editing `package.json`?

Pass `--query` (`-q`) to evaluate an ad-hoc Browserslist query, `--config` (`-c`) to load a different config file, or `--env` (`-e`) to pick a named environment section (such as `production` or `modern`). None of these flags modify project files.

```bash
npx -y @ladamczyk/check-target --query "defaults, not < 1%, not ios_saf > 0"
npx -y @ladamczyk/check-target --query "defaults, not < 1%, not ios_saf 18.5-18.7"
npx -y @ladamczyk/check-target --config ./config/.browserslistrc --env production
```

For example, checking whether dropping older iOS Safari versions unlocks `ES2025` at `95%` coverage:

```bash
npx -y @ladamczyk/check-target --query "chrome >= 154, edge >= 156, and_chr 158, op_mob 80" --threshold 95
```

```text
Suggested TypeScript target: ES2025 (threshold >= 95%, mode: config-relative, region: global)

Coverage
  Within browserslist: 98.37% (list total: 67.65% in global)
  Global traffic:      66.55%

Caveats & details
  • TypeScript "target" (ES2025) only downlevels syntax; built-in APIs require matching "lib" plus runtime support or polyfills.
  • Dropped under threshold allowance: Opera Mobile 80 (1.63%).
```

## How do I evaluate global, regional, or custom-stats traffic?

Use `--global` (`-g`), `--region` (`-r`), or `--stats` (`-s`) to score targets against market share directly instead of a project's `browserslist` config:

- `--global`: Evaluates all `caniuse-lite` browser versions against global usage (`mode: 'global'`).
- `--region <code>`: Uses country or region statistics from `caniuse-lite` (for example `PL`, `US`, `DE`). When combined with a project `browserslist`, coverage within the list is weighted by that region; without a project `browserslist`, `check-target` runs in `mode: 'region'` against all browsers in that region.
- `--stats <path>`: Uses a custom `browserslist-stats.json` file (`mode: 'custom-stats'`).

```bash
npx -y @ladamczyk/check-target --global --threshold 95
npx -y @ladamczyk/check-target --global --region PL --threshold 98
npx -y @ladamczyk/check-target --stats ./browserslist-stats.json --threshold 95
```

```text
Suggested TypeScript target: ES2022 (threshold >= 95%, mode: global, region: global)
Syntax-only target: ES2023 (APIs require runtime/polyfill check)

Coverage
  Global traffic:      96.14%
```

## How do I get machine-readable JSON output?

Pass `--json` to emit the full `ICheckTargetResult` object as formatted JSON on `stdout` with no ANSI color escapes. This flag works alongside `--check`, `--strict`, `--query`, and `--refresh`.

```bash
npx -y @ladamczyk/check-target --threshold 98 --json
```

```json
{
  "skipped": false,
  "suggestedTarget": "ES2024",
  "syntaxSafeTarget": "ES2024",
  "threshold": 98,
  "mode": "config-relative",
  "region": "global",
  "queryUsed": "project config",
  "configCoveragePct": 23.14,
  "globalCoveragePct": 23.14,
  "targetCoverageInConfigPct": 100,
  "targetGlobalCoveragePct": 23.14,
  "checkStatus": {
    "passed": true,
    "status": "lagging",
    "message": "tsconfig.json (ES2023) is conservative; you can safely upgrade to ES2024."
  }
}
```

(The full JSON payload also includes `dataset`, `sources`, `targetEvidence`, `caniuseAgeWarning`, `tsconfig`, `excludedBrowsers`, `opaqueBrowsers`, `nextTargetBlocker`, `caveats`, `specCaveats`, and `supportedBrowsersRecord`; see [JavaScript API](./javascript-api.md) for the complete interface.)

## How do I refresh the local compatibility matrix?

Pass `--refresh` to fetch the latest `targets.json` from `https://check-target.adamczyk.ovh/targets.json` (or `CHECK_TARGET_URL` when set) with a 4-second timeout before running the analysis.

```bash
npx -y @ladamczyk/check-target --refresh
```

If the download succeeds, the matrix is persisted to `lib/targets.json` inside the package (or `$XDG_CACHE_HOME/check-target/targets.json` if the install directory is read-only) and the footer prints `Dataset: refreshed (...)`. If the network is unreachable, the command does not crash: it records a refresh warning in `Caveats & details` and falls back to the cached or bundled dataset. See [Sources & caveats](./sources-and-caveats.md) for the full resolution order.

## What does exit code 1 mean?

`check-target` returns only two exit codes:

- **`0`**: Analysis succeeded; or the project was skipped because no `browserslist` config was found (and none of `--query`, `--config`, `--global`, `--region`, or `--stats` was passed); or `--check` passed; or `--help` / `--version` ran.
- **`1`**:
  - `--check` failed because `tsconfig.json` `target` or highest ES `lib` rank exceeds the suggested target (`checkStatus.status === 'unsafe'`).
  - `--check --strict` failed because `tsconfig.json` lags behind the suggested target (`checkStatus.status === 'lagging'`). Passing `--strict` without `--check` does **not** exit `1`.
  - Invalid arguments or runtime errors (for example `--threshold 0`, `--threshold 150`, invalid Browserslist query, or missing dataset).

For example, running `--check` against a project targeting `ie 11` whose `tsconfig.json` sets `"target": "ES2023"` fails with exit code `1`:

```bash
npx -y @ladamczyk/check-target --check
```

```text
Suggested TypeScript target: ES5 (threshold >= 95%, mode: config-relative, region: global)

Project tsconfig.json
  Current target: ES2023 [UNSAFE] — tsconfig.json (ES2023) exceeds suggested ES5 — browsers below threshold may lack support.
```

See [CI & tsconfig](./ci-and-tsconfig.md) for monorepo skip behavior, `--check --strict` workflows, and `tsconfig.json` inspection rules.
