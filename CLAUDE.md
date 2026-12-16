<!-- qoq:discovery -->

- test (full suite): `npm test`
- test (one file): `npm test -- {file}`
- build: `npm run build`
- runner: vitest, globals off, no React

<!-- /qoq:discovery -->

# check-target

Suggests the latest safe TypeScript `compilerOptions.target` from Browserslist coverage, threshold, and MDN BCD engine caveats.
The CI pipeline publishes `website/static/targets.json` to `https://check-target.adamczyk.ovh/targets.json`, which `postinstall` fetches with a bundled `lib/targets.fallback.json` fallback.
