import type { HistoryEntry } from '../../queries/useHistory.ts';
import { formatMonth } from '@budget/core';
import { money } from '../../lib/format.ts';
import type { ReactNode } from 'react';
import { ThunderboltOutlined, BankOutlined, WalletOutlined } from '@ant-design/icons';
import { headline, triggerText } from '../../auto-budget/run-text.ts';
import { STATUS } from './Entry/Entry.tsx';
import { RunDetails } from '../../components/RunDetails/RunDetails.tsx';
import { Amount } from '../../components/Amount/Amount.tsx';

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

type BudgetMove = Extract<HistoryEntry, { kind: 'budget' }>;

function moveText({ changes, how, month }: BudgetMove): string {
  if (how === 'reset assigned' || how === 'reset available') {
    return `Reset what’s ${how === 'reset assigned' ? 'assigned' : 'available'} in ${formatMonth(month)}`;
  }
  const from = changes.find((change) => change.amount < 0);
  const to = changes.find((change) => change.amount > 0);
  const { amount } = (from ?? to) as BudgetMove['changes'][number];
  return `Moved ${money(Math.abs(amount))} from ${from?.name ?? 'Ready to Assign'} to ${to?.name ?? 'Ready to Assign'}`;
}

export function describe(entry: HistoryEntry): {
  icon: ReactNode;
  title: string;
  more?: string | undefined;
  tag?: ReactNode;
  details?: ReactNode;
} {
  if (entry.kind === 'auto') {
    const { run } = entry;
    return {
      icon: <ThunderboltOutlined aria-hidden />,
      title: headline(run),
      more: triggerText(run.trigger),
      tag: run.status === 'done' ? null : STATUS[run.status],
      details: <RunDetails run={run} />,
    };
  }
  if (entry.kind === 'pot') {
    const what = `${money(Math.abs(entry.amount))} ${entry.amount > 0 ? 'into' : 'out of'} ${entry.name ? `the ${entry.name} pot` : 'a pot'}`;
    return {
      icon: <BankOutlined aria-hidden />,
      title: entry.error ? `Couldn’t move ${what}` : `Moved ${what}`,
      more: entry.error?.replace(/\.$/, ''),
    };
  }
  const isReset = entry.how === 'reset assigned' || entry.how === 'reset available';
  return {
    icon: <WalletOutlined aria-hidden />,
    title: moveText(entry),
    more: isReset ? 'Back to Ready to Assign' : `${formatMonth(entry.month)} budget`,
    details: isReset ? (
      <table className="app-table" aria-label="Put back in Ready to Assign">
        <tbody>
          {entry.changes.map((change, index) => (
            <tr key={index}>
              <td>{change.name}</td>
              <td className="num">
                <Amount value={-change.amount} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    ) : null,
  };
}

export function byDay(entries: HistoryEntry[]): { day: string; entries: HistoryEntry[] }[] {
  const days: { day: string; entries: HistoryEntry[] }[] = [];
  for (const entry of entries) {
    const day = DAY.format(new Date(entry.at));
    const last = days.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }
  return days;
}
