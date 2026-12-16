---
sidebar_label: 'JavaScript API'
sidebar_position: 4
title: 'Check Target JavaScript and TypeScript API'
description: 'How to use the Check Target ESM JavaScript and TypeScript API with analyzeTarget, formatHumanReport, run, ICheckTargetOptions, and ICheckTargetResult.'
keywords:
  [
    check-target api,
    analyzeTarget,
    formatHumanReport,
    typescript api,
    browserslist programmatic,
    esm library,
  ]
---

# JavaScript and TypeScript programmatic API

`@ladamczyk/check-target` ships typed ESM entrypoints (`"type": "module"`) for build scripts, custom CI quality gates, monorepo tooling, and AI-agent pipelines. Install it as a dev dependency (Node.js `^22.22.2 || ^24.15.0 || >=26.0.0`):

```bash
npm install --save-dev @ladamczyk/check-target
```

## What does `@ladamczyk/check-target` export?

The package exports three runtime functions and the full set of TypeScript interfaces and union types:

- `analyzeTarget(options?: ICheckTargetOptions): Promise<ICheckTargetResult>` — Runs the full Browserslist, MDN BCD, and `tsconfig.json` analysis and returns a structured result object.
- `formatHumanReport(result: ICheckTargetResult, opts?: IFormatOptions): string` — Renders an `ICheckTargetResult` into the same formatted CLI report (with optional ANSI color and OSC 8 terminal hyperlinks via `{ color: boolean }`).
- `run(argv: string[]): Promise<IRunOutput>` — Executes the CLI argument parser and returns `{ stdout, stderr, code }` without exiting the current Node.js process.
- TypeScript types: `IFormatOptions`, `IRunOutput`, `ICheckTargetOptions`, `ICheckTargetResult`, `ICheckStatus`, `ITsconfigInspection`, `IBrowserCoverageEntry`, `INextTargetBlocker`, `IBlockingFeatureSource`, `ITargetBottleneck`, `ITargetCaveat`, `ITargetSpec`, `ITargetsDataset`, `IDatasetResolution`, `IDatasetSources`, `TAnalysisMode`, `TDatasetSource`, and `TTargetName`.

## How do I call `analyzeTarget` and `formatHumanReport`?

Call `analyzeTarget()` with a directory (`cwd`) and optional threshold, Browserslist overrides, or dataset feed URL. Pass the returned `ICheckTargetResult` to `formatHumanReport()` when you also want human-readable output.

```ts
import { analyzeTarget, formatHumanReport } from '@ladamczyk/check-target';

const result = await analyzeTarget({
  cwd: process.cwd(),
  threshold: 95,
});

if (!result.skipped) {
  console.log('Suggested:', result.suggestedTarget);
  console.log('Syntax-only:', result.syntaxSafeTarget);
  console.log('Check status:', result.checkStatus.status, result.checkStatus.passed);
  console.log('Sources:', result.sources);
  console.log(formatHumanReport(result, { color: false }));
}
```

Running that script in a project with `browserslist` configured and `tsconfig.json` set to `ES2023`:

```bash
node ./scripts/check-ts-target.mjs
```

```text
Suggested: ES2024
Syntax-only: ES2024
Check status: lagging true
Sources: {
  bcd: 'https://github.com/mdn/browser-compat-data/releases/tag/v8.1.13',
  caniuse: 'https://caniuse.com/',
  browserslist: 'https://github.com/browserslist/browserslist',
  tsconfigTarget: 'https://www.typescriptlang.org/tsconfig/#target',
  targetsFeed: 'https://check-target.adamczyk.ovh/targets.json'
}
Suggested TypeScript target: ES2024 (threshold >= 95%, mode: config-relative, region: global)
...
```

Passing `{ color: false }` to `formatHumanReport` disables both ANSI escape codes and OSC 8 terminal hyperlinks, printing clean plain text suitable for logs or PR comments. Passing `{ color: true }` enables colors and OSC 8 hyperlinks even when `stdout` is not a TTY.

## What options does `ICheckTargetOptions` accept?

Every CLI flag has a corresponding property on `ICheckTargetOptions`, plus `cwd` and `url` for programmatic callers:

| Property    | Type      | Default                            | Description                                                                         |
| ----------- | --------- | ---------------------------------- | ----------------------------------------------------------------------------------- |
| `cwd`       | `string`  | `process.cwd()`                    | Directory containing `package.json`, `tsconfig.json`, and Browserslist config.      |
| `threshold` | `number`  | `95`                               | Minimum coverage percentage required (must satisfy `0 < threshold <= 100`).         |
| `query`     | `string`  | `undefined`                        | Browserslist query string overriding project config.                                |
| `config`    | `string`  | `undefined`                        | Path to a custom Browserslist config file.                                          |
| `env`       | `string`  | `undefined`                        | Browserslist environment section to evaluate.                                       |
| `region`    | `string`  | `'global'`                         | Region/country code for `caniuse-lite` coverage (for example `'PL'`, `'US'`).       |
| `stats`     | `string`  | `undefined`                        | Path to a custom `browserslist-stats.json` file.                                    |
| `global`    | `boolean` | `false`                            | Evaluate all `caniuse-lite` browsers against global (or regional) traffic.          |
| `check`     | `boolean` | `false`                            | Used by `run()` to map failed `checkStatus.passed` to exit code `1`.                |
| `strict`    | `boolean` | `false`                            | Marks `checkStatus.passed = false` when `tsconfig.json` lags behind the suggestion. |
| `json`      | `boolean` | `false`                            | Used by `run()` to emit JSON instead of the human report.                           |
| `refresh`   | `boolean` | `false`                            | Fetch the latest `targets.json` before evaluating.                                  |
| `url`       | `string`  | `CHECK_TARGET_URL` or default feed | Custom `targets.json` URL (overrides `CHECK_TARGET_URL`).                           |

Note that `analyzeTarget` always evaluates `tsconfig.json` and populates `result.checkStatus`, regardless of whether `check: true` is passed. Passing `strict: true` flips `result.checkStatus.passed` to `false` whenever `result.checkStatus.status === 'lagging'`.

## How do I invoke the CLI in-process with `run(argv)`?

Use `run(argv)` when you want CLI flag parsing, exit code calculation, and captured `stdout`/`stderr` inside a test suite or wrapper tool without spawning a child process:

```ts
import { run } from '@ladamczyk/check-target';

const { stdout, stderr, code } = await run(['./packages/web', '--json', '--check']);

if (code !== 0) {
  if (stderr) {
    console.error(stderr);
  } else {
    const report = JSON.parse(stdout);
    console.error(report.checkStatus.message);
  }
  process.exitCode = 1;
}
```

Running against a directory whose `browserslist` targets `ie 11` while `tsconfig.json` sets `"target": "ES2023"` returns `code: 1` with the full JSON payload in `stdout`:

```bash
node -e "import('@ladamczyk/check-target').then(async ({ run }) => console.log(await run(['--threshold', '150'])))"
```

```text
{
  stdout: '',
  stderr: 'check-target: Threshold must be between 0 and 100 (received 150).\n',
  code: 1
}
```

## What fields are in `ICheckTargetResult`?

`analyzeTarget()` (and `--json`) returns an `ICheckTargetResult` object with these top-level fields:

| Field                       | Type                         | Description                                                                                                                          |
| --------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `skipped`                   | `boolean`                    | `true` when no project `browserslist` and no explicit override flags were provided.                                                  |
| `suggestedTarget`           | `TTargetName \| null`        | Highest target (`ES5`–`ES2025`) meeting `threshold` for both syntax and APIs (`null` when skipped).                                  |
| `syntaxSafeTarget`          | `TTargetName \| null`        | Highest target meeting `threshold` for syntax features only (`null` when skipped).                                                   |
| `threshold`                 | `number`                     | Coverage threshold used for evaluation.                                                                                              |
| `mode`                      | `TAnalysisMode`              | `'config-relative' \| 'global' \| 'region' \| 'custom-stats' \| 'skipped'`.                                                          |
| `region`                    | `string`                     | Region code evaluated (default `'global'`).                                                                                          |
| `queryUsed`                 | `string \| null`             | Explicit query string, `'project config'`, or `null` outside `config-relative` mode.                                                 |
| `configCoveragePct`         | `number \| null`             | Total coverage of the Browserslist query in `region` (`config-relative` mode only).                                                  |
| `globalCoveragePct`         | `number \| null`             | Global traffic share of the evaluated browser list.                                                                                  |
| `targetCoverageInConfigPct` | `number \| null`             | Share of the Browserslist audience covered by `suggestedTarget` (`config-relative` mode only).                                       |
| `targetGlobalCoveragePct`   | `number \| null`             | Global traffic share covered by `suggestedTarget`.                                                                                   |
| `dataset`                   | `object`                     | `{ source, bcdVersion, generatedAt, ageDays, stale, refreshWarning? }`.                                                              |
| `sources`                   | `IDatasetSources`            | URLs for `bcd`, `caniuse`, `browserslist`, `tsconfigTarget`, and `targetsFeed`.                                                      |
| `targetEvidence`            | `ITargetBottleneck[]`        | Deduplicated bottleneck features defining `suggestedTarget` with MDN/spec URLs.                                                      |
| `caniuseAgeWarning`         | `string \| null`             | Non-null when `caniuse-lite` data appears older than 180 days.                                                                       |
| `tsconfig`                  | `ITsconfigInspection`        | Detected `tsconfig.json` `target`, `lib`, `noEmit`, `bundlers`, and `nodeEngine`.                                                    |
| `checkStatus`               | `ICheckStatus`               | `{ passed, status, message }` where `status` is `'ok' \| 'unsafe' \| 'lagging' \| 'no-tsconfig' \| 'no-browserslist'`.               |
| `excludedBrowsers`          | `IBrowserCoverageEntry[]`    | Browsers dropped under threshold allowance, sorted by descending `relativeCoveragePct`.                                              |
| `opaqueBrowsers`            | `IBrowserCoverageEntry[]`    | Subset of `excludedBrowsers` with `reason: 'opaque-engine'`.                                                                         |
| `nextTargetBlocker`         | `INextTargetBlocker \| null` | Details for the next higher target (`achievedPct`, `blockedBy`, `bottlenecks`, `blockingFeatures`), or `null` at `ES2025` / skipped. |
| `caveats`                   | `string[]`                   | Plain-text caveat strings ready for logs or custom formatters.                                                                       |
| `specCaveats`               | `ITargetCaveat[]`            | Structured `partial` and `unsupported` BCD caveats for `suggestedTarget`.                                                            |
| `supportedBrowsersRecord`   | `Record<string, string[]>`   | Supported versions grouped by `caniuse-lite` display name (for example `{ Chrome: ['158', '157'] }`).                                |
