---
sidebar_label: 'Sources & caveats'
sidebar_position: 3
title: 'Check Target MDN BCD sources, targets.json, and caveats'
description: 'How Check Target builds targets.json from MDN browser-compat-data, resolves offline fallbacks, handles partial browser support, and tracks caveats.'
keywords:
  [
    mdn browser-compat-data,
    targets.json,
    caniuse-lite,
    partial browser support,
    opaque engines,
    ecmascript compatibility,
  ]
---

# Compatibility data sources, `targets.json`, and engine caveats

`check-target` combines two datasets at runtime: `caniuse-lite` (through `browserslist`) for browser versions and market share, and a `targets.json` compatibility matrix generated from `@mdn/browser-compat-data` (BCD) mapping every ECMAScript release bucket from `ES5` through `ES2025` to minimum engine versions.

## How does the live `targets.json` feed work?

Browserslist and `caniuse-lite` track browser releases and market share, not ECMAScript release buckets (`ES2015`–`ES2025`). To keep version mappings current without requiring constant npm package releases, `check-target` uses a CI-published JSON feed:

1. Woodpecker CI installs the latest `@mdn/browser-compat-data` and runs `npm run build:targets` on every push to `main`, on a weekly cron schedule, and on manual runs, publishing [`https://check-target.adamczyk.ovh/targets.json`](https://check-target.adamczyk.ovh/targets.json).
2. During `npm install`, `scripts/postinstall.mjs` fetches that feed (4-second timeout, `schemaVersion: 1` validation) and writes it to `lib/targets.json` inside the installed package, or to `$XDG_CACHE_HOME/check-target/targets.json` (`~/.cache/check-target/targets.json` by default) if the package directory is read-only. Network failures print a stderr notice and never fail installation.
3. Every published npm tarball bundles `lib/targets.fallback.json` built at release time, so `--ignore-scripts` and air-gapped environments work offline.
4. Set `CHECK_TARGET_URL` to point at an internal mirror, set `CHECK_TARGET_SKIP_POSTINSTALL=1` to skip the install-time fetch, or pass `--refresh` to fetch on demand.

When `postinstall` cannot reach the feed, it logs a non-fatal notice and falls back automatically:

```bash
npm install --save-dev @ladamczyk/check-target
```

```text
[check-target] postinstall: skipped remote targets sync from https://check-target.adamczyk.ovh/targets.json (fetch failed); bundled fallback will be used.
```

## In what order does `check-target` resolve `targets.json`?

At runtime (`loadTargetsDataset`), `check-target` resolves the compatibility matrix in a strict priority order:

1. **Remote refresh (`source: 'refreshed'`)**: Only when `--refresh` (or `{ refresh: true }`) is passed. Fetches `options.url ?? process.env.CHECK_TARGET_URL ?? 'https://check-target.adamczyk.ovh/targets.json'` with a 4-second timeout, saves to `lib/targets.json` (or cache fallback), and uses it. If fetching fails, a `refreshWarning` caveat is attached and resolution falls through to the local candidates below.
2. **Downloaded package snapshot (`source: 'downloaded'`)**: `<packageRoot>/lib/targets.json`, written by `postinstall` or a previous `--refresh`.
3. **User cache (`source: 'cache'`)**: `$XDG_CACHE_HOME/check-target/targets.json` (or `~/.cache/check-target/targets.json`), used when the installed package directory is read-only (for example global installs or immutable containers).
4. **Bundled fallback (`source: 'fallback'`)**: `<packageRoot>/lib/targets.fallback.json` shipped inside the npm package (or `website/static/targets.json` in a source checkout).

Verify which source and BCD version are active by checking the footer line or `--json` output:

```bash
npx -y @ladamczyk/check-target --refresh --query "defaults"
```

```text
Dataset: refreshed (BCD 8.1.13, generated 2026-12-16)
```

## Which ECMAScript features and browsers are in the target matrix?

`scripts/build-targets.mjs` maps 12 `caniuse-lite` browser agent IDs plus `nodejs` to their `@mdn/browser-compat-data` browser keys:

| Browserslist / `caniuse-lite` ID | MDN BCD key               |
| -------------------------------- | ------------------------- |
| `chrome`                         | `chrome`                  |
| `and_chr`                        | `chrome_android`          |
| `edge`                           | `edge`                    |
| `firefox`                        | `firefox`                 |
| `and_ff`                         | `firefox_android`         |
| `safari`                         | `safari`                  |
| `ios_saf`                        | `safari_ios`              |
| `opera`                          | `opera`                   |
| `op_mob`                         | `opera_android`           |
| `samsung`                        | `samsunginternet_android` |
| `android`                        | `webview_android`         |
| `ie`                             | `ie`                      |
| `nodejs` (via `engines.node`)    | `nodejs`                  |

Each target year from `ES2015` through `ES2025` is computed cumulatively from `ES5` (`ie` 9, all other mapped agents 1) using curated `syntax` features (gating `syntaxMinVersions`) and `api` features (gating `minVersions`):

| Target   | Curated syntax features                                          | Curated built-in API features                                                                                                       |
| -------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `ES5`    | Baseline (`ie` 9+, other mapped engines 1+)                      | Baseline                                                                                                                            |
| `ES2015` | `classes`, `let / const`, `arrow functions`                      | `Promise`, `Symbol`, `Proxy`                                                                                                        |
| `ES2016` | `exponentiation (**)`                                            | `Array.prototype.includes`                                                                                                          |
| `ES2017` | `async / await`                                                  | `Object.entries`, `Object.values`, `String.prototype.padStart`                                                                      |
| `ES2018` | `for await...of`, `object rest/spread`, `RegExp lookbehind`      | `Promise.prototype.finally`                                                                                                         |
| `ES2019` | `optional catch binding`                                         | `Array.prototype.flat`, `Object.fromEntries`                                                                                        |
| `ES2020` | `optional chaining (?.)`, `nullish coalescing (??)`              | `Promise.allSettled`, `BigInt`, `globalThis`                                                                                        |
| `ES2021` | `logical assignment (\|\|=, &&=, ??=)`, `numeric separators`     | `String.prototype.replaceAll`, `Promise.any`                                                                                        |
| `ES2022` | `private class fields`, `static class blocks`, `top-level await` | `Object.hasOwn`, `Array.prototype.at`, `Error.cause`                                                                                |
| `ES2023` | `hashbang (#!)`                                                  | `Array.prototype.findLast`, `Array.prototype.toSorted`, `Array.prototype.toReversed`, `Array.prototype.with`, `WeakMap symbol keys` |
| `ES2024` | `RegExp /v flag`                                                 | `Object.groupBy`, `Map.groupBy`, `Promise.withResolvers`, `String.prototype.isWellFormed`, `ArrayBuffer.prototype.transfer`         |
| `ES2025` | `import attributes`, `RegExp modifiers`                          | `Set.prototype.union`, `Promise.try`, `Iterator.prototype.map`, `RegExp.escape`                                                     |

Entries requiring flags, prefixes, or alternative names in BCD are ignored. If a browser lacks support for any `syntax` feature in an edition, that browser is marked unsupported (`reason: 'unsupported-syntax'`) for that edition and all higher editions.

## How does `check-target` handle partial browser support?

Starting in `v1.0.0`, when a BCD entry has both a `partial_implementation` version and a later full-support version (or only partial support), `build-targets.mjs` prefers the earliest partial-support version as the effective minimum version instead of jumping straight to the later full-fix release, and attaches a structured `partial` caveat with the BCD note and bug or MDN URL.

For example, Safari shipped `top-level await` with partial support in Safari `15` and a later full fix in `27+`. Rather than treating Safari `15`–`26` as lacking `ES2022` entirely, `check-target` keeps `15` as the usable baseline and emits a caveat linking to the WebKit bug report:

```bash
npx -y @ladamczyk/check-target --query "safari >= 15"
```

```text
Caveats & details
  • ES2023 partial support: top-level await in Safari 15 — Doesn't support multiple modules simultaneously importing a module containing a top-level await (see bug 242740). (full support in 27+) (source).

Sources
  top-level await (Safari): https://webkit.org/b/242740
```

## What caveats does `check-target` track?

Every report inspects your project context, browser list, and dataset freshness to surface actionable caveats:

- **Syntax (`target`) vs. APIs (`lib` / polyfills):** `tsc`'s `compilerOptions.target` downlevels JavaScript syntax only. Built-in methods such as `Object.groupBy`, `Promise.withResolvers`, and `Array.prototype.toSorted` require runtime support or polyfills in addition to matching `lib` entries.
- **`noEmit: true` + bundlers:** When `tsconfig.json` sets `"noEmit": true` and `package.json` lists a bundler (`vite`, `esbuild`, `rolldown`, `@swc/core`, `webpack`, `parcel`, `@rspack/core`, `tsup`, or `unbuild`), `check-target` reminds you that the bundler controls emitted JavaScript downleveling while `tsconfig.json` `target`/`lib` gates typechecking.
- **Node.js `engines.node` baseline:** When `package.json` declares `engines.node`, `check-target` compares it against the suggested target's Node.js minimum version (`minVersions.nodejs`) and warns if `engines.node` is lower (or notes that browser thresholds do not validate server-only Node APIs).
- **Dropped tail browsers:** Lists up to the top 5 browser versions dropped within your threshold allowance (for example `Dropped under threshold allowance: Opera Mobile 80 (1.63%).`).
- **Opaque / unmapped engines:** Browserslist agents without clean MDN BCD engine mappings (such as `op_mini`, `and_uc`, `and_qq`, `baidu`, `kaios`) are counted conservatively as unsupported (`reason: 'opaque-engine'`) in threshold math and reported explicitly.
- **Next-target blockers:** Whenever the suggested target is below `ES2025`, `check-target` reports the exact percentage the next higher target achieved, the top blocking browser versions, and the key blocking feature with its MDN or TC39 spec URL.

For example, including Opera Mini in a Browserslist query surfaces an opaque-engine caveat:

```bash
npx -y @ladamczyk/check-target --query "op_mini all, chrome 158" --threshold 99
```

```text
Caveats & details
  • Opaque/unmapped engines (Opera Mini) cannot be verified in MDN BCD and are counted conservatively as unsupported.
```

## When do dataset or `caniuse-lite` staleness warnings appear?

`check-target` checks the age of both underlying datasets and adds caveats when either goes stale:

- **Fallback snapshot notice:** Whenever `source === 'fallback'` (for example after `npm install --ignore-scripts`), a caveat notes: `Using bundled fallback targets snapshot (BCD ...); run with --refresh to sync latest.`
- **Stale `targets.json` (`> 30` days):** If `targets.json`'s `generatedAt` timestamp is older than 30 days (`dataset.stale === true`), a caveat recommends running `check-target --refresh`.
- **Stale `caniuse-lite` (`> 180` days):** If the newest browser release date in `caniuse-lite` is older than 180 days (`caniuseAgeWarning !== null`), a caveat recommends running `npx update-browserslist-db` for current market share statistics.

```bash
npx update-browserslist-db
npx -y @ladamczyk/check-target --refresh
```

## Which environment variables control dataset loading?

| Variable                        | Effect                                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `CHECK_TARGET_URL`              | Overrides the default `https://check-target.adamczyk.ovh/targets.json` URL for `postinstall` and `--refresh`.                  |
| `CHECK_TARGET_SKIP_POSTINSTALL` | Set to `1` to skip the remote `targets.json` fetch during `npm install`.                                                       |
| `XDG_CACHE_HOME`                | Changes the writable cache directory from `~/.cache/check-target/targets.json` to `$XDG_CACHE_HOME/check-target/targets.json`. |
| `BROWSERSLIST`                  | Standard Browserslist query env var; recognized by UI-project detection so checks do not skip.                                 |

Example using an internal mirror in CI:

```bash
CHECK_TARGET_URL="https://internal.example.com/targets.json" npx -y @ladamczyk/check-target --refresh --check
```
