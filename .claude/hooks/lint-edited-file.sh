#!/bin/bash
MAX_ATTEMPTS=3

INPUT=$(cat)
FILE_PATH=$(jq -r '.tool_input.file_path // ""' <<<"$INPUT")
SESSION_ID=$(jq -r '.session_id // "unknown"' <<<"$INPUT")

send_to_agent() {
  jq -n --arg reason "$1" '{ decision: "block", reason: $reason }'
}

case "$FILE_PATH" in
  "$CLAUDE_PROJECT_DIR"/*.ts | "$CLAUDE_PROJECT_DIR"/*.tsx | "$CLAUDE_PROJECT_DIR"/*.js | "$CLAUDE_PROJECT_DIR"/*.mjs) ;;
  *) exit 0 ;;
esac
[ -f "$FILE_PATH" ] || exit 0

ATTEMPTS_DIR="${TMPDIR:-/tmp}/claude-lint-attempts/$SESSION_ID"
ATTEMPTS_FILE="$ATTEMPTS_DIR/$(shasum <<<"$FILE_PATH" | cut -d' ' -f1)"

cd "$CLAUDE_PROJECT_DIR" || exit 0
LINT_OUTPUT=$(scripts/lint-edit.sh "$FILE_PATH" 2>&1)
LINT_EXIT_CODE=$?

if [ "$LINT_EXIT_CODE" -eq 0 ]; then
  rm -f "$ATTEMPTS_FILE"
  exit 0
fi

if [ "$LINT_EXIT_CODE" -ne 1 ]; then
  send_to_agent "ESLint could not run, so $FILE_PATH was not linted. This is not a problem with your edit. Do not change the ESLint config. Tell the user:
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
send_to_agent "Linting failed (attempt $ATTEMPT of $MAX_ATTEMPTS). Please fix these errors in $FILE_PATH:
$LINT_OUTPUT"
