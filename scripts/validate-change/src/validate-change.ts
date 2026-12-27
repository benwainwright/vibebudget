import { LIST_TRACKED_FILES } from './codebase.ts';
import { describePlan } from './describe-plan.ts';
import { describeBranchCommit, isOffMain, SHOW_CURRENT_BRANCH } from './only-main.ts';
import { planChecks } from './plan-checks.ts';
import { describeUnapproved, findUnapprovedPaths } from './protected-files.ts';
import { haveChecksPassed, readCheckedCode, splitByPasses, type TestTools } from './run-tests.ts';
import {
  findPartlyStagedPaths,
  LIST_STAGED_FILES,
  LIST_UNSTAGED_FILES,
  parseStagedFiles,
} from './staged-files.ts';

export interface HookTools extends TestTools {
  approvedConfig: string;
}

export const isStagedChangeValid = async (tools: HookTools): Promise<boolean> => {
  const currentBranch = await tools.readGit(SHOW_CURRENT_BRANCH);
  if (isOffMain(currentBranch)) {
    tools.print(describeBranchCommit(currentBranch));
    return false;
  }
  const staged = parseStagedFiles(await tools.readGit(LIST_STAGED_FILES));
  if (staged.length === 0) {
    tools.print('Nothing is staged, so there is nothing to check');
    return true;
  }
  const unapproved = findUnapprovedPaths(staged, tools.approvedConfig);
  if (unapproved.length > 0) {
    tools.print(describeUnapproved(unapproved));
    return false;
  }
  const code = await readCheckedCode(tools, LIST_TRACKED_FILES);
  const { quickChecks, unitTests, isShared } = planChecks(staged, code.codebase);
  const tests = splitByPasses(unitTests, code);
  const partlyStagedPaths = findPartlyStagedPaths(staged, await tools.readGit(LIST_UNSTAGED_FILES));
  tools.print(`${describePlan({ staged, partlyStagedPaths, tests, isShared })}\n`);
  const hasPassed = await haveChecksPassed({ quickChecks, toRun: tests.toRun }, code);
  tools.print(
    hasPassed ? '\n✓ The staged change passes' : '\n✗ The staged change has problems, shown above',
  );
  return hasPassed;
};
