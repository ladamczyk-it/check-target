#!/usr/bin/env node
// Usage: node scripts/build-diagrams.mjs [--force]
// Compiles Mermaid .mmd files in docs/diagrams/ into single theme-aware static SVGs
// in website/static/diagrams/. Skips unchanged files using an embedded SHA-256 hash.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = join(ROOT_DIR, 'docs', 'diagrams');
const OUTPUT_DIR = join(ROOT_DIR, 'website', 'static', 'diagrams');
const EXCALIDRAW_BIN = join(ROOT_DIR, 'node_modules', '@excalidraw', 'cli', 'dist', 'main.js');
const EXCALIDRAW_CLI_PACKAGE = '@excalidraw/cli@1.4.0';

// Included in the source hash so changing renderer settings or palettes invalidates cached SVGs.
const PIPELINE_VERSION = '10';
// Use 'clean' (smooth strokes + Nunito) to match the theme's geometric Barlow aesthetic,
// or switch to 'excalidraw' for the sketchy hand-drawn look.
const DIAGRAM_STYLE = 'clean';
const CLI_OPTIONS = [
  '--format',
  'svg',
  '--style',
  DIAGRAM_STYLE,
  '--transparent',
  '--theme',
  'light',
];
const HASH_PREFIX = 'source-sha256:';
const FRAME_STROKE_WIDTH = 1.5;

// Static light-mode fallbacks mapped from Excalidraw's default light palette to
// @internal/docusaurus-theme (--cv-hue: 196). Only 6-digit hexes are remapped so SVG <mask>
// #fff/#000 values stay untouched.
const LIGHT_COLOR_MAP = {
  '#1e1e1e': '#0d181a', // --tdc-text (light)
  '#a5d8ff': '#e6f4f4', // teal tint (light)
  '#1971c2': '#00737a', // --cv-color-teal (light)
  '#ffec99': '#f3ece2', // warning tint (light)
  '#f08c00': '#9d6400', // --tdc-warning (light)
};

// When inlined by @internal/docusaurus-theme, the host page's --cv-* / --tdc-* variables and
// [data-theme='dark'] win automatically. When embedded via <img>, the host variables are absent
// and @media (prefers-color-scheme: dark) selects the dark fallbacks.
const buildThemeStyle = (scopeClass) => {
  const css = [
    `.${scopeClass} {`,
    '  --d-bg: var(--tdc-surface, #ffffff);',
    '  --d-border: var(--tdc-surface-border, #d0dad9);',
    '  --d-text: var(--tdc-text, #0d181a);',
    '  --d-accent: var(--cv-color-teal, #00737a);',
    '  --d-accent-fill: color-mix(in srgb, var(--d-accent) 10%, var(--d-bg));',
    '  --d-warn: var(--tdc-warning, #9d6400);',
    '  --d-warn-fill: color-mix(in srgb, var(--d-warn) 12%, var(--d-bg));',
    '}',
    `@media (prefers-color-scheme: dark) {`,
    `  .${scopeClass} {`,
    '    --d-bg: var(--tdc-surface, #040a0c);',
    '    --d-border: var(--cv-color-hex-frame, #003738);',
    '    --d-text: var(--tdc-text, #e2eae9);',
    '    --d-accent: var(--cv-color-teal, #00dadd);',
    '    --d-warn: var(--tdc-warning, #f5b75b);',
    '  }',
    '}',
    `[data-theme='dark'] .${scopeClass} {`,
    '  --d-border: var(--cv-color-hex-frame, #003738);',
    '}',
    `.${scopeClass} .d-frame { fill: var(--d-bg); stroke: var(--d-border); }`,
    `.${scopeClass} text { fill: var(--d-text); }`,
    // stateDiagram-v2 emits #000/#000000 on <path> transitions & start/end dots; scope to <path> so <mask><rect> stays untouched.
    `.${scopeClass} [fill="#0d181a"], .${scopeClass} path[fill="#000"], .${scopeClass} path[fill="#000000"] { fill: var(--d-text); }`,
    `.${scopeClass} [stroke="#0d181a"], .${scopeClass} path[stroke="#000"], .${scopeClass} path[stroke="#000000"] { stroke: var(--d-text); }`,
    `.${scopeClass} [fill="#e6f4f4"] { fill: var(--d-accent-fill); }`,
    `.${scopeClass} [stroke="#00737a"] { stroke: var(--d-accent); }`,
    `.${scopeClass} [fill="#f3ece2"] { fill: var(--d-warn-fill); }`,
    `.${scopeClass} [stroke="#9d6400"] { stroke: var(--d-warn); }`,
    // Adapt common Excalidraw/Mermaid pastel fills so classDef nodes stay legible in dark mode.
    `.${scopeClass} [fill="#e3fafc"], .${scopeClass} [fill="#99e9f2"] { fill: color-mix(in srgb, #0891b2 14%, var(--d-bg)); }`,
    `.${scopeClass} [fill="#e7f5ff"] { fill: color-mix(in srgb, #228be6 14%, var(--d-bg)); }`,
    `.${scopeClass} [fill="#b2f2bb"] { fill: color-mix(in srgb, #2f9e44 18%, var(--d-bg)); }`,
    `.${scopeClass} [fill="#d0bfff"] { fill: color-mix(in srgb, #8b5cf6 18%, var(--d-bg)); }`,
    `.${scopeClass} [fill="#fff4e6"], .${scopeClass} [fill="#ffd8a8"] { fill: color-mix(in srgb, #fd7e14 14%, var(--d-bg)); }`,
  ].join('\n');

  return `<style class="style-theme">\n${css}\n</style>`;
};

const escapeXml = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const humanizeSlug = (slug) =>
  slug
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();

const computeHash = (source) =>
  createHash('sha256')
    .update(`${PIPELINE_VERSION}\n${CLI_OPTIONS.join(' ')}\n${JSON.stringify(LIGHT_COLOR_MAP)}\n`)
    .update(source)
    .digest('hex');

const readEmbeddedHash = (svgPath) => {
  if (!existsSync(svgPath)) return null;
  const content = readFileSync(svgPath, 'utf8');
  const match = content.match(/<!--\s*source-sha256:([a-f0-9]{64})\s*-->/);
  return match ? match[1] : null;
};

const extractMetadata = (source, slug) => {
  const accTitle = source.match(/^\s*accTitle\s*:\s*(.+)$/m)?.[1]?.trim();
  const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  const frontmatterTitle = frontmatter.match(/^\s*title\s*:\s*['"]?(.+?)['"]?\s*$/m)?.[1]?.trim();
  const output = frontmatter.match(/^\s*output\s*:\s*['"]?(.+?)['"]?\s*$/m)?.[1]?.trim();

  const accDescrBlock = source.match(/^\s*accDescr\s*\{([\s\S]*?)\}/m)?.[1];
  const accDescrLine = source.match(/^\s*accDescr\s*:\s*(.+)$/m)?.[1];
  const description = (accDescrBlock ?? accDescrLine ?? '').replace(/\s+/g, ' ').trim();

  return {
    title: accTitle || frontmatterTitle || humanizeSlug(slug),
    description,
    output,
  };
};

// Restrict optional frontmatter output paths to .svg files under website/static/diagrams/.
const resolveOutputPath = (rawOutput, slug, inputPath) => {
  if (!rawOutput) return join(OUTPUT_DIR, `${slug}.svg`);
  if (isAbsolute(rawOutput)) {
    throw new Error(`${inputPath}: frontmatter "output" must be a relative path (${rawOutput})`);
  }

  const resolved = resolve(ROOT_DIR, rawOutput);
  const allowedRoot = `${resolve(OUTPUT_DIR)}${sep}`;
  if (!resolved.startsWith(allowedRoot) || extname(resolved) !== '.svg') {
    throw new Error(
      `${inputPath}: frontmatter "output" must point to a .svg file inside website/static/diagrams/ (${rawOutput})`
    );
  }
  return resolved;
};

const remapColors = (svg, colorMap) =>
  svg.replace(/((?:fill|stroke)=")(#[0-9a-fA-F]{6})(")/g, (match, prefix, hex, suffix) => {
    const replacement = colorMap[hex.toLowerCase()];
    return replacement ? `${prefix}${replacement}${suffix}` : match;
  });

// Namespace embedded @font-face families per diagram so multiple inlined SVGs never clash.
const scopeEmbeddedFonts = (svg, scopeId) => {
  const families = new Set();
  for (const match of svg.matchAll(/font-family\s*:\s*["']?([^;"']+)["']?\s*;/g)) {
    families.add(match[1].trim());
  }

  let scoped = svg;
  for (const family of families) {
    const uniqueName = `${family}-${scopeId}`;
    const escaped = escapeRegex(family);
    scoped = scoped.replace(
      new RegExp(`(font-family\\s*:\\s*)(["']?)${escaped}\\2(\\s*;)`, 'g'),
      `$1"${uniqueName}"$3`
    );
    scoped = scoped.replace(
      new RegExp(`(font-family=")([^"]*?)\\b${escaped}\\b([^"]*")`, 'g'),
      `$1$2${uniqueName}$3`
    );
  }
  return scoped;
};

const createFrameRect = (svg) => {
  const inset = FRAME_STROKE_WIDTH / 2;
  const viewBox = svg.match(/\bviewBox="[^"]*?\s+[^"]*?\s+([\d.]+)\s+([\d.]+)"/);
  const width = viewBox ? Number(viewBox[1]) - FRAME_STROKE_WIDTH : null;
  const height = viewBox ? Number(viewBox[2]) - FRAME_STROKE_WIDTH : null;
  const sizeAttrs =
    width !== null && height !== null
      ? `x="${inset}" y="${inset}" width="${width}" height="${height}"`
      : 'x="0" y="0" width="100%" height="100%"';

  return `<rect class="d-frame" ${sizeAttrs} rx="12" fill="#ffffff" stroke="#d0dad9" stroke-width="${FRAME_STROKE_WIDTH}"/>`;
};

const cleanAndAnnotateSvg = (rawSvg, { slug, hash, title, description }) => {
  const scopeClass = `diagram-${slug.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  let svg = rawSvg.trim();

  // Strip empty placeholder tags emitted by Excalidraw export.
  svg = svg.replaceAll('<metadata/>', '').replaceAll('<mask/>', '');

  svg = remapColors(svg, LIGHT_COLOR_MAP);
  svg = scopeEmbeddedFonts(svg, slug);

  const titleId = `diagram-${slug}-title`;
  const descId = `diagram-${slug}-desc`;
  const labelledBy = description ? `${titleId} ${descId}` : titleId;

  // Ensure accessible root attributes and a unique scoping class for inline <svg> usage.
  svg = svg.replace(/^<svg\b([^>]*)>/, (_match, attrs) => {
    const cleaned = attrs
      .replace(/\s+class="[^"]*"/g, '')
      .replace(/\s+role="[^"]*"/g, '')
      .replace(/\s+aria-labelledby="[^"]*"/g, '');
    return `<svg${cleaned} class="${scopeClass}" role="img" aria-labelledby="${labelledBy}">`;
  });

  const injected = [
    `<!-- ${HASH_PREFIX}${hash} -->`,
    `<title id="${titleId}">${escapeXml(title)}</title>`,
    description ? `<desc id="${descId}">${escapeXml(description)}</desc>` : '',
  ]
    .filter(Boolean)
    .join('');

  svg = svg.replace(/^<svg\b[^>]*>/, (openTag) => `${openTag}${injected}`);

  const themeStyle = buildThemeStyle(scopeClass);
  const frameRect = createFrameRect(svg);

  if (svg.includes('</defs>')) {
    svg = svg.replace('</defs>', `${themeStyle}</defs>${frameRect}`);
  } else {
    svg = svg.replace(injected, `${injected}<defs>${themeStyle}</defs>${frameRect}`);
  }

  return `${svg}\n`;
};

const renderMermaidToSvg = (inputPath) => {
  const cliArgs = ['mermaid', inputPath, '--out', '-', ...CLI_OPTIONS];
  const [command, args] = existsSync(EXCALIDRAW_BIN)
    ? [process.execPath, [EXCALIDRAW_BIN, ...cliArgs]]
    : ['npx', ['-y', EXCALIDRAW_CLI_PACKAGE, ...cliArgs]];

  return execFileSync(command, args, {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
};

const main = () => {
  const force = process.argv.includes('--force');

  if (!existsSync(SOURCE_DIR)) {
    console.log('No docs/diagrams directory found; skipping diagram build.');
    return;
  }

  const mmdFiles = readdirSync(SOURCE_DIR)
    .filter((file) => extname(file) === '.mmd')
    .sort((a, b) => a.localeCompare(b, 'en'));

  if (mmdFiles.length === 0) {
    console.log('No .mmd files found in docs/diagrams; skipping diagram build.');
    return;
  }

  mkdirSync(OUTPUT_DIR, { recursive: true });

  let built = 0;
  let skipped = 0;

  for (const file of mmdFiles) {
    const slug = basename(file, '.mmd');
    const inputPath = join(SOURCE_DIR, file);
    const source = readFileSync(inputPath, 'utf8');
    const { title, description, output } = extractMetadata(source, slug);
    const outputPath = resolveOutputPath(output, slug, inputPath);
    const hash = computeHash(source);

    if (!force && readEmbeddedHash(outputPath) === hash) {
      skipped += 1;
      continue;
    }

    mkdirSync(dirname(outputPath), { recursive: true });
    const rawSvg = renderMermaidToSvg(inputPath);
    const finalSvg = cleanAndAnnotateSvg(rawSvg, { slug, hash, title, description });

    writeFileSync(outputPath, finalSvg, 'utf8');
    built += 1;
    console.log(`Built ${outputPath}`);
  }

  console.log(`Diagrams: ${built} built, ${skipped} skipped.`);
};

main();
