import {
  requirePresent,
  sum,
  type Category,
  type CategoryGroup,
  type Minor,
  type Month,
  type SpendingReport,
  type SpendingRow,
} from '@budget/core';
import { arrange } from '#src/pages/ReportsPage/SpendingTable/arrange.ts';

export interface Change {
  before: Minor;
  chosen: Minor;
  change: Minor;
}

export interface ChangeLine extends Change {
  categoryId: string | null;
  name: string;
}

export interface ChangeGroup {
  name: string;
  lines: ChangeLine[];
}

interface CompareInput {
  before: SpendingReport;
  chosen: SpendingReport;
  groups: CategoryGroup[];
  categories: Category[];
}

const buildChange = (before: Minor, chosen: Minor): Change => ({ before, chosen, change: chosen - before });

const addUp = (rows: readonly SpendingRow[]): Minor => sum(rows.map(({ total }) => total));

const findTotal = (rows: readonly SpendingRow[], categoryId: string | null): Minor =>
  rows.find((row) => row.categoryId === categoryId)?.total ?? 0;

function listLines({ before, chosen, groups, categories }: CompareInput): ChangeLine[] {
  const chosenIds = new Set(chosen.rows.map(({ categoryId }) => categoryId));
  const rows = [...chosen.rows, ...before.rows.filter(({ categoryId }) => !chosenIds.has(categoryId))];
  return arrange({ rows, groups, categories }).flatMap((section) =>
    section.rows.map(({ name, row: { categoryId } }) => ({
      categoryId,
      name,
      ...buildChange(findTotal(before.rows, categoryId), findTotal(chosen.rows, categoryId)),
    })),
  );
}

const sortByMost = (lines: readonly ChangeLine[]): ChangeLine[] =>
  lines.toSorted((first, second) => Math.abs(second.change) - Math.abs(first.change));

const groupLines = (lines: readonly ChangeLine[]): ChangeGroup[] =>
  [
    { name: 'Went up', lines: sortByMost(lines.filter(({ change }) => change > 0)) },
    { name: 'Went down', lines: sortByMost(lines.filter(({ change }) => change < 0)) },
    { name: 'Stayed the same', lines: lines.filter(({ change }) => change === 0) },
  ].filter((group) => group.lines.length > 0);

function findRecordsStart({ months, rows, income }: SpendingReport): Month | null {
  const first = months.findIndex((_month, index) => [...rows, ...income].some(({ amounts }) => amounts.at(index) !== 0));
  return first > 0 ? requirePresent(months.at(first)) : null;
}

export const compareSpending = (input: CompareInput) => ({
  groups: groupLines(listLines(input)),
  spent: buildChange(addUp(input.before.rows), addUp(input.chosen.rows)),
  income: buildChange(addUp(input.before.income), addUp(input.chosen.income)),
  recordsStart: findRecordsStart(input.before),
});
