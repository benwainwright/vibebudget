import { hasText } from '@budget/core';
import { BankOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { Tag } from 'antd';
import { describeHeadline, describeTriggerText } from '#src/auto-budget/run-text.ts';
import { RunDetails } from '#src/components/features/history/RunDetails/RunDetails.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import type { HistoryEntry } from '#src/queries/useHistory.ts';
import { describeBudget } from './describe-budget.tsx';
import type { DescribedEntry } from './described-entry.ts';

const STATUS = {
  running: <Tag color="processing">Running</Tag>,
  failed: <Tag color="warning">Didn’t finish</Tag>,
  done: null,
};

const describeRun = ({ run }: Extract<HistoryEntry, { kind: 'auto' }>): DescribedEntry => ({
  icon: <ThunderboltOutlined aria-hidden />,
  title: describeHeadline(run),
  more: describeTriggerText(run.trigger),
  tag: STATUS[run.status],
  details: <RunDetails run={run} />,
});

function describePotMove({ amount, name, error }: Extract<HistoryEntry, { kind: 'pot' }>): DescribedEntry {
  const pot = hasText(name) ? `the ${name} pot` : 'a pot';
  const what = `${formatMoneyAmount(Math.abs(amount))} ${amount > 0 ? 'into' : 'out of'} ${pot}`;
  return {
    icon: <BankOutlined aria-hidden />,
    title: hasText(error) ? `Couldn’t move ${what}` : `Moved ${what}`,
    more: error?.replace(/\.$/, ''),
  };
}

export function describe(entry: HistoryEntry): DescribedEntry {
  if (entry.kind === 'auto') {
    return describeRun(entry);
  }
  return entry.kind === 'pot' ? describePotMove(entry) : describeBudget(entry);
}
