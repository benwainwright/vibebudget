import { expect, test } from 'vitest';
import { planChecks } from './plan-checks.ts';

const planQuickChecks = (...staged: { path: string; isDeleted?: boolean }[]) =>
  planChecks(
    staged.map(({ path, isDeleted = false }) => ({ path, isDeleted })),
    { paths: [], importers: new Map() },
  ).quickChecks.map(({ command, options }) => [command, ...options].join(' '));

test.each([
  ['packages/web/src/ui.tsx', ['packages/web/tsconfig.json']],
  [
    'packages/api/src/lock.ts',
    ['tsconfig.json', 'packages/api/tsconfig.json', 'packages/web/tsconfig.json'],
  ],
  [
    'tsconfig.base.json',
    [
      'tsconfig.json',
      'packages/core/tsconfig.json',
      'packages/api/tsconfig.json',
      'packages/web/tsconfig.json',
    ],
  ],
  ['e2e/rules.spec.ts', ['tsconfig.json']],
  ['packages/web/src/styles.css', []],
  ['vercel.json', []],
])('typechecks what %s can break', (path, projects) => {
  const typechecks = planQuickChecks({ path }).filter((command) => command.startsWith('tsc'));
  expect(typechecks).toEqual(projects.map((project) => `tsc --pretty -p ${project}`));
});

test('lints the staged files that are still there', () => {
  const staged = [
    { path: 'scripts/one.mjs' },
    { path: 'two.js' },
    { path: 'gone.js', isDeleted: true },
    { path: 'README.md' },
  ];
  expect(planQuickChecks(...staged)).toContain('scripts/lint-edit.sh scripts/one.mjs two.js');
});

test('checks the formatting of every staged file that is still there', () => {
  const staged = [
    { path: 'README.md' },
    { path: 'gone.md', isDeleted: true },
    { path: 'vercel.json' },
  ];
  expect(planQuickChecks(...staged)).toEqual([
    'prettier --check --ignore-unknown README.md vercel.json',
  ]);
});

test('has nothing to check when a document is deleted', () => {
  expect(planQuickChecks({ path: 'README.md', isDeleted: true })).toEqual([]);
});
