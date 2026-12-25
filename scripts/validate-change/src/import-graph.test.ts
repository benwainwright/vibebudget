import { expect, test } from 'vitest';
import { findImporters } from './import-graph.ts';

const findImportersIn = (sources: Record<string, string>) => {
  const sourceByPath = new Map(Object.entries(sources));
  const importers = findImporters(Object.keys(sources), (path) => sourceByPath.get(path) ?? '');
  return Object.fromEntries([...importers].map(([path, from]) => [path, [...from]]));
};

test('finds who imports a file, stylesheets included, but not packages or missing files', () => {
  expect(
    findImportersIn({
      'src/page.ts': "import './page.css';\nimport { useThing } from '../hooks/thing.ts';\nimport 'react';\nimport './gone.ts';",
      'src/page.css': '',
      'hooks/thing.ts': 'export const useThing = () => 1;',
    }),
  ).toEqual({ 'src/page.css': ['src/page.ts'], 'hooks/thing.ts': ['src/page.ts'] });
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
