import { describePlan } from './describe-plan.ts';
import { findImporters } from './import-graph.ts';
import { planChecks } from './plan-checks.ts';
import { hasPlanPassed, type Runner } from './run-plan.ts';
import { findPartlyStagedPaths, LIST_STAGED_FILES, LIST_UNSTAGED_FILES, parseStagedFiles, splitOnNulls } from './staged-files.ts';

export interface Tools extends Runner {
  readGit: (options: string[]) => Promise<string>;
  readSource: (path: string) => string;
  isThere: (path: string) => boolean;
}

const LIST_TRACKED_FILES = ['ls-files', '-z', '--', ':!e2e'];

const readCodebase = async ({ readGit, readSource, isThere }: Tools) => {
  const tracked = splitOnNulls(await readGit(LIST_TRACKED_FILES));
  const paths = tracked.filter((path) => isThere(path));
  return { paths, importers: findImporters(paths, readSource) };
};

export const isStagedChangeValid = async (tools: Tools): Promise<boolean> => {
  const staged = parseStagedFiles(await tools.readGit(LIST_STAGED_FILES));
  if (staged.length === 0) {
    tools.print('Nothing is staged, so there is nothing to check');
    return true;
  }
  const plan = planChecks(staged, await readCodebase(tools));
  const partlyStagedPaths = findPartlyStagedPaths(staged, await tools.readGit(LIST_UNSTAGED_FILES));
  tools.print(`${describePlan({ staged, partlyStagedPaths, plan })}\n`);
  const hasPassed = await hasPlanPassed(plan, tools);
  tools.print(hasPassed ? '\n✓ The staged change passes' : '\n✗ The staged change has problems, shown above');
  return hasPassed;
};
