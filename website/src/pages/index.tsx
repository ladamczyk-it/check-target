import type { ReactNode } from 'react';

import Head from '@docusaurus/Head';
import Link from '@docusaurus/Link';
import { HomePage } from '@internal/docusaurus-theme/HomePage';
import frame from '@internal/docusaurus-theme/terminal-window.module.css';
import { TerminalWindow } from '@internal/docusaurus-theme/TerminalWindow';

const TITLE = 'Check Target — Browserslist to TypeScript target CLI';

const DESCRIPTION =
  'Match your TypeScript compilerOptions.target to Browserslist coverage and configurable thresholds, with MDN BCD caveats, source links and a CI gate.';

const FEATURES = [
  {
    title: 'Threshold-driven TS target',
    description: (
      <>
        Resolves the highest safe <code>ES20xx</code> target covering your Browserslist audience at
        a configurable threshold (default <code>95%</code>), without letting tiny legacy outliers
        hold back your build.
      </>
    ),
  },
  {
    title: 'CI-updated MDN BCD feed',
    description: (
      <>
        The compatibility matrix is rebuilt from latest <code>@mdn/browser-compat-data</code> and
        served at <Link href="https://check-target.adamczyk.ovh/targets.json">/targets.json</Link>,
        synced on install with an offline fallback bundled inside the package.
      </>
    ),
  },
  {
    title: 'Caveats, sources & CI gate',
    description: (
      <>
        Checks <code>tsconfig.json</code> with <code>--check</code>, warns on <code>noEmit</code>{' '}
        bundlers and opaque engines, links MDN/TC39/bug sources inline, and exposes{' '}
        <Link href="https://check-target.adamczyk.ovh/llms.txt">llms.txt</Link> plus{' '}
        <code>--json</code>.
      </>
    ),
  },
];

const OPENER = (
  <>
    TypeScript&apos;s <code>target</code> doesn&apos;t read your <code>browserslist</code>. Check
    Target evaluates your project&apos;s browser audience against MDN compatibility data and a
    coverage threshold, proposes the latest safe <code>ES20xx</code> target, and spells out every
    engine caveat and source link.
  </>
);

const Home = (): ReactNode => (
  <HomePage
    features={FEATURES}
    heading="Check Target: Browserslist to TypeScript target"
    install="npx -y @ladamczyk/check-target"
    opener={OPENER}
  >
    <Head>
      <title>{TITLE}</title>
      <meta content={DESCRIPTION} name="description" />
      <meta content={TITLE} property="og:title" />
      <meta content={DESCRIPTION} property="og:description" />
    </Head>
    <TerminalWindow label="check-target analyzing a frontend project">
      <div className={frame.terminal}>
        <div className={frame.prompt}>$ npx -y @ladamczyk/check-target --check</div>
        <div>Suggested TypeScript target: ES2024 (threshold &gt;= 95%, mode: config-relative)</div>
        <div>Within browserslist: 100.00% (list total: 77.45% in global)</div>
        <div>Current target: ES2023 [CAN UPGRADE] — safely upgrade to ES2024</div>
        <div>Next target ES2025: 85.24% (blocked by Safari on iOS; RegExp modifiers)</div>
      </div>
    </TerminalWindow>
  </HomePage>
);

export default Home;
