---
status: superseded by ADR-0002
---

# The Theme is a git dependency pinned to a tag, not an npm package

The Theme lives in its own private repository (`ladamczyk-it/docusaurus-theme`) and Docs sites install it as `github:ladamczyk-it/docusaurus-theme#vX.Y.Z`, building it on install through its `prepare` script. Publishing it to npm, public or restricted, was rejected: public exposes nothing secret but was not wanted, restricted puts an npm token into every pipeline. The cost is that `npm outdated` and `/qoq bump` never see a new Theme tag, so a Theme upgrade is a hand edit of the tag in the Template, and every CI step that installs a Docs site needs GitHub credentials (`url.insteadOf` with `GITHUB_TOKEN`).
