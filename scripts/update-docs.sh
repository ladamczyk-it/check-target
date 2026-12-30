#!/usr/bin/env bash
# Syncs website/docs with the Tool's release tag (CI_COMMIT_TAG): when the Docs stamp
# trails the tag, Antigravity CLI (agy) updates the gap. Matching or newer stamps never reach agy.
set -euo pipefail

phase="${1:-}"
case "$phase" in
  install | freeze | generate) ;;
  *) echo "usage: update-docs.sh <install|freeze|generate>" >&2; exit 1 ;;
esac

tag="${CI_COMMIT_TAG:-}"
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "CI_COMMIT_TAG must match vX.Y.Z" >&2; exit 1; }

file=website/docs/index.mdx
# freeze runs after generate, which has already set the working-tree stamp to the tag: only HEAD still holds the old one
read_index() { if [ "$phase" = freeze ]; then git show "HEAD:$file"; else cat "$file"; fi; }
# same Docs-stamp grep as check-docs.sh and publish-docs.sh; keep the three in step
stamps=$(read_index | grep -o 'verified against \*\*`[^`]*` v[0-9.]*' | grep -o 'v[0-9.]*$' || true)
[ -n "$stamps" ] && [ "$(printf '%s\n' "$stamps" | wc -l)" -eq 1 ] || { echo "$file must carry exactly one Docs stamp" >&2; exit 1; }
stamp="$stamps"

# tag <= stamp: the highest of the two by version order is the stamp
if [ "$(printf '%s\n%s\n' "${stamp#v}" "${tag#v}" | sort -V | tail -n1)" = "${stamp#v}" ]; then
  echo "$tag <= $stamp, skip"
  exit 0
fi

echo "$stamp -> $tag, updating"

# Each phase runs in its own docs.yml step and holds only the token it needs. Same-uid code can read
# a parent's /proc/<pid>/environ, so a token the phase refuses must be absent from the step, not unset here.
case "$phase" in
  install) requires=VERDACCIO_CI_TOKEN; refuses="GITHUB_TOKEN" ;;
  freeze) requires=""; refuses="VERDACCIO_CI_TOKEN GITHUB_TOKEN" ;;
  generate) requires=""; refuses="VERDACCIO_CI_TOKEN GITHUB_TOKEN" ;;
esac
for required in $requires; do
  [ -n "${!required:-}" ] || { echo "$required is required by the $phase phase" >&2; exit 1; }
done
for refused in $refuses; do
  [ -z "${!refused:-}" ] || { echo "$refused must not be set in the $phase phase" >&2; exit 1; }
done

if [ "$phase" = install ]; then
  # npm substitutes ${VERDACCIO_CI_TOKEN} in website/.npmrc from its own environment
  npm ci --prefix website --ignore-scripts
  exit 0
fi

if [ "$phase" = freeze ]; then
  # the frozen version is the one being replaced, so it is named after the stamp's major
  stamp_major="${stamp#v}"; stamp_major="${stamp_major%%.*}"
  tag_major="${tag#v}"; tag_major="${tag_major%%.*}"
  # same freeze rule as publish-docs.sh, which checks it again from the clone; keep both in step
  # v0.0.0 is the never-documented sentinel: nothing to freeze, and no such tag to diff
  if [ "$stamp" != v0.0.0 ] && [ "$stamp_major" != "$tag_major" ]; then
    # docs:version copies website/docs, which already holds generate's pages: freeze HEAD's, then put those back.
    # The copy goes outside the repo, as check-docs.sh rejects untracked files outside the docs paths.
    aside=$(mktemp -d)
    mv website/docs "$aside/docs"
    git checkout HEAD -- website/docs
    npm run docusaurus --prefix website -- docs:version "$stamp_major.x"
    rm -rf website/docs
    mv "$aside/docs" website/docs
  fi
  exit 0
fi

# generate: CI mounts agy at /usr/local/bin/agy; install on demand only when absent (after skip).
if ! command -v agy >/dev/null 2>&1; then
  curl -fsSL https://antigravity.google/cli/install.sh | bash
  export PATH="$HOME/.local/bin:$PATH"
fi

# agy gets no git credential: the range is written here, outside the repo, for it to read
notes=$(mktemp -d)
if [ "$stamp" = v0.0.0 ]; then
  scope="The docs have never been verified against a release: document $tag from scratch, using CHANGELOG.md for its history."
else
  git log "$stamp..$tag" > "$notes/log.txt"
  git diff "$stamp..$tag" > "$notes/diff.patch"
  scope="The docs were last verified against $stamp; the release is $tag. The release range $stamp..$tag is in $notes/log.txt (git log) and $notes/diff.patch (git diff); read those and CHANGELOG.md to see exactly what changed, and limit your content changes to that gap: do not touch or rewrite anything it does not affect."
fi

sources=""
for doc in README.md CLAUDE.md AGENTS.md; do
  [ -f "$doc" ] && sources="$sources$doc, "
done
for dir in src/ packages/ skills/; do
  [ -d "$dir" ] && sources="$sources$dir, "
done
sources="${sources%, }"

# the Theme's createConfig serves every Tool from https://<repo>.adamczyk.ovh
site_url="https://${CI_REPO_NAME:-$(basename "$PWD")}.adamczyk.ovh"

# The prompts' prose is .docs-agent/*.md, synced from cli-template. The rules are what check-docs.sh
# and publish-docs.sh enforce, so they live here and close every prompt.
agent=.docs-agent
[ -f "$agent/docs.md" ] || { echo "$agent/docs.md is missing: sync it from cli-template" >&2; exit 1; }
rules="You may write only .md under website/docs, .mmd under docs/diagrams, and the file website/static/llms.txt; in index.mdx change only the stamp line. Never touch website/src/pages: those Static pages belong to the maintainer.
Pages are plain Docusaurus Markdown: no raw HTML tags, no JSX or MDX components, and no javascript:, data: or vbscript: links; code samples in fenced blocks are fine.
Front matter holds plain YAML strings and lists only, no backslashes, and no key containing mdx.
Write lint-clean Markdown; do not run formatting, linting, or website build commands, as the script formats, checks, and builds your changes after you finish.
Do not commit or push: the script commits after you finish."
# $2, the Tool's own .docs-agent/local-*.md, is appended when present: sync never writes or deletes it
render() {
  local text
  text=$(cat "$1")
  if [ -f "${2:-}" ]; then text+=$'\n\n'$(cat "$2"); fi
  text=${text//"{{TAG}}"/$tag}
  text=${text//"{{STAMP}}"/$stamp}
  text=${text//"{{SCOPE}}"/$scope}
  text=${text//"{{SOURCES}}"/$sources}
  text=${text//"{{SITE_URL}}"/$site_url}
  printf '%s\n%s' "$text" "$rules"
}

# plugins.txt: one `agy plugin` call per line, split on whitespace and never evaluated
if [ -f "$agent/plugins.txt" ]; then
  while read -r line || [ -n "$line" ]; do
    case "$line" in '' | '#'*) continue ;; esac
    read -ra plugin_args <<< "$line"
    agy plugin "${plugin_args[@]}"
  done < "$agent/plugins.txt"
fi
# A plugin's hooks, MCP servers or custom agents can run code or widen tools, and a skill's allowed-tools
# grants tools past the session policy, so only Markdown-only skills may stay installed.
skill_roots=()
for dir in "$HOME/.gemini/config" "$HOME/.gemini/antigravity/skills" "$HOME/.gemini/antigravity-cli/skills" .agents .agent; do
  [ -d "$dir" ] && skill_roots+=("$dir")
done
if [ "${#skill_roots[@]}" -gt 0 ]; then
  if [ -n "$(find "${skill_roots[@]}" \( -name hooks.json -o -name mcp_config.json -o -name .mcp.json -o -name mcp.json \) -print -quit)" ] \
    || grep -rqE --include=plugin.json '"(hooks|mcpServers)"' "${skill_roots[@]}" \
    || grep -rqE --include='*.md' '^allowed-tools:' "${skill_roots[@]}"; then
    echo "an installed plugin or skill brings hooks, MCP servers or allowed-tools; only Markdown skills may run here" >&2
    exit 1
  fi
fi

# Settings for this session only (never saved):
# - --dangerously-skip-permissions avoids headless soft-denials in containers where the OS sandbox is unavailable.
# - allowNonWorkspaceAccess=true with read_file($notes) lets agy read the notes dir outside the repo,
#   while deny rules protect non-docs repo paths (check-docs.sh and publish-docs.sh remain the hard gates).
agy_settings=$(node -e '
  const [notes] = process.argv.slice(1);
  console.log(JSON.stringify({
    allowNonWorkspaceAccess: true,
    disableSlashCommands: false,
    permissions: {
      allow: [`read_file(${notes})`],
      deny: [
        "write_file(.git)",
        "write_file(.woodpecker)",
        "write_file(scripts)",
        "write_file(.docs-agent)",
        "write_file(website/src)"
      ]
    }
  }));
' "$notes")

# agy -p may exit 0 even when edits are incomplete, so its exit code proves nothing; the gates that follow are the check.
# Two passes: the docs first, then SEO and llms.txt over the finished pages (skipped without llms.md).
agy --dangerously-skip-permissions --settings "$agy_settings" -p "$(render "$agent/docs.md" "$agent/local-docs.md")"
if [ -f "$agent/llms.md" ]; then
  agy --dangerously-skip-permissions --settings "$agy_settings" -p "$(render "$agent/llms.md" "$agent/local-llms.md")"
fi
