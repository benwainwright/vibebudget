import type { Plan } from './plan-checks.ts';
import type { StagedFile } from './staged-files.ts';

interface Description {
  staged: StagedFile[];
  partlyStagedPaths: string[];
  plan: Plan;
}

const SHARED_NOTE =
  'Some of this reaches across the whole app, so the tests of the app as a whole stand in for the rest. The pipeline runs the rest.';

const describeList = (title: string, items: string[]) =>
  items.length === 0 ? [`${title}: none`] : [title, ...items.map((item) => `  ${item}`)];

export const describePlan = ({ staged, partlyStagedPaths, plan }: Description): string => {
  const stagedPaths = staged.map(({ path, isDeleted }) => (isDeleted ? `${path} (deleted)` : path));
  const sections = [
    describeList('Staged files', stagedPaths),
    ...(partlyStagedPaths.length > 0
      ? [describeList('Edited again since staging, so checked as they are on disk', partlyStagedPaths)]
      : []),
    describeList('Unit tests to run', plan.unitTests),
    ...(plan.isShared ? [[SHARED_NOTE]] : []),
  ];
  return sections.map((lines) => lines.join('\n')).join('\n\n');
};
