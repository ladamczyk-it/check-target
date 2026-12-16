# Docs agent

What the `generate` step of `.woodpecker/docs.yml` hands Antigravity CLI (`agy`) on a release tag (`scripts/update-docs.sh`).
Owned by `cli-template` and synced to every Tool (`WEBSITE_FILES` in `scripts/sync.mjs`): edit shared files there, never in a Tool.

- `docs.md`: the prompt of the first pass, which updates `website/docs` for the release.
- `llms.md`: the prompt of the second pass, which tunes each page's SEO front matter and rewrites
  `website/static/llms.txt`. Delete it to skip the pass.
- `plugins.txt`: `agy plugin` arguments, one call per line, run before both passes, e.g.
  `install https://github.com/owner/repo` or `install name@antigravity-plugins-official`.

Per-Tool rules, never synced, live in the Tool beside them: `local-docs.md` is appended to `docs.md` and
`local-llms.md` to `llms.md` when present (e.g. pages to keep, the qoq sentence for llms.txt). Edit them in the
Tool; the agent cannot write them. Workspace-level skills for `agy` can live under `.agents/skills/<name>/SKILL.md`
in the Tool (or in `cli-template` if shared).

Prompts may use `{{TAG}}`, `{{STAMP}}`, `{{SCOPE}}`, `{{SOURCES}}` and `{{SITE_URL}}`. The script appends
the hard rules to both prompts (which files may change, the stamp, no lint/build commands, no commit); those are what
`check-docs.sh` and `publish-docs.sh` enforce, so they stay in the script.

Installed plugins and skills run inside the secretless `generate` container under `--dangerously-skip-permissions`,
so the step refuses any that bring code (`hooks.json`, `mcp_config.json`/`.mcp.json`, `"hooks"`/`"mcpServers"` in
`plugin.json`, or `allowed-tools` in `*.md`). Markdown-only skills pass.
