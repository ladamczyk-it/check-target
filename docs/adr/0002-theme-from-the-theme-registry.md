---
status: accepted, supersedes ADR-0001
---

# The Theme is installed from the Theme registry, not from GitHub

The Theme is published as `@internal/docusaurus-theme` to the Theme registry, a Verdaccio at `https://npm.adamczyk.ovh/` on the home LAN, and Docs sites pin it to an exact version. Each `website/` commits an `.npmrc` that maps `@internal` to the registry and reads the token from `${VERDACCIO_CI_TOKEN}`, so CI and laptops need the same environment variable and nothing else. This retires the GitHub `insteadOf` rewrite and `theme_read_token`, and `npm outdated` and `/qoq bump` now see new Theme versions.

## Consequences

- The CI token belongs to a Verdaccio user that can read `@internal/*` but not publish; only the maintainer's own token, kept in the Theme's `.env.local`, publishes. A leaked CI token can't poison the Theme.
- The committed `.npmrc` is also the dependency-confusion guard: without it, a machine would ask npmjs.org for `@internal/*`, a scope anyone can register.
- Installing a Docs site needs the LAN. Off it, only `@internal/*` installs fail.
- The `@internal` scope, not `@ladamczyk`, because `@ladamczyk/*` is published on npmjs and a scope can map to one registry only.
