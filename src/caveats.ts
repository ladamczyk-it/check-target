import { agents } from 'caniuse-lite/dist/unpacker/agents';

import { compareVersions } from './version.ts';

import type {
  IBlockingFeatureSource,
  IBrowserCoverageEntry,
  ICheckTargetResult,
  IDatasetResolution,
  IDatasetSources,
  INextTargetBlocker,
  ITargetBottleneck,
  ITargetSpec,
  ITsconfigInspection,
} from './types.ts';

function formatPartialCaveat(targetName: string, c: ITargetSpec['caveats'][number]): string {
  const browserLabel = agents[c.agent]?.browser ?? c.agent;
  const verSuffix = c.version ? ` ${c.version}` : '';
  const cleanNote = c.note?.endsWith('.') ? c.note.slice(0, -1) : c.note;
  const noteSuffix = cleanNote ? ` — ${cleanNote}` : '';
  const urlSuffix = c.sourceUrl ? ` (${c.sourceUrl})` : '';
  return `${targetName} partial support: ${c.feature} in ${browserLabel}${verSuffix}${noteSuffix}${urlSuffix}.`;
}

export function formatBlockedBySummary(blockedBy: IBrowserCoverageEntry[]): string {
  const summary = blockedBy
    .slice(0, 4)
    .map((b) => `${b.name} ${b.version} (${b.relativeCoveragePct.toFixed(2)}%)`)
    .join(', ');
  return summary || 'engine gaps';
}

function formatBlockerCaveat(nextTargetBlocker: INextTargetBlocker): string {
  const blockerText = formatBlockedBySummary(nextTargetBlocker.blockedBy);
  const [primaryFeat] = nextTargetBlocker.blockingFeatures;
  if (!primaryFeat) {
    return `Next target ${nextTargetBlocker.target} reached ${nextTargetBlocker.achievedPct.toFixed(2)}% (blocked by: ${blockerText}).`;
  }
  const refUrl = primaryFeat.sourceUrl ?? primaryFeat.mdnUrl ?? primaryFeat.specUrl;
  const refSuffix = refUrl ? ` — ${refUrl}` : '';
  return `Next target ${nextTargetBlocker.target} reached ${nextTargetBlocker.achievedPct.toFixed(2)}% (blocked by: ${blockerText}; key feature: ${primaryFeat.feature}${refSuffix}).`;
}

export function appendProjectCaveats(
  caveats: string[],
  suggestedSpec: ITargetSpec,
  syntaxSpec: ITargetSpec,
  tsconfig: ITsconfigInspection
): void {
  caveats.push(
    `TypeScript "target" (${suggestedSpec.target}) only downlevels syntax; built-in APIs require matching "lib" plus runtime support or polyfills.`
  );

  if (tsconfig.found && tsconfig.noEmit && tsconfig.bundlers.length > 0) {
    caveats.push(
      `tsconfig.json sets "noEmit": true with ${tsconfig.bundlers.join(', ')} — your bundler controls emitted JS syntax, while tsconfig target/lib gates typechecking.`
    );
  }

  if (tsconfig.nodeEngine) {
    const minNode = suggestedSpec.minVersions.nodejs;
    const nodeVer = tsconfig.nodeEngine.replace(/^[^\d]*/, '');
    if (minNode && compareVersions(nodeVer, minNode) === -1) {
      caveats.push(
        `package.json engines.node (${tsconfig.nodeEngine}) is below ${suggestedSpec.target}'s Node.js baseline (${minNode}+) — verify SSR/server runtime.`
      );
    } else {
      caveats.push(
        `package.json specifies engines.node "${tsconfig.nodeEngine}" — browser thresholds do not validate server-only Node APIs.`
      );
    }
  }

  if (syntaxSpec.rank > suggestedSpec.rank) {
    caveats.push(
      `Syntax-only target reaches ${syntaxSpec.target} at this threshold, while built-in APIs limit full support to ${suggestedSpec.target}.`
    );
  }
}

export function appendBrowserCaveats(params: {
  caveats: string[];
  suggestedSpec: ITargetSpec;
  excludedBrowsers: IBrowserCoverageEntry[];
  opaqueBrowsers: IBrowserCoverageEntry[];
  nextTargetBlocker: INextTargetBlocker | null;
}): void {
  const { caveats, suggestedSpec, excludedBrowsers, opaqueBrowsers, nextTargetBlocker } = params;

  if (excludedBrowsers.length > 0) {
    const summary = excludedBrowsers
      .slice(0, 5)
      .map((b) => `${b.name} ${b.version} (${b.relativeCoveragePct.toFixed(2)}%)`)
      .join(', ');
    const more = excludedBrowsers.length > 5 ? ` +${excludedBrowsers.length - 5} more` : '';
    caveats.push(`Dropped under threshold allowance: ${summary}${more}.`);
  }

  if (opaqueBrowsers.length > 0) {
    const names = [...new Set(opaqueBrowsers.map((b) => b.name))].join(', ');
    caveats.push(
      `Opaque/unmapped engines (${names}) cannot be verified in MDN BCD and are counted conservatively as unsupported.`
    );
  }

  if (nextTargetBlocker) {
    caveats.push(formatBlockerCaveat(nextTargetBlocker));
  }

  for (const c of suggestedSpec.caveats) {
    if (c.status === 'partial') {
      caveats.push(formatPartialCaveat(suggestedSpec.target, c));
    }
  }
}

export function appendDatasetCaveats(
  caveats: string[],
  datasetRes: IDatasetResolution,
  caniuseAgeWarning: string | null
): void {
  if (datasetRes.refreshWarning) {
    caveats.push(datasetRes.refreshWarning);
  }
  if (datasetRes.source === 'fallback') {
    caveats.push(
      `Using bundled fallback targets snapshot (BCD ${datasetRes.dataset.bcdVersion}); run with --refresh to sync latest.`
    );
  }
  if (datasetRes.stale) {
    caveats.push(
      `Targets dataset is ${datasetRes.ageDays} days old — run "check-target --refresh".`
    );
  }
  if (caniuseAgeWarning) {
    caveats.push(caniuseAgeWarning);
  }
}

function toBlockingFeature(
  item: {
    feature: string;
    agent: string;
    bcdPath?: string;
    sourceUrl?: string;
    mdnUrl?: string;
    specUrl?: string;
  },
  reason: IBlockingFeatureSource['reason']
): IBlockingFeatureSource {
  return {
    feature: item.feature,
    agent: item.agent,
    reason,
    ...(item.bcdPath ? { bcdPath: item.bcdPath } : {}),
    ...(item.sourceUrl ? { sourceUrl: item.sourceUrl } : {}),
    ...(item.mdnUrl ? { mdnUrl: item.mdnUrl } : {}),
    ...(item.specUrl ? { specUrl: item.specUrl } : {}),
  };
}

function addUnsupportedFeatures(
  nextSpec: ITargetSpec,
  agentId: string,
  seen: Set<string>,
  out: IBlockingFeatureSource[]
): void {
  for (const c of nextSpec.caveats) {
    if (c.agent !== agentId || c.status !== 'unsupported') {
      continue;
    }
    const key = `${c.feature}:${c.agent}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(toBlockingFeature(c, 'unsupported-syntax'));
    }
  }
}

export function collectBlockingFeatures(
  nextSpec: ITargetSpec,
  blockedBy: IBrowserCoverageEntry[]
): IBlockingFeatureSource[] {
  const seen = new Set<string>();
  const features: IBlockingFeatureSource[] = [];

  for (const entry of blockedBy) {
    if (entry.reason === 'unsupported-syntax') {
      addUnsupportedFeatures(nextSpec, entry.id, seen, features);
      continue;
    }
    if (entry.reason === 'version-too-low') {
      const match = nextSpec.bottlenecks.find((b) => b.agent === entry.id);
      if (match && !seen.has(`${match.feature}:${match.agent}`)) {
        seen.add(`${match.feature}:${match.agent}`);
        features.push(toBlockingFeature(match, 'version-too-low'));
      }
    }
  }

  return features;
}

export function deduplicateBottlenecks(bottlenecks: ITargetBottleneck[]): ITargetBottleneck[] {
  const seen = new Set<string>();
  const out: ITargetBottleneck[] = [];
  for (const item of bottlenecks) {
    if (!seen.has(item.feature)) {
      seen.add(item.feature);
      out.push(item);
    }
  }
  return out;
}

export function resolveSources(datasetRes: IDatasetResolution): IDatasetSources {
  const base = datasetRes.dataset.sources;
  return {
    bcd:
      base?.bcd ??
      `https://github.com/mdn/browser-compat-data/releases/tag/v${datasetRes.dataset.bcdVersion}`,
    caniuse: base?.caniuse ?? 'https://caniuse.com/',
    browserslist: base?.browserslist ?? 'https://github.com/browserslist/browserslist',
    tsconfigTarget: base?.tsconfigTarget ?? 'https://www.typescriptlang.org/tsconfig/#target',
    targetsFeed: datasetRes.feedUrl,
  };
}

export function formatDatasetMeta(datasetRes: IDatasetResolution): ICheckTargetResult['dataset'] {
  return {
    source: datasetRes.source,
    bcdVersion: datasetRes.dataset.bcdVersion,
    generatedAt: datasetRes.dataset.generatedAt,
    ageDays: datasetRes.ageDays,
    stale: datasetRes.stale,
    ...(datasetRes.refreshWarning ? { refreshWarning: datasetRes.refreshWarning } : {}),
  };
}
