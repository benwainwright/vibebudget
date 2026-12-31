import { expect, test } from 'bun:test';
import { findAreasNamedInPath } from './find-named-areas.ts';

test.each([
  ['packages/web/src/pages/RulesPage.tsx', ['rules']],
  ['packages/api/src/repository/categories.ts', ['categories']],
  ['packages/core/src/query/parse.ts', ['search']],
  ['packages/web/src/queries.ts', []],
  ['packages/api/src/passwords.ts', ['users']],
  ['packages/api/src/bank-service/pot-moves.ts', ['Monzo', 'pots']],
  ['packages/web/src/ui.tsx', []],
  ['scripts/validate-change/src/import-graph.ts', []],
])('finds the features %s is named after', (path, names) => {
  expect(findAreasNamedInPath(path).map(({ name }) => name)).toEqual(names);
});
