import {
  required,
  type SpendingRow,
  type CategoryGroup,
  type Category,
  INCOME_CATEGORY_ID,
} from '@budget/core';

export interface Section {
  name: string;
  rows: { name: string; row: SpendingRow }[];
}

interface ArrangeInput {
  rows: SpendingRow[];
  groups: CategoryGroup[];
  categories: Category[];
}

export function arrange({ rows, groups, categories }: ArrangeInput): Section[] {
  const byCategory = new Map(rows.map((row) => [row.categoryId, row]));
  const sections: Section[] = groups
    .toSorted((first, second) => first.sortOrder - second.sortOrder)
    .map((group) => ({
      name: group.name,
      rows: categories
        .filter((category) => category.groupId === group.id && byCategory.has(category.id))
        .toSorted((first, second) => first.sortOrder - second.sortOrder)
        .map((category) => ({ name: category.name, row: required(byCategory.get(category.id)) })),
    }));
  const known = new Set(
    categories
      .filter((category) => groups.some((group) => group.id === category.groupId))
      .map((category) => category.id),
  );
  const other = rows
    .filter((row) => row.categoryId === null || !known.has(row.categoryId))
    .map((row) => ({
      name: row.categoryId === null ? 'Uncategorised' : 'A deleted category',
      row,
    }));
  return [...sections, { name: 'Other', rows: other }].filter((section) => section.rows.length > 0);
}

export const add = (rows: SpendingRow[], count: number) =>
  Array.from({ length: count }, (_item, index) =>
    rows.reduce((total, row) => total + required(row.amounts.at(index)), 0),
  );

export const incomeRows = (rows: SpendingRow[]) =>
  [
    { name: 'Ready to Assign', row: rows.find((row) => row.categoryId === INCOME_CATEGORY_ID) },
    { name: 'Uncategorised', row: rows.find((row) => row.categoryId === null) },
  ].filter((item): item is Section['rows'][number] => item.row !== undefined);
