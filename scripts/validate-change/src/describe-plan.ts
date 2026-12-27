import type { SplitTests } from './passed-tests.ts';
import type { StagedFile } from './staged-files.ts';

interface Description {
  staged: StagedFile[];
  partlyStagedPaths: string[];
  tests: SplitTests;
  isShared: boolean;
}

const SHARED_NOTE =
  'Some of this reaches across the whole app, so only its closest unit tests run here. The pipeline runs the rest.';

const describeList = (title: string, items: string[]) =>
  items.length === 0 ? [`${title}: none`] : [title, ...items.map((item) => `  ${item}`)];

export const describeTests = ({ toRun, alreadyPassed }: SplitTests): string[][] => [
  describeList('Unit tests to run', toRun),
  ...(alreadyPassed.length > 0
    ? [
        describeList(
          'Unit tests that passed earlier, with nothing they run changed since',
          alreadyPassed,
        ),
      ]
    : []),
];

export const describePlan = ({
  staged,
  partlyStagedPaths,
  tests,
  isShared,
}: Description): string => {
  const stagedPaths = staged.map(({ path, isDeleted }) => (isDeleted ? `${path} (deleted)` : path));
  const sections = [
    describeList('Staged files', stagedPaths),
    ...(partlyStagedPaths.length > 0
      ? [
          describeList(
            'Edited again since staging, so checked as they are on disk',
            partlyStagedPaths,
          ),
        ]
      : []),
    ...describeTests(tests),
    ...(isShared ? [[SHARED_NOTE]] : []),
  ];
  return sections.map((lines) => lines.join('\n')).join('\n\n');
};
