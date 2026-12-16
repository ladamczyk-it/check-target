export type TTargetName =
  | 'ES5'
  | 'ES2015'
  | 'ES2016'
  | 'ES2017'
  | 'ES2018'
  | 'ES2019'
  | 'ES2020'
  | 'ES2021'
  | 'ES2022'
  | 'ES2023'
  | 'ES2024'
  | 'ES2025';

export interface IDatasetSources {
  bcd: string;
  caniuse: string;
  browserslist: string;
  tsconfigTarget: string;
  targetsFeed?: string;
}

export interface ITargetBottleneck {
  feature: string;
  kind: 'syntax' | 'api';
  agent: string;
  version: string;
  bcdPath?: string;
  mdnUrl?: string;
  specUrl?: string;
}

export interface ITargetCaveat {
  feature: string;
  kind: 'syntax' | 'api';
  agent: string;
  status: 'partial' | 'unsupported';
  version?: string;
  note?: string;
  bcdPath?: string;
  sourceUrl?: string;
  mdnUrl?: string;
  specUrl?: string;
}

export interface ITargetSpec {
  target: TTargetName;
  rank: number;
  syntaxMinVersions: Record<string, string>;
  minVersions: Record<string, string>;
  bottlenecks: ITargetBottleneck[];
  caveats: ITargetCaveat[];
}

export interface ITargetsDataset {
  schemaVersion: 1;
  generatedAt: string;
  bcdVersion: string;
  source: string;
  sources?: IDatasetSources;
  targets: ITargetSpec[];
}

export type TDatasetSource = 'downloaded' | 'cache' | 'fallback' | 'refreshed';

export interface IDatasetResolution {
  dataset: ITargetsDataset;
  source: TDatasetSource;
  path: string;
  feedUrl: string;
  ageDays: number;
  stale: boolean;
  refreshWarning?: string;
}

export type TAnalysisMode = 'config-relative' | 'global' | 'region' | 'custom-stats' | 'skipped';

export interface ICheckTargetOptions {
  cwd?: string;
  threshold?: number;
  query?: string;
  config?: string;
  env?: string;
  region?: string;
  stats?: string;
  global?: boolean;
  check?: boolean;
  strict?: boolean;
  json?: boolean;
  refresh?: boolean;
  url?: string;
}

export interface IBrowserCoverageEntry {
  id: string;
  name: string;
  version: string;
  coveragePct: number;
  relativeCoveragePct: number;
  supported: boolean;
  reason?: 'version-too-low' | 'opaque-engine' | 'unsupported-syntax';
}

export interface ITsconfigInspection {
  found: boolean;
  path?: string;
  currentTarget?: string;
  currentTargetRank?: number;
  currentLibTargets: string[];
  highestLibRank?: number;
  noEmit?: boolean;
  bundlers: string[];
  nodeEngine?: string;
}

export interface IBlockingFeatureSource {
  feature: string;
  agent: string;
  reason: 'unsupported-syntax' | 'version-too-low';
  bcdPath?: string;
  sourceUrl?: string;
  mdnUrl?: string;
  specUrl?: string;
}

export interface INextTargetBlocker {
  target: TTargetName;
  achievedPct: number;
  blockedBy: IBrowserCoverageEntry[];
  bottlenecks: ITargetBottleneck[];
  blockingFeatures: IBlockingFeatureSource[];
}

export interface ICheckStatus {
  passed: boolean;
  status: 'ok' | 'unsafe' | 'lagging' | 'no-tsconfig' | 'no-browserslist';
  message: string;
}

export interface ICheckTargetResult {
  skipped: boolean;
  suggestedTarget: TTargetName | null;
  syntaxSafeTarget: TTargetName | null;
  threshold: number;
  mode: TAnalysisMode;
  region: string;
  queryUsed: string | null;
  configCoveragePct: number | null;
  globalCoveragePct: number | null;
  targetCoverageInConfigPct: number | null;
  targetGlobalCoveragePct: number | null;
  dataset: {
    source: TDatasetSource;
    bcdVersion: string;
    generatedAt: string;
    ageDays: number;
    stale: boolean;
    refreshWarning?: string;
  };
  sources: IDatasetSources;
  targetEvidence: ITargetBottleneck[];
  caniuseAgeWarning: string | null;
  tsconfig: ITsconfigInspection;
  checkStatus: ICheckStatus;
  excludedBrowsers: IBrowserCoverageEntry[];
  opaqueBrowsers: IBrowserCoverageEntry[];
  nextTargetBlocker: INextTargetBlocker | null;
  caveats: string[];
  specCaveats: ITargetCaveat[];
  supportedBrowsersRecord: Record<string, string[]>;
}
