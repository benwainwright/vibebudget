#!/bin/bash
MOST_FILES_TO_REFRESH=10
MISSING_TYPES='could not be resolved|error typed|`error` type'
FILES_TO_WARM_UP="packages/core/src/index.ts packages/api/src/app.ts packages/web/src/main.tsx"

cd "$(dirname "$0")/.." || exit 2
export ESLINT_D_IDLE=60 ESLINT_D_MISS=fail
unset NODE

LAST_RUN=node_modules/.cache/lint-edit
THIS_RUN="$LAST_RUN.$$"
mkdir -p node_modules/.cache && touch "$THIS_RUN"

lint() {
  node_modules/.bin/eslint_d --no-warn-ignored "$@"
}

find_settings_changed() {
  find . -maxdepth 3 -name node_modules -prune -o \( -name 'eslint.*' -o -name 'tsconfig*.json' \) -newer "$LAST_RUN" -print
}

find_code_changed() {
  find packages scripts e2e \( -name node_modules -o -name dist \) -prune -o -name '*.ts*' -newer "$LAST_RUN" -print
}

EDITED=$(printf '%s\n' "$@" | sed "s|^$PWD/||")
if [ ! -f "$LAST_RUN" ] || [ -n "$(find_settings_changed)" ]; then
  node_modules/.bin/eslint_d restart
else
  CHANGED=$(find_code_changed)
  [ "$CHANGED" != "$EDITED" ] || CHANGED=
  if [ "$(grep -c . <<<"$CHANGED")" -gt "$MOST_FILES_TO_REFRESH" ]; then
    node_modules/.bin/eslint_d restart
  elif [ -n "$CHANGED" ]; then
    lint $CHANGED >/dev/null 2>&1
  fi
fi

OUTPUT=$(lint ${EDITED:-$FILES_TO_WARM_UP} 2>&1)
STATUS=$?
if grep -qE "$MISSING_TYPES" <<<"$OUTPUT"; then
  node_modules/.bin/eslint_d restart
  OUTPUT=$(lint ${EDITED:-$FILES_TO_WARM_UP} 2>&1)
  STATUS=$?
fi

mv "$THIS_RUN" "$LAST_RUN"
[ -z "$OUTPUT" ] || echo "$OUTPUT"
exit "$STATUS"
