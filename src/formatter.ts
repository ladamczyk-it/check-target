import { agents } from 'caniuse-lite/dist/unpacker/agents';
import pc from 'picocolors';

import { formatBlockedBySummary } from './caveats.ts';

import type { ICheckStatus, ICheckTargetResult, ITargetCaveat } from './types.ts';

type TColors = ReturnType<typeof pc.createColors>;

export interface IFormatOptions {
  color?: boolean;
}

// OSC 8 terminal hyperlink; only emitted when terminal colors/links are active.
function hyperlink(url: string, text: string, enabled: boolean): string {
  if (!enabled) {
    return text;
  }
  return `\u001b]8;;${url}\u001b\\${text}\u001b]8;;\u001b\\`;
}

function formatStatusBadge(status: ICheckStatus['status'], c: TColors): string {
  if (status === 'unsafe') {
    return c.red('UNSAFE');
  }
  if (status === 'lagging') {
    return c.yellow('CAN UPGRADE');
  }
  return c.green('OK');
}

function appendCoverageSection(lines: string[], result: ICheckTargetResult, c: TColors): void {
  lines.push('', c.bold('Coverage'));
  if (result.mode === 'config-relative' && result.targetCoverageInConfigPct !== null) {
    const configPct = `${result.targetCoverageInConfigPct.toFixed(2)}%`;
    const listTotal = result.configCoveragePct?.toFixed(2) ?? '0.00';
    lines.push(
      `  Within browserslist: ${c.bold(configPct)} (list total: ${listTotal}% in ${result.region})`
    );
  }
  const globalPct = `${(result.targetGlobalCoveragePct ?? 0).toFixed(2)}%`;
  lines.push(`  Global traffic:      ${c.bold(globalPct)}`);
}

function appendTsconfigSection(lines: string[], result: ICheckTargetResult, c: TColors): void {
  lines.push('', c.bold('Project tsconfig.json'));
  if (!result.tsconfig.found) {
    lines.push(`  ${c.dim(result.checkStatus.message)}`);
    return;
  }

  const current = result.tsconfig.currentTarget ?? '(unset)';
  const badge = formatStatusBadge(result.checkStatus.status, c);
  lines.push(`  Current target: ${current} [${badge}] — ${result.checkStatus.message}`);
  if (result.tsconfig.currentLibTargets.length > 0) {
    lines.push(`  Configured lib: ${result.tsconfig.currentLibTargets.join(', ')}`);
  }
}

function appendBrowsersSection(
  lines: string[],
  record: Record<string, string[]>,
  c: TColors
): void {
  const browserNames = Object.keys(record);
  lines.push('', c.bold(`Supported browsers (${browserNames.length} families)`));
  for (const name of browserNames) {
    const versions = record[name] ?? [];
    const preview =
      versions.length > 6
        ? `${versions.slice(0, 6).join(', ')} (+${versions.length - 6} more)`
        : versions.join(', ');
    lines.push(`  ${c.cyan(name)}: ${preview}`);
  }
}

function formatPartialLine(
  targetName: string,
  caveat: ITargetCaveat,
  links: boolean,
  c: TColors
): string {
  const browserLabel = agents[caveat.agent]?.browser ?? caveat.agent;
  const verSuffix = caveat.version ? ` ${caveat.version}` : '';
  const cleanNote = caveat.note?.endsWith('.') ? caveat.note.slice(0, -1) : caveat.note;
  const featureUrl = caveat.mdnUrl ?? caveat.specUrl ?? caveat.sourceUrl;
  const featureText = featureUrl ? hyperlink(featureUrl, caveat.feature, links) : caveat.feature;
  const refLabel = caveat.sourceUrl ? ` (${hyperlink(caveat.sourceUrl, 'source', links)})` : '';
  const noteSuffix = cleanNote ? ` — ${cleanNote}` : '';
  return `  ${c.yellow('•')} ${targetName} partial support: ${featureText} in ${browserLabel}${verSuffix}${noteSuffix}${refLabel}.`;
}

function formatBlockerLine(result: ICheckTargetResult, links: boolean, c: TColors): string | null {
  const blocker = result.nextTargetBlocker;
  if (!blocker) {
    return null;
  }
  const blockerText = formatBlockedBySummary(blocker.blockedBy);
  const [primaryFeat] = blocker.blockingFeatures;
  if (!primaryFeat) {
    return `  ${c.yellow('•')} Next target ${blocker.target} reached ${blocker.achievedPct.toFixed(2)}% (blocked by: ${blockerText}).`;
  }
  const url = primaryFeat.sourceUrl ?? primaryFeat.mdnUrl ?? primaryFeat.specUrl;
  const featText = url ? hyperlink(url, primaryFeat.feature, links) : primaryFeat.feature;
  return `  ${c.yellow('•')} Next target ${blocker.target} reached ${blocker.achievedPct.toFixed(2)}% (blocked by: ${blockerText}; key feature: ${featText}).`;
}

function appendCaveatsSection(
  lines: string[],
  result: ICheckTargetResult,
  links: boolean,
  c: TColors
): void {
  const partialCaveats = result.specCaveats.filter((item) => item.status === 'partial');
  const staticCaveats = result.caveats.filter(
    (line) => !line.startsWith('Next target ') && !line.includes('partial support:')
  );
  const blockerLine = formatBlockerLine(result, links, c);

  if (staticCaveats.length === 0 && !blockerLine && partialCaveats.length === 0) {
    return;
  }

  lines.push('', c.bold('Caveats & details'));
  for (const caveat of staticCaveats) {
    lines.push(`  ${c.yellow('•')} ${caveat}`);
  }
  if (blockerLine) {
    lines.push(blockerLine);
  }
  if (result.suggestedTarget) {
    for (const partial of partialCaveats) {
      lines.push(formatPartialLine(result.suggestedTarget, partial, links, c));
    }
  }
}

function formatSourceLine(url: string, label: string, links: boolean, c: TColors): string {
  const linked = hyperlink(url, label, links);
  const prefix = c.dim(`${linked}:`);
  return `  ${prefix} ${url}`;
}

function appendSourcesSection(
  lines: string[],
  result: ICheckTargetResult,
  links: boolean,
  c: TColors
): void {
  lines.push('', c.bold('Sources'));

  for (const evidence of result.targetEvidence.slice(0, 3)) {
    const url = evidence.mdnUrl ?? evidence.specUrl;
    if (url) {
      const label = `${result.suggestedTarget ?? 'Target'} (${evidence.feature})`;
      lines.push(formatSourceLine(url, label, links, c));
    }
  }

  const [blockerFeat] = result.nextTargetBlocker?.blockingFeatures ?? [];
  const blockerUrl = blockerFeat?.sourceUrl ?? blockerFeat?.mdnUrl ?? blockerFeat?.specUrl;
  if (blockerFeat && blockerUrl && result.nextTargetBlocker) {
    const label = `${result.nextTargetBlocker.target} blocker (${blockerFeat.feature})`;
    lines.push(formatSourceLine(blockerUrl, label, links, c));
  }

  for (const partial of result.specCaveats) {
    if (partial.status === 'partial' && partial.sourceUrl) {
      const browserLabel = agents[partial.agent]?.browser ?? partial.agent;
      const label = `${partial.feature} (${browserLabel})`;
      lines.push(formatSourceLine(partial.sourceUrl, label, links, c));
    }
  }

  lines.push(
    formatSourceLine(result.sources.bcd, `MDN BCD v${result.dataset.bcdVersion}`, links, c),
    formatSourceLine(result.sources.caniuse, 'Can I Use / Browserslist', links, c),
    formatSourceLine(result.sources.tsconfigTarget, 'TypeScript target docs', links, c)
  );
  if (result.sources.targetsFeed) {
    lines.push(formatSourceLine(result.sources.targetsFeed, 'Targets feed', links, c));
  }
}

export function formatHumanReport(result: ICheckTargetResult, opts: IFormatOptions = {}): string {
  const links = opts.color ?? pc.isColorSupported;
  const c = pc.createColors(links);

  if (result.skipped || !result.suggestedTarget) {
    const lines = [
      c.yellow(result.checkStatus.message),
      '',
      ...result.caveats.map((item) => `  ${c.yellow('•')} ${item}`),
    ];
    appendSourcesSection(lines, result, links, c);
    return `${lines.join('\n')}\n`;
  }

  const targetText = hyperlink(result.sources.tsconfigTarget, result.suggestedTarget, links);
  const meta = `(threshold >= ${result.threshold}%, mode: ${result.mode}, region: ${result.region})`;
  const lines: string[] = [
    `${c.bold('Suggested TypeScript target:')} ${c.green(c.bold(targetText))} ${c.dim(meta)}`,
  ];

  if (result.syntaxSafeTarget && result.syntaxSafeTarget !== result.suggestedTarget) {
    const syntaxText = hyperlink(result.sources.tsconfigTarget, result.syntaxSafeTarget, links);
    lines.push(
      `${c.bold('Syntax-only target:')} ${c.cyan(syntaxText)} ${c.dim('(APIs require runtime/polyfill check)')}`
    );
  }

  appendCoverageSection(lines, result, c);
  appendTsconfigSection(lines, result, c);
  appendBrowsersSection(lines, result.supportedBrowsersRecord, c);
  appendCaveatsSection(lines, result, links, c);
  appendSourcesSection(lines, result, links, c);

  const date = result.dataset.generatedAt.slice(0, 10);
  lines.push(
    '',
    c.dim(`Dataset: ${result.dataset.source} (BCD ${result.dataset.bcdVersion}, generated ${date})`)
  );

  return `${lines.join('\n')}\n`;
}
