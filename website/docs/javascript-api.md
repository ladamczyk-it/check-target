---
sidebar_label: 'JavaScript API'
sidebar_position: 4
title: 'JavaScript & TypeScript API'
description: 'Programmatic exports from @ladamczyk/check-target: analyzeTarget, formatHumanReport, run, and TypeScript types.'
---

# JavaScript API

`@ladamczyk/check-target` exports typed ESM entrypoints for build scripts, custom quality gates, and CI tooling.

```ts
import { analyzeTarget, formatHumanReport, run } from '@ladamczyk/check-target';

const result = await analyzeTarget({
  cwd: process.cwd(),
  threshold: 95,
});

if (!result.skipped) {
  console.log(result.suggestedTarget); // e.g. 'ES2024'
  console.log(result.supportedBrowsersRecord);
  console.log(result.sources);
  console.log(formatHumanReport(result, { color: false }));
}
```

## Exports

- `analyzeTarget(options?: ICheckTargetOptions): Promise<ICheckTargetResult>`
- `formatHumanReport(result: ICheckTargetResult, opts?: IFormatOptions): string`
- `run(argv: string[]): Promise<IRunOutput>`
- Full TypeScript interfaces (`ICheckTargetOptions`, `ICheckTargetResult`, `IDatasetSources`, `INextTargetBlocker`, `ITargetCaveat`, `ITsconfigInspection`, `TTargetName`, etc.).
