# @ladamczyk/check-target

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/check-target/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fcheck-target%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fcheck-target?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fcheck-target?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fcheck-target?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fcheck-target?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/check-target?label=Homepage&color=orange&style=plastic)](https://check-target.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fcheck-target%2Frefs%2Fheads%2Fmain%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

Suggest the latest safe TypeScript `compilerOptions.target` for your project's supported browsers based on Browserslist coverage, a configurable threshold (default `95%`), and MDN `browser-compat-data` caveats.

## Features

- **Threshold-based target selection:** Resolves the highest `ES5` / `ES2015`–`ES2025` target covering ≥ `--threshold`% of your Browserslist audience (or global/regional traffic when requested).
- **UI-project guard:** Skips cleanly (`exit 0`) when no `browserslist` config is present, unless `--query`, `--config`, `--global`, `--region`, or `--stats` is explicitly passed.
- **Project & bundler context:** Inspects `tsconfig.json` (`target`, `lib`, `noEmit`, JSONC, relative `extends`) and `package.json` (`engines.node`, Vite/esbuild/Rolldown/SWC/Webpack/Rspack).
- **Caveats & source links:** Explains syntax vs. runtime API (`lib`/polyfill) gaps, dropped tail browsers (with `caniuse-lite` display names), opaque engines, next-target blockers, and links directly to MDN / TC39 / WebKit / BCD sources (with OSC 8 terminal hyperlinks in interactive TTYs).
- **CI-updated source of truth:** `postinstall` syncs `https://check-target.adamczyk.ovh/targets.json` (built from latest `@mdn/browser-compat-data`), with a bundled `lib/targets.fallback.json` for offline or `--ignore-scripts` installs.

## Usage

```bash
npx -y @ladamczyk/check-target
npx -y @ladamczyk/check-target --check
npx -y @ladamczyk/check-target --threshold 98 --json
npx -y @ladamczyk/check-target --query "defaults, not < 1%, not ios_saf > 0"
npx -y @ladamczyk/check-target --global --region PL
npx -y @ladamczyk/check-target --refresh
```

## JavaScript API

```ts
import { analyzeTarget, formatHumanReport, run } from '@ladamczyk/check-target';

const result = await analyzeTarget({ cwd: process.cwd(), threshold: 95 });
console.log(result.suggestedTarget, result.checkStatus);
```

See the full documentation at [check-target.adamczyk.ovh/docs](https://check-target.adamczyk.ovh/docs/).
