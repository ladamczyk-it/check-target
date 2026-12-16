import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { parseTargetRank } from './version.ts';

import type { ITsconfigInspection } from './types.ts';

const BUNDLER_PACKAGES = [
  'vite',
  'esbuild',
  'rolldown',
  '@swc/core',
  'webpack',
  'parcel',
  '@rspack/core',
  'tsup',
  'unbuild',
];

function readQuotedString(input: string, start: number): { text: string; nextIndex: number } {
  let i = start + 1;
  while (i < input.length) {
    const ch = input[i] ?? '';
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '"') {
      return { text: input.slice(start, i + 1), nextIndex: i };
    }
    i += 1;
  }
  return { text: input.slice(start), nextIndex: input.length - 1 };
}

function skipComment(input: string, start: number): number {
  const next = input[start + 1] ?? '';
  if (next === '/') {
    const newlineIdx = input.indexOf('\n', start + 2);
    return newlineIdx === -1 ? input.length - 1 : newlineIdx - 1;
  }
  const closeIdx = input.indexOf('*/', start + 2);
  return closeIdx === -1 ? input.length - 1 : closeIdx + 1;
}

function stripComments(input: string): string {
  let out = '';

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i] ?? '';
    const next = input[i + 1] ?? '';

    if (ch === '"') {
      const str = readQuotedString(input, i);
      out += str.text;
      i = str.nextIndex;
    } else if (ch === '/' && (next === '/' || next === '*')) {
      i = skipComment(input, i);
    } else {
      out += ch;
    }
  }

  return out;
}

function isTrailingComma(text: string, commaIndex: number): boolean {
  let j = commaIndex + 1;
  while (j < text.length && /\s/.test(text[j] ?? '')) {
    j += 1;
  }
  const ahead = text[j];
  return ahead === '}' || ahead === ']';
}

function stripTrailingCommas(input: string): string {
  let out = '';

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i] ?? '';
    if (ch === '"') {
      const str = readQuotedString(input, i);
      out += str.text;
      i = str.nextIndex;
    } else if (ch !== ',' || !isTrailingComma(input, i)) {
      out += ch;
    }
  }

  return out;
}

/** Strip JSONC line/block comments and trailing commas while preserving string literals like `"~/*"`. */
export function stripJsonc(input: string): string {
  return stripTrailingCommas(stripComments(input));
}

interface IRawTsconfig {
  extends?: string | string[];
  compilerOptions?: {
    target?: string;
    lib?: string[];
    noEmit?: boolean;
  };
}

function readTsconfigWithExtends(filePath: string, depth = 0): IRawTsconfig | null {
  if (depth > 5 || !existsSync(filePath)) {
    return null;
  }
  try {
    const parsed = JSON.parse(stripJsonc(readFileSync(filePath, 'utf8'))) as IRawTsconfig;
    const baseOpts: IRawTsconfig['compilerOptions'] = {};
    const extendsList =
      typeof parsed.extends === 'string' ? [parsed.extends] : (parsed.extends ?? []);

    for (const ext of extendsList) {
      if (!ext.startsWith('.')) {
        continue;
      }
      const resolved = path.resolve(
        path.dirname(filePath),
        ext.endsWith('.json') ? ext : `${ext}.json`
      );
      const parent = readTsconfigWithExtends(resolved, depth + 1);
      if (parent?.compilerOptions) {
        Object.assign(baseOpts, parent.compilerOptions);
      }
    }

    return {
      compilerOptions: {
        ...baseOpts,
        ...parsed.compilerOptions,
      },
    };
  } catch {
    return null;
  }
}

function readPackageMetadata(pkgPath: string): { bundlers: string[]; nodeEngine?: string } {
  if (!existsSync(pkgPath)) {
    return { bundlers: [] };
  }

  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      engines?: { node?: string };
    };
    const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
    const bundlers = BUNDLER_PACKAGES.filter((name) => Boolean(allDeps[name]));
    const nodeEngine = typeof pkg.engines?.node === 'string' ? pkg.engines.node : undefined;
    return {
      bundlers,
      ...(nodeEngine !== undefined ? { nodeEngine } : {}),
    };
  } catch {
    return { bundlers: [] };
  }
}

function getHighestLibRank(libs: string[]): number | undefined {
  let highest: number | undefined;
  for (const libName of libs) {
    const rank = parseTargetRank(libName);
    if (rank !== undefined && (highest === undefined || rank > highest)) {
      highest = rank;
    }
  }
  return highest;
}

export function inspectProject(cwd: string): ITsconfigInspection {
  const tsconfigPath = path.join(cwd, 'tsconfig.json');
  const pkgMeta = readPackageMetadata(path.join(cwd, 'package.json'));
  const parsedTs = readTsconfigWithExtends(tsconfigPath);

  if (!parsedTs) {
    return {
      found: false,
      currentLibTargets: [],
      bundlers: pkgMeta.bundlers,
      ...(pkgMeta.nodeEngine !== undefined ? { nodeEngine: pkgMeta.nodeEngine } : {}),
    };
  }

  const opts = parsedTs.compilerOptions ?? {};
  const currentTarget = typeof opts.target === 'string' ? opts.target : undefined;
  const currentTargetRank = parseTargetRank(currentTarget);
  const currentLibTargets = Array.isArray(opts.lib)
    ? opts.lib.filter((v) => typeof v === 'string')
    : [];
  const highestLibRank = getHighestLibRank(currentLibTargets);

  return {
    found: true,
    path: tsconfigPath,
    ...(currentTarget !== undefined ? { currentTarget } : {}),
    ...(currentTargetRank !== undefined ? { currentTargetRank } : {}),
    currentLibTargets,
    ...(highestLibRank !== undefined ? { highestLibRank } : {}),
    ...(typeof opts.noEmit === 'boolean' ? { noEmit: opts.noEmit } : {}),
    bundlers: pkgMeta.bundlers,
    ...(pkgMeta.nodeEngine !== undefined ? { nodeEngine: pkgMeta.nodeEngine } : {}),
  };
}
