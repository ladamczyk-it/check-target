import { getNoRestrictedImportsPaths } from '@ladamczyk/qoq-eslint-v9-js';

import { websiteEslint } from './qoq.website.js';

const rules = {
  'no-restricted-imports': [1, { paths: getNoRestrictedImportsPaths() }],
};

export default {
  stats: true,
  learning: true,
  prettier: { sources: ['.'] },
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
      'eslint.config.js',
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
  eslint: [{ template: 'qoq-eslint-v9-ts', files: ['src/**/*.ts'], rules }, ...websiteEslint],
};
