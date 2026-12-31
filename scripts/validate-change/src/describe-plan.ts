import type { FailedTest, SplitTests } from './passed-tests.ts';
import type { StagedFile } from './staged-files.ts';

const MINUTE = 60_000;

interface Description {
  staged: StagedFile[];
  partlyStagedPaths: string[];
  tests: SplitTests;
  isShared: boolean;
}

const SHARED_NOTE = 'Some of this reaches across the whole app, so only its closest unit tests run here. The pipeline runs the rest.';

const describeList = (title: string, items: string[]) =>
  items.length === 0 ? [`${title}: none`] : [title, ...items.map((item) => `  ${item}`)];

const describeListIfAny = (title: string, items: string[]) => (items.length > 0 ? [describeList(title, items)] : []);

export const describeTests = ({ toRun, alreadyPassed, alreadyFailed }: SplitTests): string[][] => [
  describeList('Unit tests to run', toRun),
  ...describeListIfAny('Unit tests that passed earlier, with nothing they run changed since', alreadyPassed),
  ...describeListIfAny(
    'Unit tests that failed in the last 15 minutes, with nothing they can reach changed since',
    alreadyFailed.map(({ test }) => test),
  ),
];

export const describeRecentFailure = ({ test, output, savedAt }: FailedTest, now: number): string =>
  `✗ ${test} failed ${String(Math.floor((now - savedAt) / MINUTE))} min ago\n${output}`;

export const describePlan = ({ staged, partlyStagedPaths, tests, isShared }: Description): string => {
  const stagedPaths = staged.map(({ path, isDeleted }) => (isDeleted ? `${path} (deleted)` : path));
  const sections = [
    describeList('Staged files', stagedPaths),
    ...(partlyStagedPaths.length > 0
      ? [describeList('Edited again since staging, so checked as they are on disk', partlyStagedPaths)]
      : []),
    ...describeTests(tests),
    ...(isShared ? [[SHARED_NOTE]] : []),
  ];
  return sections.map((lines) => lines.join('\n')).join('\n\n');
};
