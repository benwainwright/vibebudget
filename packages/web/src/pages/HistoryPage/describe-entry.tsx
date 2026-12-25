import { BankOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { Tag } from 'antd';
import { headline, triggerText } from '../../auto-budget/run-text.ts';
import { RunDetails } from '../../components/RunDetails/RunDetails.tsx';
import { money } from '../../lib/format.ts';
import type { HistoryEntry } from '../../queries/useHistory.ts';
import { describeBudget } from './describe-budget.tsx';
import type { DescribedEntry } from './described-entry.ts';

const STATUS = {
  running: <Tag color="processing">Running</Tag>,
  failed: <Tag color="warning">Didn’t finish</Tag>,
  done: null,
};

const describeRun = ({ run }: Extract<HistoryEntry, { kind: 'auto' }>): DescribedEntry => ({
  icon: <ThunderboltOutlined aria-hidden />,
  title: headline(run),
  more: triggerText(run.trigger),
  tag: STATUS[run.status],
  details: <RunDetails run={run} />,
});

function describePotMove({ amount, name, error }: Extract<HistoryEntry, { kind: 'pot' }>): DescribedEntry {
  const pot = name ? `the ${name} pot` : 'a pot';
  const what = `${money(Math.abs(amount))} ${amount > 0 ? 'into' : 'out of'} ${pot}`;
  return {
    icon: <BankOutlined aria-hidden />,
    title: error ? `Couldn’t move ${what}` : `Moved ${what}`,
    more: error?.replace(/\.$/, ''),
  };
}

export function describe(entry: HistoryEntry): DescribedEntry {
  if (entry.kind === 'auto') {
    return describeRun(entry);
  }
  return entry.kind === 'pot' ? describePotMove(entry) : describeBudget(entry);
}
