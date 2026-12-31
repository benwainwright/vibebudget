#!/bin/bash
INPUT=$(cat)
SESSION_ID=$(jq -r '.session_id // "unknown"' <<<"$INPUT")
EVENT=$(jq -r '.hook_event_name // "unknown"' <<<"$INPUT")
STATES="${TMPDIR:-/tmp}/claude-test-reports"
CHECKOUTS="${TMPDIR:-/tmp}/claude-edited-checkouts/$SESSION_ID"
RESULTS=node_modules/.cache/passed-tests

report_checkout() {
  cd "$1" 2>/dev/null && [ -d "$RESULTS" ] || return
  STATE="$STATES/$SESSION_ID-$EVENT-$(shasum <<<"$1" | cut -d' ' -f1).json"
  if [ -f "$STATE" ] && [ -z "$(find "$RESULTS" -name '*.json' -newer "$STATE" | head -1)" ]; then
    return
  fi
  PATH="$PWD/node_modules/.bin:$PATH" tsx scripts/validate-change/src/cli/report-failures.ts "$STATE" 2>/dev/null
}

START=$(cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}" && pwd -P) || exit 0
REPORT=$(
  { echo "$START"; cat "$CHECKOUTS" 2>/dev/null; } | sort -u | while IFS= read -r CHECKOUT; do
    FAILURES=$(report_checkout "$CHECKOUT" </dev/null)
    [ -n "$FAILURES" ] || continue
    [ "$CHECKOUT" = "$START" ] || echo "In $CHECKOUT:"
    echo "$FAILURES"
  done
)
[ -z "$REPORT" ] || jq -n --arg reason "$REPORT" '{ decision: "block", reason: $reason }'
exit 0
