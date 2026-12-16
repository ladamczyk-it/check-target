---
sidebar_label: 'Sources & caveats'
sidebar_position: 3
title: 'Sources, targets.json & support caveats'
description: 'How check-target builds targets.json from @mdn/browser-compat-data in CI, handles partial support, and surfaces caveats.'
---

# Sources & caveats

## Live `targets.json` feed

Browserslist and `caniuse-lite` track browser versions and market share, not ECMAScript release buckets (`ES2015`–`ES2025`).

To keep version mappings current without requiring constant npm package releases:

1. Woodpecker CI runs `npm run build:targets` against the latest `@mdn/browser-compat-data` on every push to `main` and on a weekly cron schedule, publishing [`https://check-target.adamczyk.ovh/targets.json`](https://check-target.adamczyk.ovh/targets.json).
2. `postinstall` syncs that JSON into the installed package (or `$XDG_CACHE_HOME/check-target/targets.json` if read-only), never failing installs if offline.
3. `lib/targets.fallback.json` is bundled inside every npm tarball so `--ignore-scripts` and air-gapped environments still work.
4. Set `CHECK_TARGET_URL` to point at an internal mirror or pass `--refresh` to fetch on demand.

## Caveats tracked

- **Syntax (`target`) vs. APIs (`lib` / polyfills):** `tsc`'s `target` downlevels JavaScript syntax only. Built-in methods (`Object.groupBy`, `Promise.withResolvers`, `Array.prototype.toSorted`) require runtime support or polyfills.
- **`noEmit: true` + bundlers:** When Vite, esbuild, Rolldown, SWC, or Webpack emits browser code and `tsconfig.json` has `noEmit: true`, the bundler controls downleveling while `tsconfig` `target`/`lib` gates typechecking.
- **Opaque engines:** Browserslist agents without clean MDN BCD engine mappings (`op_mini`, `and_uc`, `and_qq`, `baidu`, `kaios`) are counted conservatively as unsupported in threshold math and listed explicitly.
- **Partial support:** Features with a partial-support baseline and a later full fix (such as Safari `top-level await` from `15` with full fix in `27+`) preserve the earliest usable version while attaching the WebKit/MDN note and URL.
- **Next-target blockers:** Shows how close the next higher `ES20xx` target came and which browsers + bottleneck features blocked it, with direct MDN/TC39 URLs.
