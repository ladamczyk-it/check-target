# Contributing Guidelines

Thanks for taking the time to contribute.

## Table of Contents

- [Ways to Contribute](#ways-to-contribute)
- [Reporting Security Issues](#reporting-security-issues)
- [Template-Synced Files](#template-synced-files)
- [Opening an Issue](#opening-an-issue)
- [Local Setup](#local-setup)
- [Making Changes and Verification](#making-changes-and-verification)
- [Commit Messages](#commit-messages)
- [Submitting Pull Requests](#submitting-pull-requests)
- [Code Review](#code-review)

## Ways to Contribute

- **Bug reports** using the Bug report issue form
- **Feature requests** using the Feature request issue form
- **Documentation** fixes and clarifications
- **Pull requests** for bug fixes, tests, or agreed-upon features

## Reporting Security Issues

Read [SECURITY.md](./SECURITY.md). **Do not** open a public issue or pull request for security vulnerabilities.

## Template-Synced Files

Shared configuration files, community templates, and selected workflows in this repository are synced from the maintainer's template repository via `chore/template-sync` pull requests.

If you need to change a synced file (for example, linter/formatter config, `.github/ISSUE_TEMPLATE/*`, `.github/pull_request_template.md`, `CONTRIBUTING.md`, or `SECURITY.md`), call it out in an issue or PR so the change can be made at the source instead of being overwritten by the next sync.

## Opening an Issue

- Check whether the issue still reproduces on the **latest version**.
- **Search existing issues** first to avoid duplicates. Use reactions to upvote an existing issue instead of commenting "+1".
- Complete the relevant **issue form** (Bug report or Feature request) with clear, reproducible details.
- Format code, commands, and logs in fenced Markdown code blocks.

For **feature requests**, describe the problem you are trying to solve and the proposed outcome. Not all requests will be accepted, as we prefer to keep scope focused; for larger changes, open an issue before writing code.

## Local Setup

1. Fork and clone the repository.
2. Check the supported Node.js and npm versions in `package.json` (`engines`).
3. Install dependencies:

   ```sh
   npm ci
   ```

## Making Changes and Verification

Check `package.json` scripts (and `CLAUDE.md`, if present) for repository-specific commands.

Before pushing or opening a pull request, run the repository's verification checks:

- When configured, run `npm run husky:pre-push` (this is also run by the `pre-push` Git hook).
- Otherwise, run the repository's lint, format, test, and build scripts from `package.json`.

Keep changes minimal, follow existing code style and conventions, and add or update tests and documentation when behavior changes.

## Commit Messages

Use [Conventional Commits](https://www.conventionalcommits.org/):

- `fix: ...` for bug fixes
- `feat: ...` for new features
- `docs: ...` for documentation changes
- `refactor: ...`, `test: ...`, `chore: ...` for internal changes
- Add `!` after the type/scope or a `BREAKING CHANGE:` footer for breaking changes

Most repositories enforce this with `commitlint` via the `commit-msg` hook and use commit history to drive releases and changelogs.

## Submitting Pull Requests

- Branch from and target the repository's default branch.
- **Keep PRs small and focused** — one bug fix or feature per pull request. Avoid unrelated refactors or reformatting.
- Fill out the pull request template and reference related issues (for example, `Fixes #123`).
- Keep CI checks green and resolve merge conflicts.
- By submitting a contribution, you agree that it will be licensed under this repository's license.

## Code Review

- Review the code, not the author. Keep feedback clear, specific, and constructive.
- Treat critique of code as a way to improve the project, not as personal criticism.
