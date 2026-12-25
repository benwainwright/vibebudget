import { LIST_ALL_FILES } from './codebase.ts';
import { describeTests } from './describe-plan.ts';
import { findRelevantTests } from './find-relevant-tests.ts';
import { haveChecksPassed, readCheckedCode, splitByPasses, type TestTools } from './run-tests.ts';
import { splitOnNulls } from './staged-files.ts';

const LIST_CHANGED_FILES = ['diff', 'HEAD', '--name-only', '--no-renames', '-z'];
const LIST_NEW_FILES = ['ls-files', '-z', '--others', '--exclude-standard'];
const LEAVE_ROOM_FOR_OTHER_WORK = ['--maxWorkers=50%'];

export const haveChangesPassedTests = async (tools: TestTools): Promise<boolean> => {
  const listed = await Promise.all([tools.readGit(LIST_CHANGED_FILES), tools.readGit(LIST_NEW_FILES)]);
  const code = await readCheckedCode(tools, LIST_ALL_FILES);
  const { unitTests } = findRelevantTests(
    listed.flatMap((paths) => splitOnNulls(paths)),
    code.codebase,
  );
  const tests = splitByPasses(unitTests, code);
  tools.print(
    `${describeTests(tests)
      .map((lines) => lines.join('\n'))
      .join('\n\n')}\n`,
  );
  return haveChecksPassed({ quickChecks: [], toRun: tests.toRun, limits: LEAVE_ROOM_FOR_OTHER_WORK }, code);
};
