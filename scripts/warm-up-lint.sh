#!/bin/bash
cd "$(dirname "$0")/.." || exit 0

LOG=node_modules/.cache/warm-up-lint.log
mkdir -p node_modules/.cache
[ -z "$(find "$LOG" -mmin -1 2>/dev/null)" ] || exit 0
touch "$LOG"

unset NODE
! node_modules/.bin/eslint_d status | grep -q ' Running ' || exit 0

scripts/lint-edit.sh >"$LOG" 2>&1
