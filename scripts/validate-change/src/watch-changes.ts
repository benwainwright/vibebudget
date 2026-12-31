import { LIST_ALL_FILES, type Codebase } from './codebase.ts';
import { describeTests } from './describe-plan.ts';
import { isUnitTest } from './file-kinds.ts';
import { findRelevantTests } from './find-relevant-tests.ts';
import { haveChecksPassed, readCheckedCode, splitByPasses, type TestTools } from './run-tests.ts';
import { splitOnNulls } from './staged-files.ts';

export interface WatchTools extends TestTools {
  describeFile: (path: string) => string;
  isCommitting: () => boolean;
  isStillWanted: () => boolean;
  wait: (milliseconds: number) => Promise<void>;
}

export type Ending = 'idle' | 'replaced' | 'outdated';

interface Round {
  changes: string;
  isEverything: boolean;
}

const LIST_CHANGED_FILES = ['diff', 'HEAD', '--name-only', '--no-renames', '-z'];
const LIST_NEW_FILES = ['ls-files', '-z', '--others', '--exclude-standard'];
const LIST_OWN_FILES = ['ls-files', '-z', '--', 'scripts/validate-change/src', 'package-lock.json'];
const LEAVE_ROOM_FOR_OTHER_WORK = ['--background'];
const MOST_FILES_AT_ONCE = 8;
const TIME_BETWEEN_LOOKS = 2000;
const LONGEST_IDLE = 3_600_000;

const listChanges = async ({ readGit }: WatchTools) => {
  const listed = await Promise.all([readGit(LIST_CHANGED_FILES), readGit(LIST_NEW_FILES)]);
  return listed.flatMap((paths) => splitOnNulls(paths));
};

const describeFiles = (paths: string[], { describeFile }: WatchTools) => paths.map((path) => `${path} ${describeFile(path)}`).join('\n');

const describeChanges = async (tools: WatchTools) => describeFiles(await listChanges(tools), tools);

const describeOwnCode = async (tools: WatchTools) => describeFiles(splitOnNulls(await tools.readGit(LIST_OWN_FILES)), tools);

const listOtherTests = (relevant: string[], { paths }: Codebase) => paths.filter((path) => isUnitTest(path) && !relevant.includes(path));

const planTests = async (tools: WatchTools, isEverything: boolean) => {
  const changes = await listChanges(tools);
  const code = await readCheckedCode(tools, LIST_ALL_FILES);
  const relevant = findRelevantTests(changes, code.codebase).unitTests;
  const tests = [...relevant, ...(isEverything ? listOtherTests(relevant, code.codebase) : [])];
  return { code, tests: splitByPasses(tests, code) };
};

const hasTestedAll = async (tools: WatchTools, { changes, isEverything }: Round) => {
  const { code, tests } = await planTests(tools, isEverything);
  tools.print(describeTests(tests).flat().join('\n'));
  for (let start = 0; start < tests.toRun.length; start += MOST_FILES_AT_ONCE) {
    if (tools.isCommitting() || (await describeChanges(tools)) !== changes) {
      return false;
    }
    const toRun = tests.toRun.slice(start, start + MOST_FILES_AT_ONCE);
    await haveChecksPassed({ quickChecks: [], toRun, limits: LEAVE_ROOM_FOR_OTHER_WORK }, code);
  }
  return !tools.isCommitting();
};

const hasFinishedTesting = async (tools: WatchTools, round: Round) => {
  try {
    return await hasTestedAll(tools, round);
  } catch (error) {
    tools.print(String(error));
    return true;
  }
};

export const watchChanges = async (tools: WatchTools): Promise<Ending> => {
  const ownCode = await describeOwnCode(tools);
  let seen = '';
  let tested = '';
  let hasTestedEverything = false;
  let changedAt = tools.readClock();
  while (tools.readClock() - changedAt < LONGEST_IDLE) {
    await tools.wait(TIME_BETWEEN_LOOKS);
    if (!tools.isStillWanted()) {
      return 'replaced';
    }
    if ((await describeOwnCode(tools)) !== ownCode) {
      return 'outdated';
    }
    const changes = await describeChanges(tools);
    const isUntested = changes !== tested || !hasTestedEverything;
    if (changes !== seen) {
      seen = changes;
      changedAt = tools.readClock();
    } else if (isUntested && !tools.isCommitting() && (await hasFinishedTesting(tools, { changes, isEverything: !hasTestedEverything }))) {
      tested = changes;
      hasTestedEverything = true;
    }
  }
  return 'idle';
};
