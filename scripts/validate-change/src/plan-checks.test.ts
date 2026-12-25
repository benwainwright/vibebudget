import { expect, test } from 'vitest';
import { planChecks } from './plan-checks.ts';

const planQuickChecks = (...staged: { path: string; isDeleted?: boolean }[]) =>
  planChecks(
    staged.map(({ path, isDeleted = false }) => ({ path, isDeleted })),
    { paths: [], importers: new Map() },
  ).quickChecks.map(({ command, options }) => [command, ...options].join(' '));

test.each([
  ['packages/web/src/ui.tsx', ['packages/web/tsconfig.json']],
  ['packages/api/src/lock.ts', ['tsconfig.json', 'packages/api/tsconfig.json', 'packages/web/tsconfig.json']],
  ['tsconfig.base.json', ['tsconfig.json', 'packages/core/tsconfig.json', 'packages/api/tsconfig.json', 'packages/web/tsconfig.json']],
  ['e2e/rules.spec.ts', ['tsconfig.json']],
  ['packages/web/src/styles.css', []],
  ['vercel.json', []],
])('typechecks what %s can break', (path, projects) => {
  const typechecks = planQuickChecks({ path }).filter((command) => command.startsWith('tsc'));
  expect(typechecks).toEqual(projects.map((project) => `tsc --pretty -p ${project}`));
});

test('lints the staged files that are still there', () => {
  const staged = [{ path: 'scripts/one.mjs' }, { path: 'two.js' }, { path: 'gone.js', isDeleted: true }, { path: 'README.md' }];
  expect(planQuickChecks(...staged)).toEqual(['eslint --color --no-warn-ignored scripts/one.mjs two.js']);
});

test('has nothing to check in a document', () => {
  expect(planQuickChecks({ path: 'README.md' })).toEqual([]);
});
