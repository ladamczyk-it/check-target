import path from 'node:path';

import browserslist from 'browserslist';
import { agents } from 'caniuse-lite/dist/unpacker/agents';

import {
  appendBrowserCaveats,
  appendDatasetCaveats,
  appendProjectCaveats,
  collectBlockingFeatures,
  deduplicateBottlenecks,
  formatDatasetMeta,
  resolveSources,
} from './caveats.ts';
import { loadTargetsDataset } from './dataset.ts';
import { inspectProject } from './tsconfig-inspector.ts';
import { compareVersions } from './version.ts';

import type {
  IBrowserCoverageEntry,
  ICheckStatus,
  ICheckTargetOptions,
  ICheckTargetResult,
  IDatasetResolution,
  INextTargetBlocker,
  ITargetSpec,
  ITsconfigInspection,
  TAnalysisMode,
} from './types.ts';

const CANIUSE_STALE_DAYS = 180;
const MAPPED_BROWSER_IDS = new Set([
  'chrome',
  'and_chr',
  'edge',
  'firefox',
  'and_ff',
  'safari',
  'ios_saf',
  'opera',
  'op_mob',
  'samsung',
  'android',
  'ie',
]);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function getAllCaniuseBrowsers(): string[] {
  const list: string[] = [];
  for (const [id, agent] of Object.entries(agents)) {
    for (const ver of agent.versions) {
      if (ver) {
        list.push(`${id} ${ver}`);
      }
    }
  }
  return list;
}

function getCaniuseAgeWarning(): string | null {
  let latestSec = 0;
  for (const agent of Object.values(agents)) {
    for (const ts of Object.values(agent.release_date)) {
      if (typeof ts === 'number' && ts > latestSec) {
        latestSec = ts;
      }
    }
  }
  if (latestSec === 0) {
    return null;
  }
  const ageDays = Math.floor((Date.now() - latestSec * 1000) / (1000 * 60 * 60 * 24));
  if (ageDays > CANIUSE_STALE_DAYS) {
    return `caniuse-lite data appears ${ageDays} days old — run "npx update-browserslist-db" for current browser stats.`;
  }
  return null;
}

interface IPartitionResult {
  supported: string[];
  excluded: IBrowserCoverageEntry[];
  opaque: IBrowserCoverageEntry[];
  supportedPct: number;
  globalPct: number;
}

function splitEntry(entry: string): { id: string; version: string } {
  const spaceIdx = entry.indexOf(' ');
  if (spaceIdx === -1) {
    return { id: entry, version: '' };
  }
  return { id: entry.slice(0, spaceIdx), version: entry.slice(spaceIdx + 1) };
}

function classifyBrowserEntry(params: {
  entry: string;
  mins: Record<string, string>;
  totalCoveragePct: number;
  coverageArg: string | undefined;
  isConfigRelative: boolean;
}): { supported: boolean; excludedItem?: IBrowserCoverageEntry; opaque: boolean } {
  const { entry, mins, totalCoveragePct, coverageArg, isConfigRelative } = params;
  const { id, version } = splitEntry(entry);
  const name = agents[id]?.browser ?? id;
  const minVer = mins[id];
  const cov = browserslist.coverage([entry], coverageArg);
  const relCov = isConfigRelative && totalCoveragePct > 0 ? (cov / totalCoveragePct) * 100 : cov;

  if (minVer === undefined) {
    const opaque = !(id in agents) || !MAPPED_BROWSER_IDS.has(id);
    return {
      supported: false,
      opaque,
      excludedItem: {
        id,
        name,
        version,
        coveragePct: round2(cov),
        relativeCoveragePct: round2(relCov),
        supported: false,
        reason: opaque ? 'opaque-engine' : 'unsupported-syntax',
      },
    };
  }

  const cmp = compareVersions(version, minVer);
  if (cmp !== null && cmp >= 0) {
    return { supported: true, opaque: false };
  }

  return {
    supported: false,
    opaque: false,
    excludedItem: {
      id,
      name,
      version,
      coveragePct: round2(cov),
      relativeCoveragePct: round2(relCov),
      supported: false,
      reason: 'version-too-low',
    },
  };
}

function evaluateSpec(
  spec: ITargetSpec,
  browsers: string[],
  totalCoveragePct: number,
  coverageArg: string | undefined,
  useSyntaxOnly: boolean,
  isConfigRelative: boolean
): IPartitionResult {
  const mins = useSyntaxOnly ? spec.syntaxMinVersions : spec.minVersions;
  const supported: string[] = [];
  const excluded: IBrowserCoverageEntry[] = [];
  const opaque: IBrowserCoverageEntry[] = [];

  for (const entry of browsers) {
    const outcome = classifyBrowserEntry({
      entry,
      mins,
      totalCoveragePct,
      coverageArg,
      isConfigRelative,
    });
    if (outcome.supported) {
      supported.push(entry);
    } else if (outcome.excludedItem) {
      excluded.push(outcome.excludedItem);
      if (outcome.opaque) {
        opaque.push(outcome.excludedItem);
      }
    }
  }

  const rawSupportedCov = browserslist.coverage(supported, coverageArg);
  const supportedPct =
    isConfigRelative && totalCoveragePct > 0
      ? (rawSupportedCov / totalCoveragePct) * 100
      : rawSupportedCov;
  const globalPct = browserslist.coverage(supported);

  excluded.sort((a, b) => b.relativeCoveragePct - a.relativeCoveragePct);
  opaque.sort((a, b) => b.relativeCoveragePct - a.relativeCoveragePct);

  return { supported, excluded, opaque, supportedPct, globalPct };
}

function buildSupportedRecord(entries: string[]): Record<string, string[]> {
  const record: Record<string, string[]> = {};
  for (const entry of entries) {
    const { id, version } = splitEntry(entry);
    const properName = agents[id]?.browser ?? id;
    const bucket = record[properName] ?? [];
    bucket.push(version);
    record[properName] = bucket;
  }
  return record;
}

function evaluateTsconfigCheck(
  tsconfig: ITsconfigInspection,
  suggestedSpec: ITargetSpec,
  strict: boolean
): ICheckStatus {
  if (!tsconfig.found) {
    return {
      passed: true,
      status: 'no-tsconfig',
      message: 'No tsconfig.json found in target directory.',
    };
  }

  const effectiveRank = Math.max(tsconfig.currentTargetRank ?? 0, tsconfig.highestLibRank ?? 0);
  if (effectiveRank === 0) {
    return {
      passed: true,
      status: 'ok',
      message: `tsconfig.json omits target/lib (defaults to ES5); safe for ${suggestedSpec.target}.`,
    };
  }

  const label = tsconfig.currentTarget ?? `lib ES${tsconfig.highestLibRank}`;
  if (effectiveRank > suggestedSpec.rank) {
    return {
      passed: false,
      status: 'unsafe',
      message: `tsconfig.json (${label}) exceeds suggested ${suggestedSpec.target} — browsers below threshold may lack support.`,
    };
  }

  if (effectiveRank < suggestedSpec.rank) {
    return {
      passed: !strict,
      status: 'lagging',
      message: `tsconfig.json (${label}) is conservative; you can safely upgrade to ${suggestedSpec.target}.`,
    };
  }

  return {
    passed: true,
    status: 'ok',
    message: `tsconfig.json matches suggested target ${suggestedSpec.target}.`,
  };
}

function resolveMode(
  options: ICheckTargetOptions,
  hasConfig: boolean,
  region: string
): TAnalysisMode {
  if (options.stats) {
    return 'custom-stats';
  }
  if (options.global) {
    return 'global';
  }
  if (hasConfig) {
    return 'config-relative';
  }
  if (region.toLowerCase() !== 'global') {
    return 'region';
  }
  return 'global';
}

function resolveCoverageArg(options: ICheckTargetOptions, region: string): string | undefined {
  if (options.stats) {
    return options.stats;
  }
  if (region.toLowerCase() === 'global') {
    return undefined;
  }
  return region;
}

function selectTargets(params: {
  orderedSpecs: ITargetSpec[];
  browsers: string[];
  totalCoverageInMode: number;
  coverageArg: string | undefined;
  isConfigRelative: boolean;
  threshold: number;
}): {
  suggestedSpec: ITargetSpec;
  suggestedEval: IPartitionResult;
  syntaxSpec: ITargetSpec;
  nextTargetBlocker: INextTargetBlocker | null;
} {
  const { orderedSpecs, browsers, totalCoverageInMode, coverageArg, isConfigRelative, threshold } =
    params;
  const fallbackSpec = orderedSpecs[orderedSpecs.length - 1];
  if (!fallbackSpec) {
    throw new Error('Targets dataset contains no target definitions.');
  }

  let suggestedSpec = fallbackSpec;
  let suggestedEval = evaluateSpec(
    fallbackSpec,
    browsers,
    totalCoverageInMode,
    coverageArg,
    false,
    isConfigRelative
  );
  let suggestedIdx = orderedSpecs.length - 1;

  for (let i = 0; i < orderedSpecs.length; i += 1) {
    const spec = orderedSpecs[i]!;
    const result = evaluateSpec(
      spec,
      browsers,
      totalCoverageInMode,
      coverageArg,
      false,
      isConfigRelative
    );
    if (result.supportedPct >= threshold) {
      suggestedSpec = spec;
      suggestedEval = result;
      suggestedIdx = i;
      break;
    }
  }

  let syntaxSpec = fallbackSpec;
  for (const spec of orderedSpecs) {
    const synResult = evaluateSpec(
      spec,
      browsers,
      totalCoverageInMode,
      coverageArg,
      true,
      isConfigRelative
    );
    if (synResult.supportedPct >= threshold) {
      syntaxSpec = spec;
      break;
    }
  }

  let nextTargetBlocker: INextTargetBlocker | null = null;
  if (suggestedIdx > 0) {
    const nextSpec = orderedSpecs[suggestedIdx - 1]!;
    const nextEval = evaluateSpec(
      nextSpec,
      browsers,
      totalCoverageInMode,
      coverageArg,
      false,
      isConfigRelative
    );
    nextTargetBlocker = {
      target: nextSpec.target,
      achievedPct: round2(nextEval.supportedPct),
      blockedBy: nextEval.excluded,
      bottlenecks: nextSpec.bottlenecks,
      blockingFeatures: collectBlockingFeatures(nextSpec, nextEval.excluded),
    };
  }

  return { suggestedSpec, suggestedEval, syntaxSpec, nextTargetBlocker };
}

function buildSkippedResult(params: {
  threshold: number;
  region: string;
  datasetRes: IDatasetResolution;
  caniuseAgeWarning: string | null;
  tsconfig: ITsconfigInspection;
}): ICheckTargetResult {
  const { threshold, region, datasetRes, caniuseAgeWarning, tsconfig } = params;
  const message =
    'Skipped: no browserslist config found (checks apply only to UI projects with browserslist configured).';
  const caveats = [
    'No browserslist configuration found; pass --query, --config, --global, --region, or --stats to run without a project browserslist.',
  ];
  appendDatasetCaveats(caveats, datasetRes, caniuseAgeWarning);

  return {
    skipped: true,
    suggestedTarget: null,
    syntaxSafeTarget: null,
    threshold,
    mode: 'skipped',
    region,
    queryUsed: null,
    configCoveragePct: null,
    globalCoveragePct: null,
    targetCoverageInConfigPct: null,
    targetGlobalCoveragePct: null,
    dataset: formatDatasetMeta(datasetRes),
    sources: resolveSources(datasetRes),
    targetEvidence: [],
    caniuseAgeWarning,
    tsconfig,
    checkStatus: {
      passed: true,
      status: 'no-browserslist',
      message,
    },
    excludedBrowsers: [],
    opaqueBrowsers: [],
    nextTargetBlocker: null,
    caveats,
    specCaveats: [],
    supportedBrowsersRecord: {},
  };
}

export async function analyzeTarget(
  options: ICheckTargetOptions = {}
): Promise<ICheckTargetResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const threshold = options.threshold ?? 95;
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 100) {
    throw new Error(`Threshold must be between 0 and 100 (received ${String(options.threshold)}).`);
  }

  const datasetRes = await loadTargetsDataset({
    ...(options.refresh !== undefined ? { refresh: options.refresh } : {}),
    ...(options.url !== undefined ? { url: options.url } : {}),
  });

  const tsconfig = inspectProject(cwd);
  const region = options.region ?? 'global';
  const hasProjectConfig = Boolean(browserslist.findConfig(cwd) ?? process.env.BROWSERSLIST);
  const hasExplicitInput = Boolean(
    options.config ??
    options.query ??
    options.global ??
    options.stats ??
    region.toLowerCase() !== 'global'
  );
  const caniuseAgeWarning = getCaniuseAgeWarning();

  if (!hasProjectConfig && !hasExplicitInput) {
    return buildSkippedResult({ threshold, region, datasetRes, caniuseAgeWarning, tsconfig });
  }

  const hasConfig = Boolean(options.config ?? options.query ?? hasProjectConfig);
  const coverageArg = resolveCoverageArg(options, region);
  const mode = resolveMode(options, hasConfig, region);
  const isConfigRelative = mode === 'config-relative';

  const blOpts: browserslist.Options = {
    path: cwd,
    ...(options.config !== undefined ? { config: options.config } : {}),
    ...(options.env !== undefined ? { env: options.env } : {}),
    ...(options.stats !== undefined ? { stats: options.stats } : {}),
  };

  const browsers = isConfigRelative
    ? browserslist(options.query ?? null, blOpts)
    : getAllCaniuseBrowsers();
  const queryUsed = isConfigRelative ? (options.query ?? 'project config') : null;
  const totalCoverageInMode = browserslist.coverage(browsers, coverageArg);
  const globalCoverageOfList = browserslist.coverage(browsers);

  const orderedSpecs = [...datasetRes.dataset.targets].sort((a, b) => b.rank - a.rank);
  const { suggestedSpec, suggestedEval, syntaxSpec, nextTargetBlocker } = selectTargets({
    orderedSpecs,
    browsers,
    totalCoverageInMode,
    coverageArg,
    isConfigRelative,
    threshold,
  });

  const checkStatus = evaluateTsconfigCheck(tsconfig, suggestedSpec, Boolean(options.strict));
  const caveats: string[] = [];
  appendProjectCaveats(caveats, suggestedSpec, syntaxSpec, tsconfig);
  appendBrowserCaveats({
    caveats,
    suggestedSpec,
    excludedBrowsers: suggestedEval.excluded,
    opaqueBrowsers: suggestedEval.opaque,
    nextTargetBlocker,
  });
  appendDatasetCaveats(caveats, datasetRes, caniuseAgeWarning);

  return {
    skipped: false,
    suggestedTarget: suggestedSpec.target,
    syntaxSafeTarget: syntaxSpec.target,
    threshold,
    mode,
    region,
    queryUsed,
    configCoveragePct: isConfigRelative ? round2(totalCoverageInMode) : null,
    globalCoveragePct: round2(globalCoverageOfList),
    targetCoverageInConfigPct: isConfigRelative ? round2(suggestedEval.supportedPct) : null,
    targetGlobalCoveragePct: round2(suggestedEval.globalPct),
    dataset: formatDatasetMeta(datasetRes),
    sources: resolveSources(datasetRes),
    targetEvidence: deduplicateBottlenecks(suggestedSpec.bottlenecks),
    caniuseAgeWarning,
    tsconfig,
    checkStatus,
    excludedBrowsers: suggestedEval.excluded,
    opaqueBrowsers: suggestedEval.opaque,
    nextTargetBlocker,
    caveats,
    specCaveats: suggestedSpec.caveats,
    supportedBrowsersRecord: buildSupportedRecord(suggestedEval.supported),
  };
}
