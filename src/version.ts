function parseVersionParts(raw: string): number[] | null {
  const firstRange = raw.split('-')[0] ?? raw;
  const cleaned = firstRange.replace(/^[^\d]+/, '');
  if (!cleaned) {
    return null;
  }

  const parts = cleaned.split('.').map((segment) => {
    const match = /^\d+/.exec(segment);
    return match ? Number(match[0]) : NaN;
  });

  if (parts.length === 0 || parts.some(Number.isNaN)) {
    return null;
  }
  return parts;
}

/** Compare two version strings numerically (`>= 0` means `actual >= minimum`). */
export function compareVersions(actual: string, minimum: string): number | null {
  const actualParts = parseVersionParts(actual);
  const minParts = parseVersionParts(minimum);
  if (!actualParts || !minParts) {
    return null;
  }

  const length = Math.max(actualParts.length, minParts.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (actualParts[i] ?? 0) - (minParts[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

/** Map a TypeScript target/lib string like `es2023`, `ESNext`, `es6` to its sortable numeric rank. */
export function parseTargetRank(raw: string | undefined): number | undefined {
  if (!raw) {
    return undefined;
  }
  const normalized = raw.trim().toUpperCase();
  if (normalized === 'ES3') {
    return 3;
  }
  if (normalized === 'ES5') {
    return 5;
  }
  if (normalized === 'ES6' || normalized === 'ES2015') {
    return 2015;
  }
  if (normalized === 'ESNEXT' || normalized === 'LATEST' || normalized === 'LATESTSTANDARD') {
    return 9999;
  }

  const match = /^ES(\d{4})$/.exec(normalized);
  return match ? Number(match[1]) : undefined;
}
