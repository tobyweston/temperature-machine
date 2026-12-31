#!/bin/bash
# Builds the site and commits it on top of the gh-pages branch. Only goes live with --push.
set -euo pipefail
cd "$(dirname "$0")"

npm run build
git fetch --quiet origin gh-pages

branch=$(mktemp -d)
trap 'git worktree remove --force "$branch"' EXIT
git worktree add --quiet --detach "$branch" origin/gh-pages

rsync --archive --delete --exclude .git target/site/ "$branch/"
git -C "$branch" add --all
if git -C "$branch" diff --cached --quiet; then echo "Nothing to publish"; exit; fi
git -C "$branch" diff --cached --shortstat

if [ "${1:-}" = "--push" ]; then
  git -C "$branch" commit --quiet --message "Publish site from $(git rev-parse --short HEAD)"
  git -C "$branch" push origin HEAD:gh-pages
else
  echo "Not published. Run again with --push to put it live."
fi
