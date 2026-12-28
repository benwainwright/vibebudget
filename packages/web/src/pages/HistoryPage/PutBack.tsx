import { AmountsTable } from '#src/components/features/history/AmountsTable/AmountsTable.tsx';
import type { BudgetEntry } from './describe-budget.tsx';

interface PutBackProperties {
  readonly changes: BudgetEntry['changes'];
}

export function PutBack({ changes }: PutBackProperties) {
  const rows = changes.map(({ name, amount }) => ({ name, amount: -amount }));
  return (
    <AmountsTable
      title="Put back in Ready to Assign"
      columns={['Category', 'Put back']}
      rows={rows}
      total={rows.reduce((total, { amount }) => total + amount, 0)}
    />
  );
}
