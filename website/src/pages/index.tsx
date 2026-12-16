import type { ReactNode } from 'react';

import { HomePage } from '@internal/docusaurus-theme/HomePage';
import frame from '@internal/docusaurus-theme/terminal-window.module.css';
import { TerminalWindow } from '@internal/docusaurus-theme/TerminalWindow';

const FEATURES = [
  {
    title: 'Threshold-driven TS target',
    description:
      'Resolves the highest safe ES20xx target covering your target audience (default 95%).',
  },
  {
    title: 'CI-updated BCD source',
    description:
      'Targets matrix rebuilt from MDN browser-compat-data and synced via postinstall with offline fallback.',
  },
  {
    title: 'Honest engine caveats',
    description:
      'Surfaces syntax vs. lib gaps, bundler overrides, opaque engines, and next-target blockers.',
  },
];

const OPENER =
  'Match your TypeScript compilerOptions.target to your Browserslist audience, configurable threshold, and engine support caveats.';

const Home = (): ReactNode => (
  <HomePage
    features={FEATURES}
    install="npm install --save-dev @ladamczyk/check-target"
    opener={OPENER}
  >
    <TerminalWindow label="check-target analyzing a project">
      <div className={frame.terminal}>
        <div className={frame.prompt}>$ npx check-target --check</div>
        <div>Suggested TypeScript target: ES2024 (threshold &gt;= 95%)</div>
      </div>
    </TerminalWindow>
  </HomePage>
);

export default Home;
