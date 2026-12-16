import { cac } from 'cac';

import { analyzeTarget } from './analyzer.ts';
import { formatHumanReport } from './formatter.ts';

import type { ICheckTargetOptions, ICheckTargetResult } from './types.ts';

export { analyzeTarget } from './analyzer.ts';
export { formatHumanReport } from './formatter.ts';
export type { IFormatOptions } from './formatter.ts';
export type {
  IBlockingFeatureSource,
  IBrowserCoverageEntry,
  ICheckStatus,
  ICheckTargetOptions,
  ICheckTargetResult,
  IDatasetResolution,
  IDatasetSources,
  INextTargetBlocker,
  ITargetBottleneck,
  ITargetCaveat,
  ITargetSpec,
  ITargetsDataset,
  ITsconfigInspection,
  TAnalysisMode,
  TDatasetSource,
  TTargetName,
} from './types.ts';

export interface IRunOutput {
  stdout: string;
  stderr: string;
  code: number;
}

type TRawFlags = Record<string, unknown>;

const VERSION = '0.1.0';

const HELP_TEXT = `check-target/${VERSION}

Usage:
  $ check-target [dir]

Options:
  -t, --threshold <pct>       Minimum coverage percentage threshold (0-100) (default: 95)
  -q, --query <query>         Browserslist query string (overrides project config)
  -c, --config <path>         Path to custom Browserslist config
  -e, --env <name>            Browserslist environment name
  -r, --region <code|global>  Region code for coverage lookup (e.g. PL, US) (default: global)
  -s, --stats <path>          Path to custom browserslist-stats.json
  -g, --global                Evaluate against all global browser traffic instead of local config
  --check                     Exit with code 1 if tsconfig.json target/lib exceeds the suggested target
  --strict                    With --check, also exit 1 if tsconfig.json lags behind the suggested target
  --json                      Output structured JSON
  --refresh                   Download the latest targets.json from check-target.adamczyk.ovh before checking
  -h, --help                  Display this message
  -v, --version               Display version number
`;

function pickString(flags: TRawFlags, key: string): string | undefined {
  const val = flags[key];
  return typeof val === 'string' ? val : undefined;
}

function pickBoolean(flags: TRawFlags, key: string): boolean | undefined {
  const val = flags[key];
  return typeof val === 'boolean' ? val : undefined;
}

function buildOptions(dirArg: string | undefined, flags: TRawFlags): ICheckTargetOptions {
  const threshold = flags.threshold !== undefined ? Number(flags.threshold) : 95;
  const query = pickString(flags, 'query');
  const config = pickString(flags, 'config');
  const env = pickString(flags, 'env');
  const region = pickString(flags, 'region');
  const stats = pickString(flags, 'stats');
  const globalFlag = pickBoolean(flags, 'global');
  const check = pickBoolean(flags, 'check');
  const strict = pickBoolean(flags, 'strict');
  const json = pickBoolean(flags, 'json');
  const refresh = pickBoolean(flags, 'refresh');

  return {
    ...(dirArg !== undefined ? { cwd: dirArg } : {}),
    threshold,
    ...(query !== undefined ? { query } : {}),
    ...(config !== undefined ? { config } : {}),
    ...(env !== undefined ? { env } : {}),
    ...(region !== undefined ? { region } : {}),
    ...(stats !== undefined ? { stats } : {}),
    ...(globalFlag !== undefined ? { global: globalFlag } : {}),
    ...(check !== undefined ? { check } : {}),
    ...(strict !== undefined ? { strict } : {}),
    ...(json !== undefined ? { json } : {}),
    ...(refresh !== undefined ? { refresh } : {}),
  };
}

function createCli(): ReturnType<typeof cac> {
  const cli = cac('check-target');
  cli.showHelpOnExit = false;
  cli.showVersionOnExit = false;
  cli
    .command('[dir]', 'Suggest the latest safe TypeScript target for your target browsers')
    .option('-t, --threshold <pct>', 'Minimum coverage percentage threshold (0-100)', {
      default: 95,
    })
    .option('-q, --query <query>', 'Browserslist query string (overrides project config)')
    .option('-c, --config <path>', 'Path to custom Browserslist config')
    .option('-e, --env <name>', 'Browserslist environment name')
    .option('-r, --region <code|global>', 'Region code for coverage lookup (e.g. PL, US)', {
      default: 'global',
    })
    .option('-s, --stats <path>', 'Path to custom browserslist-stats.json')
    .option('-g, --global', 'Evaluate against all global browser traffic instead of local config')
    .option('--check', 'Exit with code 1 if tsconfig.json target/lib exceeds the suggested target')
    .option(
      '--strict',
      'With --check, also exit 1 if tsconfig.json lags behind the suggested target'
    )
    .option('--json', 'Output structured JSON')
    .option(
      '--refresh',
      'Download the latest targets.json from check-target.adamczyk.ovh before checking'
    )
    .option('-h, --help', 'Display this message')
    .option('-v, --version', 'Display version number');
  return cli;
}

export async function run(argv: string[]): Promise<IRunOutput> {
  const cli = createCli();

  try {
    const parsed = cli.parse(['node', 'check-target', ...argv], { run: false });
    const flags = parsed.options;

    if (flags.help) {
      return { stdout: HELP_TEXT, stderr: '', code: 0 };
    }
    if (flags.version) {
      return { stdout: `${VERSION}\n`, stderr: '', code: 0 };
    }

    const [dirArg] = parsed.args;
    const options = buildOptions(dirArg, flags);
    const result: ICheckTargetResult = await analyzeTarget(options);
    const stdout = options.json
      ? `${JSON.stringify(result, null, 2)}\n`
      : formatHumanReport(result);
    const shouldFail = Boolean(options.check) && !result.checkStatus.passed;

    return {
      stdout,
      stderr: '',
      code: shouldFail ? 1 : 0,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      stdout: '',
      stderr: `check-target: ${message}\n`,
      code: 1,
    };
  }
}
