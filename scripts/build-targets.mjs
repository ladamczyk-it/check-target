#!/usr/bin/env node

import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const bcd = require('@mdn/browser-compat-data');

/** Maps caniuse-lite agent IDs (plus nodejs) to @mdn/browser-compat-data browser keys. */
const AGENT_MAP = {
  chrome: 'chrome',
  and_chr: 'chrome_android',
  edge: 'edge',
  firefox: 'firefox',
  and_ff: 'firefox_android',
  safari: 'safari',
  ios_saf: 'safari_ios',
  opera: 'opera',
  op_mob: 'opera_android',
  samsung: 'samsunginternet_android',
  android: 'webview_android',
  ie: 'ie',
  nodejs: 'nodejs',
};

/**
 * Curated ECMAScript spec features per TypeScript target year.
 * `kind: 'syntax'` gates `compilerOptions.target`; `kind: 'api'` gates `lib` / runtime built-ins.
 */
const SPEC_DEFINITIONS = [
  {
    target: 'ES2015',
    rank: 2015,
    features: [
      { label: 'classes', path: 'javascript.classes', kind: 'syntax' },
      { label: 'let / const', path: 'javascript.statements.let', kind: 'syntax' },
      { label: 'arrow functions', path: 'javascript.functions.arrow_functions', kind: 'syntax' },
      { label: 'Promise', path: 'javascript.builtins.Promise', kind: 'api' },
      { label: 'Symbol', path: 'javascript.builtins.Symbol', kind: 'api' },
      { label: 'Proxy', path: 'javascript.builtins.Proxy', kind: 'api' },
    ],
  },
  {
    target: 'ES2016',
    rank: 2016,
    features: [
      { label: 'exponentiation (**)', path: 'javascript.operators.exponentiation', kind: 'syntax' },
      {
        label: 'Array.prototype.includes',
        path: 'javascript.builtins.Array.includes',
        kind: 'api',
      },
    ],
  },
  {
    target: 'ES2017',
    rank: 2017,
    features: [
      { label: 'async / await', path: 'javascript.statements.async_function', kind: 'syntax' },
      { label: 'Object.entries', path: 'javascript.builtins.Object.entries', kind: 'api' },
      { label: 'Object.values', path: 'javascript.builtins.Object.values', kind: 'api' },
      {
        label: 'String.prototype.padStart',
        path: 'javascript.builtins.String.padStart',
        kind: 'api',
      },
    ],
  },
  {
    target: 'ES2018',
    rank: 2018,
    features: [
      { label: 'for await...of', path: 'javascript.statements.for_await_of', kind: 'syntax' },
      {
        label: 'object rest/spread',
        path: 'javascript.operators.spread.spread_in_object_literals',
        kind: 'syntax',
      },
      {
        label: 'RegExp lookbehind',
        path: 'javascript.regular_expressions.lookbehind_assertion',
        kind: 'syntax',
      },
      {
        label: 'Promise.prototype.finally',
        path: 'javascript.builtins.Promise.finally',
        kind: 'api',
      },
    ],
  },
  {
    target: 'ES2019',
    rank: 2019,
    features: [
      {
        label: 'optional catch binding',
        path: 'javascript.statements.try_catch.optional_catch_binding',
        kind: 'syntax',
      },
      { label: 'Array.prototype.flat', path: 'javascript.builtins.Array.flat', kind: 'api' },
      { label: 'Object.fromEntries', path: 'javascript.builtins.Object.fromEntries', kind: 'api' },
    ],
  },
  {
    target: 'ES2020',
    rank: 2020,
    features: [
      {
        label: 'optional chaining (?.)',
        path: 'javascript.operators.optional_chaining',
        kind: 'syntax',
      },
      {
        label: 'nullish coalescing (??)',
        path: 'javascript.operators.nullish_coalescing',
        kind: 'syntax',
      },
      { label: 'Promise.allSettled', path: 'javascript.builtins.Promise.allSettled', kind: 'api' },
      { label: 'BigInt', path: 'javascript.builtins.BigInt', kind: 'api' },
      { label: 'globalThis', path: 'javascript.builtins.globalThis', kind: 'api' },
    ],
  },
  {
    target: 'ES2021',
    rank: 2021,
    features: [
      {
        label: 'logical assignment (||=, &&=, ??=)',
        path: 'javascript.operators.logical_or_assignment',
        kind: 'syntax',
      },
      {
        label: 'numeric separators',
        path: 'javascript.grammar.numeric_separators',
        kind: 'syntax',
      },
      {
        label: 'String.prototype.replaceAll',
        path: 'javascript.builtins.String.replaceAll',
        kind: 'api',
      },
      { label: 'Promise.any', path: 'javascript.builtins.Promise.any', kind: 'api' },
    ],
  },
  {
    target: 'ES2022',
    rank: 2022,
    features: [
      {
        label: 'private class fields',
        path: 'javascript.classes.private_class_fields',
        kind: 'syntax',
      },
      {
        label: 'static class blocks',
        path: 'javascript.classes.static.initialization_blocks',
        kind: 'syntax',
      },
      { label: 'top-level await', path: 'javascript.operators.await.top_level', kind: 'syntax' },
      { label: 'Object.hasOwn', path: 'javascript.builtins.Object.hasOwn', kind: 'api' },
      { label: 'Array.prototype.at', path: 'javascript.builtins.Array.at', kind: 'api' },
      { label: 'Error.cause', path: 'javascript.builtins.Error.cause', kind: 'api' },
    ],
  },
  {
    target: 'ES2023',
    rank: 2023,
    features: [
      { label: 'hashbang (#!)', path: 'javascript.grammar.hashbang_comments', kind: 'syntax' },
      {
        label: 'Array.prototype.findLast',
        path: 'javascript.builtins.Array.findLast',
        kind: 'api',
      },
      {
        label: 'Array.prototype.toSorted',
        path: 'javascript.builtins.Array.toSorted',
        kind: 'api',
      },
      {
        label: 'Array.prototype.toReversed',
        path: 'javascript.builtins.Array.toReversed',
        kind: 'api',
      },
      { label: 'Array.prototype.with', path: 'javascript.builtins.Array.with', kind: 'api' },
      {
        label: 'WeakMap symbol keys',
        path: 'javascript.builtins.WeakMap.symbol_as_keys',
        kind: 'api',
      },
    ],
  },
  {
    target: 'ES2024',
    rank: 2024,
    features: [
      { label: 'RegExp /v flag', path: 'javascript.builtins.RegExp.unicodeSets', kind: 'syntax' },
      { label: 'Object.groupBy', path: 'javascript.builtins.Object.groupBy', kind: 'api' },
      { label: 'Map.groupBy', path: 'javascript.builtins.Map.groupBy', kind: 'api' },
      {
        label: 'Promise.withResolvers',
        path: 'javascript.builtins.Promise.withResolvers',
        kind: 'api',
      },
      {
        label: 'String.prototype.isWellFormed',
        path: 'javascript.builtins.String.isWellFormed',
        kind: 'api',
      },
      {
        label: 'ArrayBuffer.prototype.transfer',
        path: 'javascript.builtins.ArrayBuffer.transfer',
        kind: 'api',
      },
    ],
  },
  {
    target: 'ES2025',
    rank: 2025,
    features: [
      {
        label: 'import attributes',
        path: 'javascript.statements.import.import_attributes',
        kind: 'syntax',
      },
      {
        label: 'RegExp modifiers',
        path: 'javascript.regular_expressions.modifier',
        kind: 'syntax',
      },
      { label: 'Set.prototype.union', path: 'javascript.builtins.Set.union', kind: 'api' },
      { label: 'Promise.try', path: 'javascript.builtins.Promise.try', kind: 'api' },
      { label: 'Iterator.prototype.map', path: 'javascript.builtins.Iterator.map', kind: 'api' },
      { label: 'RegExp.escape', path: 'javascript.builtins.RegExp.escape', kind: 'api' },
    ],
  },
];

function parseVer(raw) {
  if (typeof raw !== 'string' || raw === 'preview') return null;
  const cleaned = raw.replace(/^≤/, '');
  const parts = cleaned.split('.').map(Number);
  if (parts.length === 0 || parts.some(Number.isNaN)) return null;
  return { raw: cleaned, parts };
}

function cmpVer(a, b) {
  const len = Math.max(a.parts.length, b.parts.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (a.parts[i] ?? 0) - (b.parts[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function stripHtml(text) {
  return typeof text === 'string' ? text.replace(/<[^>]+>/g, '') : undefined;
}

function extractFirstUrl(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.find((v) => typeof v === 'string');
  return undefined;
}

function extractNoteUrl(notes) {
  const text = Array.isArray(notes) ? notes.join(' ') : notes;
  if (typeof text !== 'string') return undefined;
  const match = /href=["'](https?:\/\/[^"']+)["']/i.exec(text);
  return match?.[1];
}

function extractCompatLinks(compat) {
  if (!compat) return {};
  const mdnUrl = typeof compat.mdn_url === 'string' ? compat.mdn_url : undefined;
  const specUrl = extractFirstUrl(compat.spec_url);
  return {
    ...(mdnUrl ? { mdnUrl } : {}),
    ...(specUrl ? { specUrl } : {}),
  };
}

export function extractSupport(entry) {
  const list = Array.isArray(entry) ? entry : [entry];
  let full = null;
  let partial = null;
  let implUrl;

  for (const item of list) {
    if (!item || item.flags || item.alternative_name || item.prefix) continue;
    const itemUrl = extractFirstUrl(item.impl_url) ?? extractNoteUrl(item.notes);
    if (!implUrl && itemUrl) implUrl = itemUrl;

    const version =
      item.version_added === true ? { raw: '1', parts: [1] } : parseVer(item.version_added);
    if (!version) continue;

    if (item.partial_implementation) {
      if (!partial || cmpVer(version, partial.version) < 0) {
        partial = {
          version,
          note: stripHtml(Array.isArray(item.notes) ? item.notes.join(' ') : item.notes),
          implUrl: itemUrl,
        };
      }
    } else if (!full || cmpVer(version, full) < 0) {
      full = version;
    }
  }

  return { full, partial, implUrl };
}

export function pickEffectiveSupport(support) {
  if (!support.partial) {
    return { effectiveVer: support.full, partialCaveat: null };
  }
  if (!support.full || cmpVer(support.partial.version, support.full) < 0) {
    const baseNote = support.partial.note ?? '';
    const note = support.full
      ? `${baseNote ? `${baseNote} ` : ''}(full support in ${support.full.raw}+)`
      : support.partial.note;
    return {
      effectiveVer: support.partial.version,
      partialCaveat: {
        version: support.partial.version.raw,
        ...(note ? { note } : {}),
        ...(support.partial.implUrl ? { implUrl: support.partial.implUrl } : {}),
      },
    };
  }
  return { effectiveVer: support.full, partialCaveat: null };
}

function getBcdNode(featurePath) {
  return featurePath.split('.').reduce((obj, key) => obj?.[key], bcd);
}

export function buildTargetsDataset() {
  const cumSyntax = {};
  const cumAll = {};
  const permanentlyUnsupportedSyntax = new Set();
  const cumulativeCaveats = [];

  const es5Mins = Object.fromEntries(
    Object.keys(AGENT_MAP).map((agent) => [agent, agent === 'ie' ? '9' : '1'])
  );
  const targets = [
    {
      target: 'ES5',
      rank: 5,
      syntaxMinVersions: { ...es5Mins },
      minVersions: { ...es5Mins },
      bottlenecks: [],
      caveats: [],
    },
  ];

  for (const spec of SPEC_DEFINITIONS) {
    const syntaxMinVersions = { ...cumSyntax };
    const minVersions = { ...cumAll };
    const bottlenecks = [];
    const seenBottlenecks = new Set();
    const specCaveats = [];

    for (const [agent, bcdKey] of Object.entries(AGENT_MAP)) {
      if (permanentlyUnsupportedSyntax.has(agent)) {
        delete syntaxMinVersions[agent];
        delete minVersions[agent];
        continue;
      }

      let curSyn = syntaxMinVersions[agent] ? parseVer(syntaxMinVersions[agent]) : null;
      let curAll = minVersions[agent] ? parseVer(minVersions[agent]) : null;
      let synMaxFeat = null;
      let allMaxFeat = null;
      let synBlocked = false;

      for (const feat of spec.features) {
        const compat = getBcdNode(feat.path)?.__compat;
        const compatLinks = extractCompatLinks(compat);
        const support = extractSupport(compat?.support?.[bcdKey]);
        const { effectiveVer, partialCaveat } = pickEffectiveSupport(support);

        if (partialCaveat && agent !== 'ie') {
          const sourceUrl = partialCaveat.implUrl ?? compatLinks.mdnUrl ?? compatLinks.specUrl;
          specCaveats.push({
            feature: feat.label,
            kind: feat.kind,
            agent,
            status: 'partial',
            version: partialCaveat.version,
            bcdPath: feat.path,
            ...(partialCaveat.note ? { note: partialCaveat.note } : {}),
            ...(sourceUrl ? { sourceUrl } : {}),
            ...compatLinks,
          });
        }

        if (!effectiveVer) {
          if (agent !== 'ie') {
            const sourceUrl = support.implUrl ?? compatLinks.mdnUrl ?? compatLinks.specUrl;
            specCaveats.push({
              feature: feat.label,
              kind: feat.kind,
              agent,
              status: 'unsupported',
              bcdPath: feat.path,
              ...(sourceUrl ? { sourceUrl } : {}),
              ...compatLinks,
            });
          }
          if (feat.kind === 'syntax') {
            synBlocked = true;
            permanentlyUnsupportedSyntax.add(agent);
          }
          continue;
        }

        if (feat.kind === 'syntax' && (!curSyn || cmpVer(effectiveVer, curSyn) > 0)) {
          curSyn = effectiveVer;
          synMaxFeat = { ...feat, ...compatLinks };
        }
        if (!curAll || cmpVer(effectiveVer, curAll) > 0) {
          curAll = effectiveVer;
          allMaxFeat = { ...feat, ...compatLinks };
        }
      }

      if (synBlocked) {
        delete syntaxMinVersions[agent];
        delete minVersions[agent];
      } else {
        if (curSyn) syntaxMinVersions[agent] = curSyn.raw;
        if (curAll) minVersions[agent] = curAll.raw;

        const highlightFeat = allMaxFeat ?? synMaxFeat;
        if (highlightFeat && curAll) {
          const key = `${highlightFeat.label}:${agent}`;
          if (!seenBottlenecks.has(key)) {
            seenBottlenecks.add(key);
            bottlenecks.push({
              feature: highlightFeat.label,
              kind: highlightFeat.kind,
              agent,
              version: curAll.raw,
              bcdPath: highlightFeat.path,
              ...(highlightFeat.mdnUrl ? { mdnUrl: highlightFeat.mdnUrl } : {}),
              ...(highlightFeat.specUrl ? { specUrl: highlightFeat.specUrl } : {}),
            });
          }
        }
      }
    }

    Object.assign(cumSyntax, syntaxMinVersions);
    Object.assign(cumAll, minVersions);
    cumulativeCaveats.push(...specCaveats);

    targets.push({
      target: spec.target,
      rank: spec.rank,
      syntaxMinVersions,
      minVersions,
      bottlenecks,
      caveats: [...cumulativeCaveats],
    });
  }

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    bcdVersion: bcd.__meta.version,
    source: 'mdn-browser-compat-data',
    sources: {
      bcd: `https://github.com/mdn/browser-compat-data/releases/tag/v${bcd.__meta.version}`,
      caniuse: 'https://caniuse.com/',
      browserslist: 'https://github.com/browserslist/browserslist',
      tsconfigTarget: 'https://www.typescriptlang.org/tsconfig/#target',
    },
    targets,
  };
}

function resolveOutPath(argv) {
  const idx = argv.indexOf('--out');
  if (idx !== -1 && argv[idx + 1]) {
    return path.resolve(process.cwd(), argv[idx + 1]);
  }
  return path.resolve(process.cwd(), 'website/static/targets.json');
}

const isMain = path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url);
if (isMain) {
  const outPath = resolveOutPath(process.argv.slice(2));
  const dataset = buildTargetsDataset();
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8');
  process.stdout.write(
    `Generated ${outPath} (BCD ${dataset.bcdVersion}, ${dataset.targets.length} targets)\n`
  );
}
