import {
  required,
  inTextOrder,
  type PayeeSpendingRow,
  hasText,
  firstDifference,
} from '@budget/core';
import { clause } from '#src/lib/search-link.ts';

export interface Line extends Omit<PayeeSpendingRow, 'payee'> {
  name: string;
  query: string | null;
}

export const UNTAGGED = 'No tag';

const emptyLine = (tag: string | null, months: number): Line => ({
  name: tag ?? UNTAGGED,
  query: hasText(tag) ? clause('payee.tag', tag) : null,
  amounts: Array.from({ length: months }, () => 0),
  total: 0,
  count: 0,
});

const withRow = (line: Line, { amounts, total, count }: PayeeSpendingRow): Line => ({
  ...line,
  amounts: line.amounts.map((amount, index) => amount + required(amounts.at(index))),
  total: line.total + total,
  count: line.count + count,
});

export function byTag(rows: PayeeSpendingRow[], tagsOf: ReadonlyMap<string, string[]>): Line[] {
  const lines = new Map<string, Line>();
  for (const row of rows) {
    const tags = tagsOf.get(row.payee) ?? [];
    const shownTags = tags.length > 0 ? tags : [null];
    for (const tag of shownTags) {
      const line = emptyLine(tag, row.amounts.length);
      lines.set(line.name, withRow(lines.get(line.name) ?? line, row));
    }
  }
  return Array.from(lines, ([, line]) => line).toSorted((first, second) =>
    firstDifference(second.total - first.total, inTextOrder(first.name, second.name)),
  );
}
