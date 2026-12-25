import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import {
  findPackage,
  isAppCode,
  isAppEntry,
  isAppWideSetting,
  isLintable,
  isTest,
  isTestHelper,
  isUnitTestBeside,
  isWholeAppTest,
  REPOSITORY_ENTRY,
} from './file-kinds.ts';

const ROOT = new URL('../../../', import.meta.url);

test.each([
  ['packages/api/src/app.ts', 'packages/api'],
  ['e2e/rules.spec.ts', 'e2e'],
  ['package.json', 'package.json'],
  ['', ''],
])('finds the package of %s', (file, expected) => {
  expect(findPackage(file)).toBe(expected);
});

test('knows the files that hold the app together', () => {
  expect(['packages/web/src/App.tsx', 'e2e/pages/app.ts', 'packages/api/src/repository/index.ts'].every((file) => isAppEntry(file))).toBe(
    true,
  );
  expect(isAppEntry('packages/api/src/rules/index.ts')).toBe(false);
});

test('the repository entry is where it’s looked for', () => {
  expect(existsSync(new URL(REPOSITORY_ENTRY, ROOT))).toBe(true);
});

test('knows settings from code', () => {
  expect(isAppWideSetting('package-lock.json')).toBe(true);
  expect(isAppWideSetting('packages/web/vite.config.ts')).toBe(true);
  expect(isAppCode('packages/web/vite.config.ts')).toBe(false);
  expect(isAppCode('packages/web/src/styles.css')).toBe(true);
  expect(isAppCode('README.md')).toBe(false);
  expect(isAppCode('e2e/pages/rules.ts')).toBe(false);
});

test('knows a test helper from a test', () => {
  expect(isTestHelper('packages/web/test/harness.tsx')).toBe(true);
  expect(isTestHelper('packages/web/test/rules.test.tsx')).toBe(false);
});

test('counts end-to-end tests as tests, but not what they share', () => {
  expect(isTest('e2e/rules.spec.ts')).toBe(true);
  expect(isTest('e2e/pages/rules.ts')).toBe(false);
});

test('knows the tests of a whole app', () => {
  expect(isWholeAppTest('packages/web/test/App.test.tsx')).toBe(true);
  expect(isWholeAppTest('packages/web/test/snap.test.tsx')).toBe(false);
});

test('finds unit tests beside a file', () => {
  expect(isUnitTestBeside('src/money.ts', 'src/money.edges.test.ts')).toBe(true);
  expect(isUnitTestBeside('src/money.ts', 'src/money-age.test.ts')).toBe(false);
  expect(isUnitTestBeside('src/money.ts', 'src/money.ts')).toBe(false);
});

test('lints scripts only', () => {
  expect(['one.ts', 'one.tsx', 'one.mjs', 'one.js', 'one.css'].filter((file) => isLintable(file))).toEqual([
    'one.ts',
    'one.tsx',
    'one.mjs',
    'one.js',
  ]);
});
