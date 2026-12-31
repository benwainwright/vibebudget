import type { StagedFile } from './staged-files.ts';

const PROTECTED_FILES = new Set(['eslint.config.js', 'eslint.components.js', 'eslint.native.js', '.oxlintrc.json', 'tsconfig.base.json']);

export const findUnapprovedPaths = (staged: StagedFile[], approvedPaths: string): string[] => {
  const approved = new Set(approvedPaths.split(' '));
  return staged.map(({ path }) => path).filter((path) => PROTECTED_FILES.has(path) && !approved.has(path));
};

export const describeUnapproved = (paths: string[]): string =>
  [
    `✗ ${paths.join(' and ')} can’t be committed unless the user has approved the change.`,
    'Fix the code to meet the rules instead, or ask the user. Only once they have said yes, run:',
    `  APPROVED_CONFIG="${paths.join(' ')}" git commit`,
  ].join('\n');
