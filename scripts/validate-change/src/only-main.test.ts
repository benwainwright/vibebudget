import { expect, test } from 'vitest';
import {
  describeBranchCommit,
  describeBranchPushes,
  findBranchPushes,
  isOffMain,
} from './only-main.ts';

const COMMIT = 'a'.repeat(40);
const NOTHING = '0'.repeat(40);

const push = (remoteReference: string) =>
  `refs/heads/main ${COMMIT} ${remoteReference} ${NOTHING}\n`;

test('finds pushes to any branch but main', () => {
  const pushes = [
    push('refs/heads/main'),
    push('refs/heads/new-idea'),
    push('refs/heads/claude/thread'),
  ].join('');
  expect(findBranchPushes(pushes)).toEqual(['new-idea', 'claude/thread']);
});

test('allows deleting a branch, pushing a tag and pushing nothing', () => {
  expect(findBranchPushes(`(delete) ${NOTHING} refs/heads/new-idea ${COMMIT}\n`)).toEqual([]);
  expect(findBranchPushes(push('refs/tags/main-2026'))).toEqual([]);
  expect(findBranchPushes('')).toEqual([]);
});

test('says how to push to main instead', () => {
  const message = describeBranchPushes(['new-idea', 'other']);
  expect(message).toContain('new-idea and other');
  expect(message).toContain('git push origin HEAD:main');
});

test('counts any branch but main as off main, but not a rebase, which is on no branch', () => {
  expect(isOffMain('new-idea\n')).toBe(true);
  expect(isOffMain('main\n')).toBe(false);
  expect(isOffMain('')).toBe(false);
});

test('says how to carry a change over to main', () => {
  const message = describeBranchCommit('new-idea\n');
  expect(message).toContain('on new-idea,');
  expect(message).toContain('git switch main');
  expect(message).toContain('git switch --detach origin/main');
});
