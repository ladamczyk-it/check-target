#!/usr/bin/env bash
# The `check` step: gates the docs the generate step wrote. It holds no secret, so the
# code that formatting and building run from agy's pages can reach none.
set -euo pipefail

# same seven docs paths as publish-docs.sh; keep the two lists in step
docs_paths=(website/docs website/versioned_docs website/versioned_sidebars website/versions.json website/static/llms.txt docs/diagrams website/static/diagrams)

if [ -z "$(git status --porcelain --untracked-files=all -- "${docs_paths[@]}")" ]; then
  echo "no docs change, skip"
  exit 0
fi

existing_paths=()
for path in "${docs_paths[@]}"; do
  [ -e "$path" ] && existing_paths+=("$path")
done
if [ -n "$(find "${existing_paths[@]}" -type l)" ]; then
  echo "a symlink is under the docs paths" >&2
  exit 1
fi

# agy may write only .md pages, the stamp in index.mdx, .mmd sources under docs/diagrams, and llms.txt;
# compiled SVGs in website/static/diagrams are produced below by check-docs.sh, and the other three paths are the freeze's
while IFS= read -r -d '' entry; do
  path="${entry:3}"
  case "$path" in
    website/docs/index.mdx | website/docs/*.md | website/versioned_docs/* | website/versioned_sidebars/* | website/versions.json | website/static/llms.txt | docs/diagrams/*.mmd) ;;
    *) echo "$path: only .md pages, website/docs/index.mdx, docs/diagrams/*.mmd and website/static/llms.txt may change" >&2; exit 1 ;;
  esac
  [ -f "$path" ] || { echo "$path: not a regular file" >&2; exit 1; }
done < <(git status --porcelain -z --untracked-files=all -- "${docs_paths[@]}")

# llms.txt (https://llmstxt.org) must open with its one required element, the H1 naming the Tool
llms=website/static/llms.txt
[ ! -e "$llms" ] || [ "$(head -c 2 "$llms")" = "# " ] || { echo "$llms must start with a '# <Tool>' heading" >&2; exit 1; }

# qoq and the Oxlint templates qoq.website.js loads come from the root node_modules; check holds no secret, and --ignore-scripts skips husky's prepare
npm ci --ignore-scripts --no-audit --no-fund
npm run build --if-present
npm rebuild --ignore-scripts
npm run qoq:fix

tag="${CI_COMMIT_TAG:-}"
# same Docs-stamp grep as update-docs.sh and publish-docs.sh; keep the three in step
stamps=$(grep -o 'verified against \*\*`[^`]*` v[0-9.]*' website/docs/index.mdx | grep -o 'v[0-9.]*$' || true)
[ -n "$tag" ] && [ "$stamps" = "$tag" ] || { echo "website/docs/index.mdx must carry exactly one Docs stamp, $tag" >&2; exit 1; }

npm run qoq:check
if [ -n "$(git status --porcelain --untracked-files=all -- docs/diagrams)" ]; then
  npm run diagrams:build
fi
npm run build --prefix website

outside=$(git status --porcelain --untracked-files=all -- . "${docs_paths[@]/#/:!}")
[ -z "$outside" ] || { printf 'files outside the docs paths changed:\n%s\n' "$outside" >&2; exit 1; }
