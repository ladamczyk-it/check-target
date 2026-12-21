import { getNoRestrictedImportsPaths } from '@ladamczyk/qoq-oxlint-js';

import { websiteEslint } from './qoq.website.js';

const rules = {
  'eslint/no-restricted-imports': ['warn', { paths: getNoRestrictedImportsPaths() }],
};

export default {
  stats: true,
  learning: true,
  format: { sources: ['.'] },
  knip: {
    workspaces: {
      '.': {
        entry: ['./src/index.{js,ts}', './src/cli.{js,ts}'],
        project: './src/**/*.{js,ts}',
      },
      // Knip's Docusaurus plugin rewrites the Theme's scoped name to a package that does not exist
      website: {
        ignoreDependencies: [
          '@internal/docusaurus-theme-docusaurus-theme',
          // Not imported here; pinned so Template bumps reach Tools that import it
          '@docusaurus/theme-common',
        ],
      },
    },
    ignore: [
      '**/rolldown.config.js',
      '**/vitest.config.js',
      'oxfmt.config.ts',
      'oxlint.config.ts',
      'qoq.config.js',
      'qoq.website.js',
      'scripts/build-targets.mjs',
      'scripts/postinstall.mjs',
    ],
    ignoreDependencies: [
      'rolldown',
      'dotenv',
      '@commitlint/cli',
      '@ladamczyk/qoq-utils',
      '@mdn/browser-compat-data',
      'picocolors',
      'cac',
    ],
  },
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-js',
        files: ['src/**/*.ts', 'website/src/**/*.{ts,tsx}', 'website/docusaurus.config.ts'],
        rules,
      },
      {
        template: 'qoq-oxlint-ts',
        files: ['src/**/*.ts', 'website/src/**/*.{ts,tsx}', 'website/docusaurus.config.ts'],
        rules,
      },
      ...websiteEslint,
    ],
  },
  justifyDisable: {
    severity: 'error',
  },
};
