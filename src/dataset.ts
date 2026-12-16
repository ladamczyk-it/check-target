import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IDatasetResolution, ITargetsDataset, TDatasetSource } from './types.ts';

const DEFAULT_TARGETS_URL = 'https://check-target.adamczyk.ovh/targets.json';
const FETCH_TIMEOUT_MS = 4000;
const STALE_AFTER_DAYS = 30;

function getPackageRoot(): string {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(currentDir, '..');
}

function getCacheTargetsPath(): string {
  const base = process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), '.cache');
  return path.join(base, 'check-target', 'targets.json');
}

function isValidTargetsDataset(data: unknown): data is ITargetsDataset {
  if (!data || typeof data !== 'object') {
    return false;
  }
  const candidate = data as Partial<ITargetsDataset>;
  return (
    candidate.schemaVersion === 1 &&
    typeof candidate.generatedAt === 'string' &&
    typeof candidate.bcdVersion === 'string' &&
    Array.isArray(candidate.targets) &&
    candidate.targets.length > 0
  );
}

function readJsonIfValid(filePath: string): ITargetsDataset | null {
  if (!existsSync(filePath)) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
    return isValidTargetsDataset(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeTargetsBestEffort(
  dataset: ITargetsDataset,
  packageRoot: string
): { path: string; source: TDatasetSource } {
  const serialized = `${JSON.stringify(dataset, null, 2)}\n`;
  const pkgPath = path.join(packageRoot, 'lib', 'targets.json');
  try {
    mkdirSync(path.dirname(pkgPath), { recursive: true });
    writeFileSync(pkgPath, serialized, 'utf8');
    return { path: pkgPath, source: 'refreshed' };
  } catch {
    const cachePath = getCacheTargetsPath();
    mkdirSync(path.dirname(cachePath), { recursive: true });
    writeFileSync(cachePath, serialized, 'utf8');
    return { path: cachePath, source: 'refreshed' };
  }
}

function computeAge(generatedAt: string): { ageDays: number; stale: boolean } {
  const timestamp = Date.parse(generatedAt);
  if (Number.isNaN(timestamp)) {
    return { ageDays: 0, stale: false };
  }
  const ageDays = Math.max(0, Math.floor((Date.now() - timestamp) / (1000 * 60 * 60 * 24)));
  return { ageDays, stale: ageDays > STALE_AFTER_DAYS };
}

async function fetchRemoteDataset(url: string): Promise<ITargetsDataset> {
  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const parsed: unknown = await response.json();
  if (!isValidTargetsDataset(parsed)) {
    throw new Error('Invalid targets dataset schema');
  }
  return parsed;
}

export async function loadTargetsDataset(options?: {
  refresh?: boolean;
  url?: string;
  packageRoot?: string;
}): Promise<IDatasetResolution> {
  const packageRoot = options?.packageRoot ?? getPackageRoot();
  const url = options?.url ?? process.env.CHECK_TARGET_URL ?? DEFAULT_TARGETS_URL;
  let refreshWarning: string | undefined;

  if (options?.refresh) {
    try {
      const parsed = await fetchRemoteDataset(url);
      const saved = writeTargetsBestEffort(parsed, packageRoot);
      const { ageDays, stale } = computeAge(parsed.generatedAt);
      return {
        dataset: parsed,
        source: saved.source,
        path: saved.path,
        feedUrl: url,
        ageDays,
        stale,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      refreshWarning = `Failed to refresh targets from ${url} (${msg}); using cached/fallback dataset.`;
    }
  }

  const candidates: { filePath: string; source: TDatasetSource }[] = [
    { filePath: path.join(packageRoot, 'lib', 'targets.json'), source: 'downloaded' },
    { filePath: getCacheTargetsPath(), source: 'cache' },
    { filePath: path.join(packageRoot, 'lib', 'targets.fallback.json'), source: 'fallback' },
    { filePath: path.join(packageRoot, 'website', 'static', 'targets.json'), source: 'fallback' },
  ];

  for (const candidate of candidates) {
    const dataset = readJsonIfValid(candidate.filePath);
    if (dataset) {
      const { ageDays, stale } = computeAge(dataset.generatedAt);
      return {
        dataset,
        source: candidate.source,
        path: candidate.filePath,
        feedUrl: url,
        ageDays,
        stale,
        ...(refreshWarning ? { refreshWarning } : {}),
      };
    }
  }

  throw new Error(
    'No valid targets.json dataset found. Run "npm run build:targets" or pass --refresh with network access.'
  );
}
