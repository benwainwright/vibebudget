import { WalletOutlined } from '@ant-design/icons';
import { formatMonth, getMonthOf, requirePresent } from '@budget/core';
import { AmountsTable } from '#src/components/features/history/AmountsTable/AmountsTable.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import type { HistoryEntry } from '#src/queries/useHistory.ts';
import type { DescribedEntry } from './described-entry.ts';
import { PutBack } from './PutBack.tsx';

export type BudgetEntry = Extract<HistoryEntry, { kind: 'budget' }>;

const UNASSIGNED = 'Ready to Assign';

function describeMove(changes: BudgetEntry['changes']): string {
  const from = changes.find((change) => change.amount < 0);
  const to = changes.find((change) => change.amount > 0);
  const moved = formatMoneyAmount(Math.abs(requirePresent(from ?? to).amount));
  return `Moved ${moved} from ${from?.name ?? UNASSIGNED} to ${to?.name ?? UNASSIGNED}`;
}

export function describeBudget({ at, changes, how, month }: BudgetEntry): DescribedEntry {
  const icon = <WalletOutlined aria-hidden />;
  const monthName = formatMonth(month);
  if (how === 'assign' || how === 'move') {
    return { icon, title: describeMove(changes), more: month === getMonthOf(at) ? undefined : `${monthName} budget` };
  }
  if (how === 'review') {
    return {
      icon,
      title: `Changed what’s assigned in ${monthName}`,
      more: 'From a monthly review',
      details: <AmountsTable title="Changed to fit new targets" columns={['Category', 'Change']} rows={changes} />,
    };
  }
  return {
    icon,
    title: `Reset what’s ${how.replace('reset ', '')} in ${monthName}`,
    more: 'Back to Ready to Assign',
    details: <PutBack changes={changes} />,
  };
}
