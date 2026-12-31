import { LIST_TRACKED_FILES } from './codebase.ts';
import { describePlan, describeRecentFailure } from './describe-plan.ts';
import { describeBranchCommit, isOffMain, SHOW_CURRENT_BRANCH } from './only-main.ts';
import type { SplitTests } from './passed-tests.ts';
import { planChecks } from './plan-checks.ts';
import { describeUnapproved, findUnapprovedPaths } from './protected-files.ts';
import type { Command } from './run-command.ts';
import { haveChecksPassed, readCheckedCode, splitByPasses, type CheckedCode, type TestTools } from './run-tests.ts';
import { findPartlyStagedPaths, LIST_STAGED_FILES, LIST_UNSTAGED_FILES, parseStagedFiles } from './staged-files.ts';

export interface HookTools extends TestTools {
  approvedConfig: string;
}

interface StagedChecks {
  quickChecks: Command[];
  tests: SplitTests;
}

const haveStagedChecksPassed = async ({ quickChecks, tests: { toRun, alreadyFailed } }: StagedChecks, code: CheckedCode) => {
  const hasFailedRecently = alreadyFailed.length > 0;
  const checks = { quickChecks, toRun: hasFailedRecently ? [] : toRun };
  const hasPassed = await haveChecksPassed(checks, code);
  const now = code.tools.readClock();
  for (const failure of alreadyFailed) {
    code.tools.print(describeRecentFailure(failure, now));
  }
  return hasPassed && !hasFailedRecently;
};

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
  const hasPassed = await haveStagedChecksPassed({ quickChecks, tests }, code);
  tools.print(hasPassed ? '\n✓ The staged change passes' : '\n✗ The staged change has problems, shown above');
  return hasPassed;
};
