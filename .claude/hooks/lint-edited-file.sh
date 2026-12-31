#!/bin/bash
MAX_ATTEMPTS=3
HAS_LINT_ERRORS=1
HAS_TYPE_ERRORS=3

INPUT=$(cat)
FILE_PATH=$(jq -r '.tool_input.file_path // ""' <<<"$INPUT")
SESSION_ID=$(jq -r '.session_id // "unknown"' <<<"$INPUT")

send_to_agent() {
  jq -n --arg reason "$1" '{ decision: "block", reason: $reason }'
}

shared_git_folder() {
  git -C "$1" rev-parse --path-format=absolute --git-common-dir 2>/dev/null
}

[ -f "$FILE_PATH" ] || exit 0
FOLDER=$(dirname "$FILE_PATH")
REPOSITORY=$(shared_git_folder "$FOLDER")
[ -n "$REPOSITORY" ] && [ "$REPOSITORY" = "$(shared_git_folder "$CLAUDE_PROJECT_DIR")" ] || exit 0
CHECKOUT=$(git -C "$FOLDER" rev-parse --show-toplevel 2>/dev/null)
[ -n "$CHECKOUT" ] || exit 0
FILE_PATH="$CHECKOUT/$(git -C "$FOLDER" rev-parse --show-prefix)$(basename "$FILE_PATH")"

cd "$CHECKOUT" || exit 0
export PATH="$PWD/node_modules/.bin:$PATH"

CHECKOUTS="${TMPDIR:-/tmp}/claude-edited-checkouts/${SESSION_ID#codex-}"
if ! grep -qxF "$CHECKOUT" "$CHECKOUTS" 2>/dev/null; then
  mkdir -p "$(dirname "$CHECKOUTS")" && echo "$CHECKOUT" >>"$CHECKOUTS"
fi
scripts/watch-tests.sh >/dev/null 2>&1

oxfmt --write --no-error-on-unmatched-pattern "$FILE_PATH" >/dev/null 2>&1

case "$FILE_PATH" in
  *.ts | *.tsx | *.js | *.mjs) ;;
  *) exit 0 ;;
esac

ATTEMPTS_DIR="${TMPDIR:-/tmp}/claude-lint-attempts/$SESSION_ID"
ATTEMPTS_FILE="$ATTEMPTS_DIR/$(shasum <<<"$FILE_PATH" | cut -d' ' -f1)"

LINT_OUTPUT=$(tsx scripts/validate-change/src/cli/check-edit.ts "$FILE_PATH" 2>&1)
LINT_EXIT_CODE=$?
LINT_OUTPUT=$(sed $'s/\x1b\\[[0-9;]*m//g' <<<"$LINT_OUTPUT")

if [ "$LINT_EXIT_CODE" -eq 0 ]; then
  rm -f "$ATTEMPTS_FILE"
  exit 0
fi

if [ "$LINT_EXIT_CODE" -eq "$HAS_TYPE_ERRORS" ]; then
  send_to_agent "The projects $FILE_PATH belongs to have type errors, shown below with any lint errors. They may be in other files, or expected until a change is finished, and some lint errors may follow from them. Fix them before committing:
$LINT_OUTPUT"
  exit 0
fi

if [ "$LINT_EXIT_CODE" -ne "$HAS_LINT_ERRORS" ]; then
  send_to_agent "The checks could not run, so $FILE_PATH was not fully checked. This is not a problem with your edit. Do not change the lint or TypeScript config. If this checkout has no node_modules, run npm ci in it. Otherwise, tell the user:
$LINT_OUTPUT"
  exit 0
fi

ATTEMPT=$(($(cat "$ATTEMPTS_FILE" 2>/dev/null || echo 0) + 1))

if [ "$ATTEMPT" -ge "$MAX_ATTEMPTS" ]; then
  rm -f "$ATTEMPTS_FILE"
  send_to_agent "CRITICAL: $FILE_PATH has failed linting $MAX_ATTEMPTS times. STOP. Do not edit it again. Report these errors to the user and ask for help:
$LINT_OUTPUT"
  exit 0
fi

mkdir -p "$ATTEMPTS_DIR" && echo "$ATTEMPT" >"$ATTEMPTS_FILE"
send_to_agent "Oxlint found problems (attempt $ATTEMPT of $MAX_ATTEMPTS). Please fix these errors in $FILE_PATH:
$LINT_OUTPUT"
