# CLI template

The source of truth for shared configuration, dependencies and docs tooling of the `@ladamczyk` CLIs.

## Language

**Template**:
This repository: the shared files and dependency versions every Tool is kept in line with.
_Avoid_: base, boilerplate

**Tool**:
One `@ladamczyk` CLI repository that receives the Template through sync (outdated, skillslint, structurelint, justify-disable).
_Avoid_: consumer, target, CLI repo

**Template sync**:
The pull request that brings a Tool's shared files and dependency versions in line with the Template.
_Avoid_: propagation, update PR

**Theme**:
The shared look of every Docs site and the Personal site — styling, fonts, page chrome and site configuration — extracted from the Personal site.
_Avoid_: skin, preset

**Personal site**:
adamczyk.ovh: the CV and services in one site; the Theme's origin and one of its consumers.
_Avoid_: cv site, main site, homepage

**Theme registry**:
The private npm registry on the home LAN that serves the Theme to every Docs site and to CI.
_Avoid_: nexus, npm mirror

**Docs site**:
A Tool's own documentation website, served on its own subdomain.
_Avoid_: website, docs portal

**Docs-enabled Tool**:
A Tool that has opted in to a Docs site; only these receive the Docs site files in a Template sync.
_Avoid_: migrated tool

**Static pages**:
The hand-written pages of a Docs site, the homepage among them; owned by the maintainer and never regenerated.
_Avoid_: landing, marketing pages

**Generated docs**:
The documentation pages a Docs site regenerates from a Tool's release history and internal documentation on each release.
_Avoid_: AI docs, auto docs

**Docs stamp**:
The release version the Generated docs were last verified against.
_Avoid_: docs version, verified line

**Frozen version**:
A read-only snapshot of the Generated docs kept for a previous major release.
_Avoid_: archive, old docs
