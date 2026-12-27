const BRANCH_PREFIX = 'refs/heads/';
const MAIN = 'main';
const NO_COMMIT = /^0+$/;
const PARTS_TO_READ = 3;

export const SHOW_CURRENT_BRANCH = ['branch', '--show-current'];

const findPushedBranch = (push: string): string[] => {
  const [, commit = '', remoteReference = ''] = push.split(' ', PARTS_TO_READ);
  const isBranchPush = remoteReference.startsWith(BRANCH_PREFIX) && !NO_COMMIT.test(commit);
  return isBranchPush ? [remoteReference.slice(BRANCH_PREFIX.length)] : [];
};

export const findBranchPushes = (pushes: string): string[] =>
  pushes
    .split('\n')
    .flatMap((push) => findPushedBranch(push))
    .filter((branch) => branch !== MAIN);

export const describeBranchPushes = (branches: string[]): string =>
  [
    `✗ Not pushed: ${branches.join(' and ')}. All work goes straight to main, never to another branch.`,
    'Rebase onto the latest main, then push there:',
    '  git fetch origin && git rebase origin/main && git push origin HEAD:main',
  ].join('\n');

export const isOffMain = (currentBranch: string): boolean =>
  ![MAIN, ''].includes(currentBranch.trim());

export const describeBranchCommit = (currentBranch: string): string =>
  [
    `✗ Not committed: you are on ${currentBranch.trim()}, and all work goes straight to main.`,
    'Your changes come with you when you switch:',
    '  git switch main',
    'If main is checked out in another worktree, use no branch at all, then push with git push origin HEAD:main:',
    '  git switch --detach origin/main',
  ].join('\n');
