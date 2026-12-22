// One qoq per repo: the root qoq.config.js spreads this in, the website has no linter of its own.
export const websiteEslint = [
  {
    template: 'qoq-oxlint-ts-react',
    files: ['website/src/**/*.{ts,tsx}', 'website/docusaurus.config.ts'],
  },
];
