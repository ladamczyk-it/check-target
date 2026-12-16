import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadTargetsDataset } from './dataset.ts';
import { formatHumanReport } from './formatter.ts';
import { analyzeTarget, run } from './index.ts';
import { stripJsonc } from './tsconfig-inspector.ts';
import { compareVersions, parseTargetRank } from './version.ts';

const tempDirs: string[] = [];

function makeTempProject(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'check-target-test-'));
  tempDirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content, 'utf8');
  }
  return dir;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('version helpers', () => {
  it('parses dotted versions, ranges, and TS target ranks', () => {
    expect(compareVersions('18.5-18.7', '17.4')).toBeGreaterThan(0);
    expect(compareVersions('158', '158')).toBe(0);
    expect(compareVersions('80', '88')).toBeLessThan(0);
    expect(parseTargetRank('es2023')).toBe(2023);
    expect(parseTargetRank('ES6')).toBe(2015);
    expect(parseTargetRank('ESNext')).toBe(9999);
    expect(parseTargetRank(undefined)).toBeUndefined();
  });
});

describe('stripJsonc', () => {
  it('removes comments and trailing commas without corrupting glob strings like ~/*', () => {
    const input = `{
      // line comment
      "compilerOptions": {
        "target": "ES2023", /* block */
        "paths": { "~/*": ["./app/*"], },
      },
    }`;
    const parsed = JSON.parse(stripJsonc(input)) as {
      compilerOptions: { target: string; paths: Record<string, string[]> };
    };
    expect(parsed.compilerOptions.target).toBe('ES2023');
    expect(parsed.compilerOptions.paths['~/*']).toEqual(['./app/*']);
  });
});

describe('analyzeTarget', () => {
  it('selects ES2024 at 100% and ES2025 at 95% when only a small Opera Mobile tail lags', async () => {
    const dir = makeTempProject({
      'package.json': JSON.stringify({
        name: 'fixture-fe',
        browserslist: ['chrome >= 154', 'edge >= 156', 'and_chr 158', 'op_mob 80'],
        devDependencies: { vite: '8.0.0' },
      }),
      'tsconfig.json': JSON.stringify({
        compilerOptions: { target: 'ES2023', lib: ['DOM', 'ES2023'], noEmit: true },
      }),
    });

    const strict100 = await analyzeTarget({ cwd: dir, threshold: 100 });
    expect(strict100.mode).toBe('config-relative');
    expect(strict100.suggestedTarget).toBe('ES2024');
    expect(strict100.checkStatus.status).toBe('lagging');
    expect(strict100.checkStatus.passed).toBe(true);

    const at95 = await analyzeTarget({ cwd: dir, threshold: 95 });
    expect(at95.suggestedTarget).toBe('ES2025');
    expect(at95.excludedBrowsers.some((b) => b.name === 'Opera Mobile')).toBe(true);
    expect(at95.supportedBrowsersRecord.Chrome).toBeDefined();
    expect(at95.caveats.some((c) => c.includes('noEmit'))).toBe(true);
  });

  it('reports iOS Safari RegExp modifier gap as blocker for ES2025', async () => {
    const dir = makeTempProject({
      'package.json': JSON.stringify({
        browserslist: [
          'chrome >= 154',
          'edge >= 156',
          'and_chr 158',
          'ios_saf >= 18.5',
          'op_mob 80',
        ],
      }),
    });

    const res = await analyzeTarget({ cwd: dir, threshold: 95 });
    expect(res.suggestedTarget).toBe('ES2024');
    expect(res.targetEvidence.some((e) => Boolean(e.mdnUrl ?? e.specUrl))).toBe(true);
    expect(res.sources.bcd).toContain('github.com/mdn/browser-compat-data');
    expect(res.nextTargetBlocker?.target).toBe('ES2025');
    expect(res.nextTargetBlocker?.blockedBy.some((b) => b.id === 'ios_saf')).toBe(true);
    expect(
      res.nextTargetBlocker?.blockingFeatures.some(
        (f) => f.agent === 'ios_saf' && Boolean(f.sourceUrl ?? f.mdnUrl)
      )
    ).toBe(true);

    const linked = formatHumanReport(res, { color: true });
    expect(linked).toContain(
      '\u001b]8;;https://www.typescriptlang.org/tsconfig/#target\u001b\\ES2024\u001b]8;;\u001b\\'
    );
    expect(linked).toContain(
      '\u001b]8;;https://developer.mozilla.org/docs/Web/JavaScript/Reference/Regular_expressions/Modifier\u001b\\RegExp modifiers\u001b]8;;\u001b\\'
    );
    expect(linked).toContain('Sources');

    const plain = formatHumanReport(res, { color: false });
    expect(plain).not.toContain('\u001b]8;;');
    expect(plain).toContain(
      'https://developer.mozilla.org/docs/Web/JavaScript/Reference/Regular_expressions/Modifier'
    );
  });

  it('flags unsafe tsconfig.json when target exceeds suggested threshold', async () => {
    const dir = makeTempProject({
      'package.json': JSON.stringify({
        browserslist: ['ie 11'],
      }),
      'tsconfig.base.json': JSON.stringify({
        compilerOptions: { target: 'ES2022' },
      }),
      'tsconfig.json': JSON.stringify({
        extends: './tsconfig.base.json',
      }),
    });

    const res = await analyzeTarget({ cwd: dir, threshold: 95, check: true });
    expect(res.suggestedTarget).toBe('ES5');
    expect(res.checkStatus.passed).toBe(false);
    expect(res.checkStatus.status).toBe('unsafe');
  });

  it('treats opaque engines conservatively in threshold math', async () => {
    const dir = makeTempProject({
      'package.json': JSON.stringify({
        browserslist: ['op_mini all', 'chrome 158'],
      }),
    });

    const res = await analyzeTarget({ cwd: dir, threshold: 99 });
    expect(res.opaqueBrowsers.some((b) => b.id === 'op_mini')).toBe(true);
    expect(res.caveats.some((c) => c.includes('Opaque/unmapped'))).toBe(true);
  });

  it('skips when no browserslist config exists unless --global or --query is passed', async () => {
    const dir = makeTempProject({
      'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2023' } }),
    });

    const skipped = await analyzeTarget({ cwd: dir, threshold: 95, check: true });
    expect(skipped.skipped).toBe(true);
    expect(skipped.mode).toBe('skipped');
    expect(skipped.suggestedTarget).toBeNull();
    expect(skipped.checkStatus.status).toBe('no-browserslist');
    expect(skipped.checkStatus.passed).toBe(true);

    const explicitGlobal = await analyzeTarget({ cwd: dir, global: true, threshold: 95 });
    expect(explicitGlobal.skipped).toBe(false);
    expect(explicitGlobal.mode).toBe('global');
    expect(explicitGlobal.targetGlobalCoveragePct).toBeGreaterThanOrEqual(95);

    const explicitQuery = await analyzeTarget({ cwd: dir, query: 'chrome >= 154' });
    expect(explicitQuery.skipped).toBe(false);
    expect(explicitQuery.mode).toBe('config-relative');
  });
});

describe('loadTargetsDataset', () => {
  it('refreshes from remote URL and falls back cleanly on network failure', async () => {
    const fakeRoot = makeTempProject({});
    const fallback = JSON.parse(
      readFileSync(path.resolve('lib/targets.fallback.json'), 'utf8')
    ) as object;
    mkdirSync(path.join(fakeRoot, 'lib'), { recursive: true });
    writeFileSync(
      path.join(fakeRoot, 'lib/targets.fallback.json'),
      JSON.stringify(fallback),
      'utf8'
    );

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(fallback),
      })
    );

    const refreshed = await loadTargetsDataset({
      refresh: true,
      url: 'https://example.test/targets.json',
      packageRoot: fakeRoot,
    });
    expect(refreshed.source).toBe('refreshed');
    expect(existsSync(path.join(fakeRoot, 'lib/targets.json'))).toBe(true);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const cached = await loadTargetsDataset({
      refresh: true,
      url: 'https://example.test/targets.json',
      packageRoot: fakeRoot,
    });
    expect(cached.source).toBe('downloaded');
    expect(cached.refreshWarning).toContain('offline');
  });
});

describe('CLI run()', () => {
  it('supports --help, --version, --json, and --check exit codes', async () => {
    const help = await run(['--help']);
    expect(help.code).toBe(0);
    expect(help.stdout).toContain('check-target [dir]');

    const version = await run(['--version']);
    expect(version.code).toBe(0);
    expect(version.stdout).toMatch(/^\d+\.\d+\.\d+\n$/);

    const dir = makeTempProject({
      'package.json': JSON.stringify({ browserslist: ['ie 11'] }),
      'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2023' } }),
    });

    const jsonOut = await run([dir, '--json', '--check']);
    expect(jsonOut.code).toBe(1);
    const parsed = JSON.parse(jsonOut.stdout) as {
      suggestedTarget: string;
      checkStatus: { passed: boolean };
    };
    expect(parsed.suggestedTarget).toBe('ES5');
    expect(parsed.checkStatus.passed).toBe(false);

    const badThreshold = await run(['--threshold', '150']);
    expect(badThreshold.code).toBe(1);
    expect(badThreshold.stderr).toContain('Threshold must be between 0 and 100');
  });
});

describe('build-targets partial + full BCD handling', () => {
  it('uses earliest partial version when full support lands in a later version', async () => {
    const scriptUrl = new URL('../scripts/build-targets.mjs', import.meta.url).href;
    const mod = (await import(scriptUrl)) as {
      extractSupport: (entry: unknown) => unknown;
      pickEffectiveSupport: (support: unknown) => {
        effectiveVer: { raw: string } | null;
        partialCaveat: { version: string; note?: string; implUrl?: string } | null;
      };
    };

    const support = mod.extractSupport([
      { version_added: '27' },
      {
        version_added: '15',
        partial_implementation: true,
        notes:
          'Buggy in multi-module graphs (see <a href="https://webkit.org/b/242740">bug 242740</a>).',
      },
    ]);
    const picked = mod.pickEffectiveSupport(support);
    expect(picked.effectiveVer?.raw).toBe('15');
    expect(picked.partialCaveat?.version).toBe('15');
    expect(picked.partialCaveat?.note).toContain('(full support in 27+)');
    expect(picked.partialCaveat?.implUrl).toBe('https://webkit.org/b/242740');
  });
});
