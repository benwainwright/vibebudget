#!/bin/bash
START_AGAIN=75

cd "$(dirname "$0")/.." || exit 0
[ -z "$CI$VERCEL" ] || exit 0
[ -x node_modules/.bin/vitest ] && [ -x node_modules/.bin/tsx ] || exit 0

ALIVE=node_modules/.cache/watch-tests
LOG=node_modules/.cache/watch-tests.log
mkdir -p node_modules/.cache
[ -z "$(find "$ALIVE" -mmin -1 2>/dev/null)" ] || exit 0

export WATCHER="$$-$RANDOM"
export PATH="$PWD/node_modules/.bin:$PATH" START_AGAIN
unset GIT_DIR GIT_INDEX_FILE GIT_WORK_TREE GIT_PREFIX
echo "$WATCHER" >"$ALIVE"

set -m
nohup scripts/lint-edit.sh >node_modules/.cache/warm-up-lint.log 2>&1 </dev/null &
nohup nice -n 10 bash -c '
  while true; do
    tsx scripts/validate-change/src/cli/watch-changes.ts
    [ $? -eq "$START_AGAIN" ] || break
  done
' >"$LOG" 2>&1 </dev/null &
exit 0
