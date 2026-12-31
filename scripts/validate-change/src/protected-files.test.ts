import path from 'node:path';
import { z } from 'zod';
import { execFileSync } from 'node:child_process';
import { expect, test } from 'bun:test';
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

test('approval for ESLint does not authorise changing or deleting the Oxlint config', () => {
  const removal = [{ path: '.oxlintrc.json', isDeleted: true }];
  expect(findUnapprovedPaths(removal, 'eslint.config.js')).toEqual(['.oxlintrc.json']);
  expect(findUnapprovedPaths(removal, '.oxlintrc.json')).toEqual([]);
});

test('the editor guard names the protected Oxlint file', () => {
  const input = JSON.stringify({ tool_input: { file_path: '.oxlintrc.json' } });
  const result = execFileSync(path.resolve('.claude/hooks/protect.sh'), {
    input,
    encoding: 'utf8',
  });
  const guard = z.object({ decision: z.literal('block'), reason: z.string() });
  expect(guard.parse(JSON.parse(result)).reason).toContain('.oxlintrc.json');
});
