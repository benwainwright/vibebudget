import { expect, test } from 'vitest';
import { readOutput } from './run-command.ts';
import {
  findPackage,
  isAppCode,
  isAppEntry,
  isAppWideSetting,
  isLintable,
  isTestHelper,
  isUnitTestBeside,
  isWholeAppTest,
  REPOSITORY_ENTRY,
} from './file-kinds.ts';

test.each([
  ['packages/api/src/app.ts', 'packages/api'],
  ['e2e/rules.spec.ts', 'e2e'],
  ['package.json', 'package.json'],
  ['', ''],
])('finds the package of %s', (file, expected) => {
  expect(findPackage(file)).toBe(expected);
});

test('knows the files that hold the app together', () => {
  expect(
    ['packages/web/src/App.tsx', 'packages/api/src/repository/repository.ts'].every((file) =>
      isAppEntry(file),
    ),
  ).toBe(true);
  expect(isAppEntry('packages/api/src/rules/index.ts')).toBe(false);
});

test('knows settings from code', () => {
  expect(isAppWideSetting('package-lock.json')).toBe(true);
  expect(isAppWideSetting('packages/web/vite.config.ts')).toBe(true);
  expect(isAppCode('packages/web/vite.config.ts')).toBe(false);
  expect(isAppCode('packages/web/src/styles.css')).toBe(true);
  expect(isAppCode('README.md')).toBe(false);
});

test('knows a test helper from a test', () => {
  expect(isTestHelper('packages/web/test/harness.tsx')).toBe(true);
  expect(isTestHelper('packages/web/test/rules.test.tsx')).toBe(false);
});

test('knows the tests of a whole app', () => {
  expect(isWholeAppTest('packages/web/test/App.test.tsx')).toBe(true);
  expect(isWholeAppTest('packages/web/test/snap.test.tsx')).toBe(false);
});

test('finds unit tests beside a file', () => {
  expect(isUnitTestBeside('src/money.ts', 'src/money.edges.test.ts')).toBe(true);
  expect(
    isUnitTestBeside('packages/core/src/query/match.ts', 'packages/core/test/query/match.test.ts'),
  ).toBe(true);
  expect(isUnitTestBeside('src/money.ts', 'src/money-age.test.ts')).toBe(false);
  expect(isUnitTestBeside('src/money.ts', 'src/money.ts')).toBe(false);
});

test('lints scripts only', () => {
  expect(
    ['one.ts', 'one.tsx', 'one.mjs', 'one.js', 'one.css'].filter((file) => isLintable(file)),
  ).toEqual(['one.ts', 'one.tsx', 'one.mjs', 'one.js']);
});

test('the repository entry is where it’s looked for', async () => {
  const tracked = await readOutput({
    name: 'git ls-files',
    command: 'git',
    options: ['ls-files', '--full-name', `:/${REPOSITORY_ENTRY}`],
  });
  expect(tracked.trim()).toBe(REPOSITORY_ENTRY);
});
