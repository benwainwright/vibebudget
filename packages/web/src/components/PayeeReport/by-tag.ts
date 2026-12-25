import type { PayeeSpendingRow } from '@budget/core';
import { clause } from '../../lib/search-link.ts';

export interface Line extends Omit<PayeeSpendingRow, 'payee'> {
  name: string;
  query: string | null;
}

export const UNTAGGED = 'No tag';

export function byTag(rows: PayeeSpendingRow[], tagsOf: ReadonlyMap<string, string[]>): Line[] {
  const lines = new Map<string, Line>();
  for (const row of rows) {
    const tags = tagsOf.get(row.payee) ?? [];
    for (const tag of tags.length > 0 ? tags : [null]) {
      const name = tag ?? UNTAGGED;
      const line = lines.get(name) ?? {
        name,
        query: tag && clause('payee.tag', tag),
        amounts: row.amounts.map(() => 0),
        total: 0,
        count: 0,
      };
      line.amounts = line.amounts.map((amount, index) => amount + (row.amounts.at(index) as number));
      line.total += row.total;
      line.count += row.count;
      lines.set(name, line);
    }
  }
  return [...lines.values()].toSorted((first, second) => second.total - first.total || first.name.localeCompare(second.name));
}
