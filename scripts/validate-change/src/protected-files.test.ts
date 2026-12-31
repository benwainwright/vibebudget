import { expect, test } from 'vitest';
import { describeUnapproved, findUnapprovedPaths } from './protected-files.ts';

const stage = (...paths: string[]) => paths.map((path) => ({ path, isDeleted: false }));

test('needs approval for the lint and TypeScript rules, and for nothing else', () => {
  const staged = stage(
    'eslint.config.js',
    'eslint.components.js',
    'eslint.native.js',
    '.oxlintrc.json',
    'packages/web/tsconfig.json',
    'tsconfig.base.json',
  );
  expect(findUnapprovedPaths(staged, '')).toEqual([
    'eslint.config.js',
    'eslint.components.js',
    'eslint.native.js',
    '.oxlintrc.json',
    'tsconfig.base.json',
  ]);
});

test('needs approval to delete a protected file', () => {
  expect(findUnapprovedPaths([{ path: 'eslint.config.js', isDeleted: true }], '')).toEqual(['eslint.config.js']);
});

test('lets through only the files named as approved', () => {
  const staged = stage('eslint.config.js', 'tsconfig.base.json');
  expect(findUnapprovedPaths(staged, 'eslint.config.js')).toEqual(['tsconfig.base.json']);
  expect(findUnapprovedPaths(staged, 'eslint.config.js tsconfig.base.json')).toEqual([]);
});

test('says how to commit the change once the user has approved it', () => {
  const message = describeUnapproved(['eslint.config.js', 'tsconfig.base.json']);
  expect(message).toContain('unless the user has approved the change');
  expect(message).toContain('APPROVED_CONFIG="eslint.config.js tsconfig.base.json" git commit');
});
