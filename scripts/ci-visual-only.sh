#!/usr/bin/env bash
# Exit 0 only for an ancestor-to-descendant diff of existing visual/docs files and proven presentation JSX.
# Any missing history, unexpected status, symlink, or unknown path means full tests.
set -euo pipefail
base=${1:-}
head=${2:-}
[[ "$base" =~ ^[a-f0-9]{40}$ && "$head" =~ ^[a-f0-9]{40}$ ]] || exit 1
git merge-base --is-ancestor "$base" "$head" || exit 1
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
changes=$(mktemp)
trap 'rm -f "$changes"' EXIT
git diff --name-status -z --no-renames "$base" "$head" -- > "$changes" || exit 1
seen=false
while IFS= read -r -d '' status; do
  IFS= read -r -d '' path || exit 1
  [[ "$status" == M ]] || exit 1
  # Only ordinary, non-executable tracked files; never symlinks or submodules.
  for revision in "$base" "$head"; do
    entry=$(git ls-tree "$revision" -- "$path") || exit 1
    [[ "$entry" == "100644 blob "* ]] || exit 1
  done
  case "$path" in
    src/*.css|docs/*.md|README.md) ;;
    src/*.jsx|src/*.tsx) node "$script_dir/ci-visual-jsx.mjs" "$base" "$head" "$path" || exit 1 ;;
    *) exit 1 ;;
  esac
  seen=true
done < "$changes"
[[ "$seen" == true ]]
