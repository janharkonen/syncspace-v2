#!/usr/bin/env bash
# Runs after Claude edits a file: lint-fix and format just that file.
file=$(jq -r '.tool_input.file_path // empty')
[[ -z "$file" || ! -f "$file" ]] && exit 0

cd "$CLAUDE_PROJECT_DIR" || exit 0

case "$file" in
  *.ts|*.tsx|*.js|*.jsx|*.mjs|*.cjs)
    # Exit code 2 sends stderr back to Claude so it fixes the remaining lint errors
    if ! out=$(node_modules/.bin/oxlint --fix "$file" 2>&1); then
      echo "$out" >&2
      node_modules/.bin/oxfmt --write "$file" >/dev/null 2>&1
      exit 2
    fi
    ;;
esac

case "$file" in
  *.ts|*.tsx|*.js|*.jsx|*.mjs|*.cjs|*.json|*.jsonc|*.css|*.md)
    node_modules/.bin/oxfmt --write "$file" >/dev/null 2>&1
    ;;
esac
exit 0
