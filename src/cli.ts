#!/usr/bin/env node

import { run } from './index.ts';

const { stdout, stderr, code } = await run(process.argv.slice(2));

if (stderr) {
  process.stderr.write(stderr);
}
process.stdout.write(stdout, () => process.exit(code));
