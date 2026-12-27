export interface StagedFile {
  path: string;
  isDeleted: boolean;
}

export const LIST_STAGED_FILES = ['diff', '--cached', '--name-status', '--no-renames', '-z'];
export const LIST_UNSTAGED_FILES = ['diff', '--name-only', '-z'];

const STATUS_THEN_PATH = /([A-Z])\0([^\0]+)\0/g;

export const splitOnNulls = (gitOutput: string): string[] => gitOutput.split('\0').filter(Boolean);

export const parseStagedFiles = (gitOutput: string): StagedFile[] =>
  Array.from(gitOutput.matchAll(STATUS_THEN_PATH), ([, status = '', path = '']) => ({
    path,
    isDeleted: status === 'D',
  }));

export const findPartlyStagedPaths = (
  staged: StagedFile[],
  unstagedGitOutput: string,
): string[] => {
  const unstaged = new Set(splitOnNulls(unstagedGitOutput));
  return staged.map(({ path }) => path).filter((path) => unstaged.has(path));
};
