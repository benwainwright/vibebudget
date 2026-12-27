import { countBranches } from './count-branches.ts';
import { countFunctions } from './count-functions.ts';
import type { MeasuredFile, Range } from './measured-file.ts';
import type { RouteUse } from './route-use.ts';

interface Count {
  covered: number;
  total: number;
}

export interface MeasuredCounts extends MeasuredFile {
  summary: { lines: Count };
}

export interface FileCoverage {
  sourcePath: string;
  summary: { functions: Count; branches: Count; lines: Count };
}

const PERCENT = 100;
const PACKAGE = /^packages\/(\w+)/;
const PAGE = /^packages\/web\/src\/pages\/((?:settings\/)?\w+)/;

const countRan = (ranges: Range[]): Count => ({
  covered: ranges.filter(({ count }) => count > 0).length,
  total: ranges.length,
});

export const countFile = (file: MeasuredCounts): FileCoverage => ({
  sourcePath: file.sourcePath,
  summary: {
    functions: countRan(countFunctions(file)),
    branches: countRan(countBranches(file)),
    lines: file.summary.lines,
  },
});

const add = (counts: Count[]): Count => ({
  covered: counts.reduce((sum, { covered }) => sum + covered, 0),
  total: counts.reduce((sum, { total }) => sum + total, 0),
});

const share = ({ covered, total }: Count): number => (total === 0 ? 1 : covered / total);

const describeCount = (count: Count): string => `${String(Math.floor(share(count) * PERCENT))}%`;

function groupBy(files: FileCoverage[], pattern: RegExp): Map<string, FileCoverage[]> {
  const groups = new Map<string, FileCoverage[]>();
  for (const file of files) {
    const name = pattern.exec(file.sourcePath)?.[1];
    if (name !== undefined) {
      groups.set(name, [...(groups.get(name) ?? []), file]);
    }
  }
  return groups;
}

const functionsIn = (files: FileCoverage[]): Count =>
  add(files.map(({ summary }) => summary.functions));

function summarisePackages(files: FileCoverage[]): string[] {
  const rows = [...groupBy(files, PACKAGE), ['All', files] as const].map(([name, members]) => {
    const branches = add(members.map(({ summary }) => summary.branches));
    const lines = add(members.map(({ summary }) => summary.lines));
    return `| ${[name, ...[functionsIn(members), branches, lines].map((count) => describeCount(count))].join(' | ')} |`;
  });
  return ['| Package | Functions | Branches | Lines |', '| --- | --- | --- | --- |', ...rows];
}

function summarisePages(files: FileCoverage[]): string[] {
  const rows = [...groupBy(files, PAGE)]
    .map(([name, members]) => ({ name, functions: functionsIn(members) }))
    .filter(({ functions }) => functions.total > 0)
    .toSorted((one, other) => share(one.functions) - share(other.functions))
    .map(
      ({ name, functions }) =>
        `| ${name} | ${describeCount(functions)} | ${String(functions.total - functions.covered)} |`,
    );
  return ['| Page | Functions run | Functions never run |', '| --- | --- | --- |', ...rows];
}

const list = (items: string[]): string[] =>
  items.length === 0 ? ['None.'] : items.map((item) => `- \`${item}\``);

const fold = (title: string, lines: string[]): string[] => [
  '<details>',
  `<summary>${title}</summary>`,
  '',
  ...lines,
  '',
  '</details>',
];

function summariseRoutes({ byBrowser, byOthers, never }: RouteUse): string[] {
  const total = byBrowser.length + byOthers.length + never.length;
  return [
    `The web app called ${String(byBrowser.length)} of ${String(total)} routes.`,
    '',
    `### Never called (${String(never.length)})`,
    '',
    ...list(never),
    '',
    ...fold(`Called, but not by the web app (${String(byOthers.length)})`, list(byOthers)),
  ];
}

function summariseUntouched(files: FileCoverage[]): string[] {
  const untouched = files.filter(
    ({ summary }) => summary.functions.total > 0 && summary.functions.covered === 0,
  );
  return list(
    untouched
      .map(({ sourcePath }) => sourcePath)
      .toSorted((one, other) => one.localeCompare(other)),
  );
}

export function summarise(files: FileCoverage[], routes: RouteUse): string {
  return [
    '# End-to-end test coverage',
    '',
    ...summarisePackages(files),
    '',
    '## API routes',
    '',
    ...summariseRoutes(routes),
    '',
    '## Pages, least covered first',
    '',
    ...summarisePages(files),
    '',
    '## Files where no function ran',
    '',
    ...summariseUntouched(files),
    '',
  ].join('\n');
}
