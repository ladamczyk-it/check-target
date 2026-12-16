---
sidebar_label: 'Command line'
sidebar_position: 2
title: 'CLI flags and exit codes'
description: 'All CLI options, threshold modes, Browserslist overrides, and CI exit codes for @ladamczyk/check-target.'
---

# Command line

```bash
check-target [dir] [options]
```

`[dir]` defaults to the current working directory.

## Options

| Flag                          | Default  | Description                                                                        |
| ----------------------------- | -------- | ---------------------------------------------------------------------------------- |
| `-t, --threshold <pct>`       | `95`     | Minimum coverage percentage required (`0`–`100`).                                  |
| `-q, --query <query>`         | —        | Browserslist query string (overrides project config for what-if checks).           |
| `-c, --config <path>`         | —        | Path to a custom Browserslist config file.                                         |
| `-e, --env <name>`            | —        | Browserslist environment section to evaluate.                                      |
| `-r, --region <code\|global>` | `global` | Country/region code for `caniuse-lite` coverage (e.g., `PL`, `US`).                |
| `-s, --stats <path>`          | —        | Path to a custom `browserslist-stats.json` file.                                   |
| `-g, --global`                | `false`  | Evaluate against all global traffic instead of local config.                       |
| `--check`                     | `false`  | Exit `1` if `tsconfig.json` `target` or ES `lib` exceeds the suggested target.     |
| `--strict`                    | `false`  | With `--check`, also exit `1` if `tsconfig.json` lags behind the suggested target. |
| `--json`                      | `false`  | Emit structured JSON (`ICheckTargetResult`).                                       |
| `--refresh`                   | `false`  | Re-download `targets.json` from `https://check-target.adamczyk.ovh/targets.json`.  |
| `-h, --help`                  | —        | Display help text.                                                                 |
| `-v, --version`               | —        | Display version number.                                                            |

## What-if overrides

Test dropping a browser or version without editing `package.json`:

```bash
npx -y @ladamczyk/check-target --query "defaults, not < 1%, not ios_saf > 0"
npx -y @ladamczyk/check-target --query "defaults, not < 1%, not ios_saf 18.5-18.7"
```

## Exit codes

- `0`: Success, or skipped because no `browserslist` config was found (and no explicit `--query` / `--global` / `--region` / `--stats` flag was passed), or `--check` passed.
- `1`: `--check` failed (`tsconfig.json` `target`/`lib` exceeds suggested target, or lags behind with `--strict`), or invalid arguments/input.
