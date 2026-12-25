import { WalletOutlined } from '@ant-design/icons';
import { formatMonth, required } from '@budget/core';
import { money } from '../../lib/format.ts';
import type { HistoryEntry } from '../../queries/useHistory.ts';
import type { DescribedEntry } from './described-entry.ts';
import { PutBack } from './PutBack.tsx';

export type BudgetEntry = Extract<HistoryEntry, { kind: 'budget' }>;

const UNASSIGNED = 'Ready to Assign';

function describeMove(changes: BudgetEntry['changes']): string {
  const from = changes.find((change) => change.amount < 0);
  const to = changes.find((change) => change.amount > 0);
  const moved = money(Math.abs(required(from ?? to).amount));
  return `Moved ${moved} from ${from?.name ?? UNASSIGNED} to ${to?.name ?? UNASSIGNED}`;
}

export function describeBudget({ changes, how, month }: BudgetEntry): DescribedEntry {
  const icon = <WalletOutlined aria-hidden />;
  const monthName = formatMonth(month);
  if (how !== 'reset assigned' && how !== 'reset available') {
    return { icon, title: describeMove(changes), more: `${monthName} budget` };
  }
  return {
    icon,
    title: `Reset what’s ${how === 'reset assigned' ? 'assigned' : 'available'} in ${monthName}`,
    more: 'Back to Ready to Assign',
    details: <PutBack changes={changes} />,
  };
}
