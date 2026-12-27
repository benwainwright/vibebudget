import { expect, test } from 'vitest';
import { findDependencies, findImporters, readModules } from './import-graph.ts';

const findImportersIn = (sources: Record<string, string>) => {
  const sourceByPath = new Map(Object.entries(sources));
  const paths = Object.keys(sources);
  const modules = readModules(paths, (path) => sourceByPath.get(path) ?? '');
  const importers = findImporters(findDependencies({ paths, modules }));
  return Object.fromEntries([...importers].map(([path, from]) => [path, [...from]]));
};

test('finds who imports a file, stylesheets included, but not packages or missing files', () => {
  expect(
    findImportersIn({
      'src/page.ts':
        "import './page.css';\nimport { useThing } from '../hooks/thing.ts';\nimport 'react';\nimport './gone.ts';",
      'src/page.css': '',
      'hooks/thing.ts': 'export const useThing = () => 1;',
    }),
  ).toEqual({ 'src/page.css': ['src/page.ts'], 'hooks/thing.ts': ['src/page.ts'] });
});

test('follows an import from the root of its own package', () => {
  expect(
    findImportersIn({
      'packages/web/src/pages/page.ts': "import { useThing } from '#src/hooks/thing.ts';",
      'packages/web/src/hooks/thing.ts': 'export const useThing = () => 1;',
      'packages/api/src/hooks/thing.ts': 'export const useThing = () => 2;',
      'scripts/run.ts': "import { useThing } from '#src/hooks/thing.ts';",
    }),
  ).toEqual({ 'packages/web/src/hooks/thing.ts': ['packages/web/src/pages/page.ts'] });
});

test('sees through an index to the file each name comes from', () => {
  expect(
    findImportersIn({
      'packages/core/src/index.ts':
        "export * from './money/index.ts';\nexport * from './rules.ts';\nexport { inner as outer } from './named.ts';",
      'packages/core/src/money/index.ts': "export * from './money.ts';",
      'packages/core/src/money/money.ts': 'export const pounds = 1;',
      'packages/core/src/rules.ts': 'export const rule = 1;',
      'packages/core/src/named.ts': 'export const inner = 1;',
      'one.ts': "import { pounds } from '@budget/core';",
      'two.ts': "import { rule, outer } from '@budget/core';",
      'three.ts': "import * as core from '@budget/core';",
    }),
  ).toEqual({
    'packages/core/src/money/money.ts': ['one.ts', 'three.ts'],
    'packages/core/src/rules.ts': ['two.ts', 'three.ts'],
    'packages/core/src/named.ts': ['two.ts', 'three.ts'],
  });
});

test('counts an index with code of its own, and stops at files that pass each other on', () => {
  expect(
    findImportersIn({
      'index.ts': "export * from './other.ts';\nexport const own = 1;",
      'other.ts': "export * from './index.ts';\nexport const one = 1;",
      'user.ts': "import { one } from './index.ts';",
    }),
  ).toEqual({ 'index.ts': ['user.ts'], 'other.ts': ['user.ts'] });
});

test('can follow just the imports used as a file loads', () => {
  const sources = new Map([
    [
      'card.ts',
      "import { wrap } from './wrap.ts';\nimport { later } from './later.ts';\nexport const Card = wrap(() => later());",
    ],
    ['wrap.ts', 'export const wrap = (inner: unknown) => inner;'],
    ['later.ts', 'export const later = () => 1;'],
  ]);
  const paths = Array.from(sources, ([path]) => path);
  const modules = readModules(paths, (path) => sources.get(path) ?? '');
  expect(findDependencies({ paths, modules }).get('card.ts')).toEqual(['wrap.ts', 'later.ts']);
  expect(
    findDependencies({ paths, modules }, ({ importsUsedOnLoad }) => importsUsedOnLoad).get(
      'card.ts',
    ),
  ).toEqual(['wrap.ts']);
});
