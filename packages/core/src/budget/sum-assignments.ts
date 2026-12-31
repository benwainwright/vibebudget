import { groupBy } from '#src/collections.ts';
import { requirePresent } from '#src/lookup.ts';
import { sum } from '#src/money.ts';
import type { Assignment } from '#src/types.ts';

export function sumByMonthAndCategory(changes: readonly Assignment[]): Assignment[] {
  const byMonthAndCategory = groupBy(changes, ({ month, categoryId }) => `${month}|${categoryId}`);
  return Array.from(byMonthAndCategory.values(), (same) => {
    const { month, categoryId } = requirePresent(same[0]);
    return { month, categoryId, amount: sum(same.map(({ amount }) => amount)) };
  });
}
