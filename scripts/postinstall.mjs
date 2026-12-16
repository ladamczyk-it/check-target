#!/usr/bin/env node

import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_URL = 'https://check-target.adamczyk.ovh/targets.json';
const TIMEOUT_MS = 4000;

function getCachePath() {
  const base = process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
  return path.join(base, 'check-target', 'targets.json');
}

function getPackageTargetsPath() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(scriptDir, '..', 'lib', 'targets.json');
}

function isValidDataset(data) {
  return (
    Boolean(data) &&
    typeof data === 'object' &&
    data.schemaVersion === 1 &&
    Array.isArray(data.targets) &&
    data.targets.length > 0
  );
}

async function run() {
  if (process.env.CHECK_TARGET_SKIP_POSTINSTALL === '1') return;

  const url = process.env.CHECK_TARGET_URL || DEFAULT_URL;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const text = await res.text();
    const parsed = JSON.parse(text);
    if (!isValidDataset(parsed)) {
      throw new Error('Invalid targets dataset schema');
    }

    const pkgPath = getPackageTargetsPath();
    try {
      mkdirSync(path.dirname(pkgPath), { recursive: true });
      writeFileSync(pkgPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
      return;
    } catch {
      const cachePath = getCachePath();
      mkdirSync(path.dirname(cachePath), { recursive: true });
      writeFileSync(cachePath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(
      `[check-target] postinstall: skipped remote targets sync from ${url} (${msg}); bundled fallback will be used.\n`
    );
  }
}

run();
