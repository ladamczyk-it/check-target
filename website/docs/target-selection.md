---
sidebar_label: 'Target selection'
sidebar_position: 6
title: 'Check Target coverage modes, thresholds, and blockers'
description: 'How Check Target selects an ECMAScript target using config-relative and global coverage thresholds, syntax-only targets, and next-target blockers.'
keywords:
  [
    browserslist coverage,
    typescript target threshold,
    syntaxSafeTarget,
    next target blocker,
    ecmascript target,
    config-relative mode,
  ]
---

# How threshold and coverage modes select a target

`check-target` evaluates ECMAScript targets from `ES2025` down to `ES5` and picks the highest target whose supported browser share meets or exceeds `--threshold` (default `95%`). Understanding how coverage is normalized explains why small legacy tails do not lock you to an older target—and what blocks the next edition up.

## How do the five analysis modes compute coverage?

The active `mode` in the report header and `--json` output determines both the browser list and the denominator used in threshold math:

| `mode`            | Triggered when                                                                                                    | Browser list evaluated                | Coverage denominator                                                   |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------- |
| `config-relative` | Project `browserslist`, `--config`, or `--query` is active (no `--global` / `--stats`).                           | Browsers matched by the query/config. | Normalized to `100%` of the matched Browserslist audience in `region`. |
| `global`          | `--global` is passed (without `--stats`).                                                                         | All `caniuse-lite` browsers.          | Total traffic in `region` (default global).                            |
| `region`          | `--region <code>` (non-`global`) is passed with no local config, `--query`, `--config`, `--global`, or `--stats`. | All `caniuse-lite` browsers.          | Total traffic in that `region`.                                        |
| `custom-stats`    | `--stats <path>` is passed.                                                                                       | All `caniuse-lite` browsers.          | Usage shares from the custom `browserslist-stats.json` file.           |
| `skipped`         | No local `browserslist` config and no explicit override flag.                                                     | None.                                 | None (exits `0`).                                                      |

In `config-relative` mode, coverage is relative to your own Browserslist audience: if your Browserslist covers `77.45%` of global traffic and `ES2024` supports every browser in that list, `Within browserslist` is `100.00%` while `Global traffic` is `77.45%`.

Compare `config-relative` mode at `--threshold 100` vs. `--threshold 95` on the same project (`chrome >= 154, edge >= 156, and_chr 158, op_mob 80`):

```bash
npx -y @ladamczyk/check-target --query "chrome >= 154, edge >= 156, and_chr 158, op_mob 80" --threshold 100
```

```text
Suggested TypeScript target: ES2024 (threshold >= 100%, mode: config-relative, region: global)

Coverage
  Within browserslist: 100.00% (list total: 54.12% in global)
  Global traffic:      54.12%

Caveats & details
  • Next target ES2025 reached 98.24% (blocked by: Opera Mobile 80 (1.76%); key feature: ...).
```

Lowering the threshold to `95%` allows the `1.76%` Opera Mobile tail to be dropped, promoting the suggestion to `ES2025`:

```bash
npx -y @ladamczyk/check-target --query "chrome >= 154, edge >= 156, and_chr 158, op_mob 80" --threshold 95
```

```text
Suggested TypeScript target: ES2025 (threshold >= 95%, mode: config-relative, region: global)

Coverage
  Within browserslist: 98.24% (list total: 54.12% in global)
  Global traffic:      53.17%

Caveats & details
  • Dropped under threshold allowance: Opera Mobile 80 (1.76%).
```

## Why does `syntaxSafeTarget` differ from `suggestedTarget`?

Each ECMAScript edition in `targets.json` tracks two version matrices per browser:

- `minVersions` (used for `suggestedTarget`): requires **both** curated `syntax` features and curated built-in `api` features for that edition (cumulatively from `ES2015`).
- `syntaxMinVersions` (used for `syntaxSafeTarget`): requires only curated `syntax` features.

Because browsers sometimes implement an edition's syntax before every built-in method (or vice versa), `syntaxSafeTarget` can be higher than `suggestedTarget`. When that happens, `check-target` prints an additional header line and caveat:

```bash
npx -y @ladamczyk/check-target --query "defaults"
```

```text
Suggested TypeScript target: ES2023 (threshold >= 95%, mode: config-relative, region: global)
Syntax-only target: ES2024 (APIs require runtime/polyfill check)

Caveats & details
  • TypeScript "target" (ES2023) only downlevels syntax; built-in APIs require matching "lib" plus runtime support or polyfills.
  • Syntax-only target reaches ES2024 at this threshold, while built-in APIs limit full support to ES2023.
```

If your application ships polyfills (such as `core-js`) or avoids the newer built-in APIs, you can use `syntaxSafeTarget` as a reference while keeping `compilerOptions.lib` aligned with what your runtime or polyfills actually provide.

## How are dropped browsers and next-target blockers classified?

Every browser entry that fails to support a candidate target is classified with one of three `reason` values in `excludedBrowsers` and `nextTargetBlocker.blockedBy`, sorted by descending `relativeCoveragePct`:

- **`version-too-low`**: The browser engine supports the edition in a newer release, but this specific version is below `minVersions[id]`.
- **`unsupported-syntax`**: The browser engine never shipped at least one required syntax feature for this edition (or an earlier edition), so it cannot support this target or any higher target.
- **`opaque-engine`**: The Browserslist agent (such as `op_mini`, `and_uc`, `and_qq`, `baidu`, or `kaios`) has no clean MDN BCD engine mapping and is counted conservatively as unsupported.

Whenever `suggestedTarget` is below `ES2025`, `check-target` evaluates the next higher edition and populates `nextTargetBlocker` with:

- `target`: the next ECMAScript edition (for example `ES2025`).
- `achievedPct`: the percentage that edition reached (always below `--threshold`).
- `blockedBy`: the browser entries that prevented it from reaching `--threshold`.
- `blockingFeatures`: the exact MDN BCD features responsible for blocking those browsers, along with their MDN, TC39 spec, or bug tracker URLs.

```bash
npx -y @ladamczyk/check-target --query "chrome >= 154, edge >= 156, and_chr 158, ios_saf >= 18.5, op_mob 80"
```

```text
Suggested TypeScript target: ES2024 (threshold >= 95%, mode: config-relative, region: global)

Caveats & details
  • Next target ES2025 reached 85.24% (blocked by: Safari on iOS 26.2 (8.10%), Safari on iOS 18.5-18.7 (4.90%), Opera Mobile 80 (1.76%); key feature: RegExp modifiers).

Sources
  ES2025 blocker (RegExp modifiers): https://developer.mozilla.org/docs/Web/JavaScript/Reference/Regular_expressions/Modifier
```

Use those blocker lines together with `--query` overrides from [Command line](./cli.md) to model exactly how dropping a browser version or raising/lowering `--threshold` changes your safe TypeScript target.
