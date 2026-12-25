import { BankOutlined, DownOutlined, RightOutlined, ThunderboltOutlined, WalletOutlined } from '@ant-design/icons';
import { formatMonth, HISTORY_SHOWS, type HistoryShow, valueFor } from '@budget/core';
import { Alert, Button, Card, Flex, Segmented, Spin, Tag, Typography } from 'antd';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { headline, triggerText } from '../autoBudgetText.ts';
import { RunDetails } from '../components/AutoBudgetRun.tsx';
import { money } from '../format.ts';
import { useAutoBudgetRuns, useHistory, useMarkAutoBudgetSeen, type HistoryEntry } from '../queries.ts';
import { Amount, Muted, PageHeader } from '../ui.tsx';

const LABELS: Record<HistoryShow, string> = { all: 'All', auto: 'Auto budget', budget: 'Budget', pots: 'Pots' };

const NOTHING: Record<HistoryShow, string> = {
  all: 'Nothing has happened yet.',
  auto: 'Auto budget hasn’t run yet.',
  budget: 'No changes yet. Amounts you assign, move or reset on the budget are listed here from now on.',
  pots: 'The app hasn’t moved money between pots yet.',
};

const STATUS = {
  running: <Tag color="processing">Running</Tag>,
  failed: <Tag color="warning">Didn’t finish</Tag>,
};

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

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

function describe(entry: HistoryEntry): {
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

function Entry({ entry, open, onToggle }: { entry: HistoryEntry; open: boolean; onToggle: () => void }) {
  const { icon, title, more, tag, details } = describe(entry);
  const row = (
    <>
      <span className="history-icon">{icon}</span>
      <span className="history-what">
        <Typography.Text strong={entry.kind === 'auto'}>{title}</Typography.Text>
        <Muted small>{[TIME.format(new Date(entry.at)), ...(more ? [more] : [])].join('. ')}.</Muted>
      </span>
      {tag}
      {details && (open ? <DownOutlined aria-hidden /> : <RightOutlined aria-hidden />)}
    </>
  );
  return (
    <li>
      {details ? (
        <button type="button" className="history-row" aria-expanded={open} onClick={onToggle}>
          {row}
        </button>
      ) : (
        <div className="history-row">{row}</div>
      )}
      {details && open && <div className="history-details">{details}</div>}
    </li>
  );
}

function byDay(entries: HistoryEntry[]): { day: string; entries: HistoryEntry[] }[] {
  const days: { day: string; entries: HistoryEntry[] }[] = [];
  for (const entry of entries) {
    const day = DAY.format(new Date(entry.at));
    const last = days.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }
  return days;
}

function useSeen(isListed: boolean) {
  const { data } = useAutoBudgetRuns();
  const { mutate: markSeen } = useMarkAutoBudgetSeen();
  const latest = data?.runs.find((run) => run.status !== 'running')?.startedAt;
  const unseen = data?.unseen ?? 0;
  useEffect(() => {
    if (isListed && latest && unseen > 0) markSeen(latest);
  }, [isListed, latest, unseen, markSeen]);
}

export function HistoryPage() {
  const [parameters, setParameters] = useSearchParams();
  const show = HISTORY_SHOWS.find((candidate) => candidate === parameters.get('show')) ?? 'all';
  const history = useHistory(show);
  const [toggled, setToggled] = useState<ReadonlyMap<string, boolean>>(new Map());
  useSeen(show === 'all' || show === 'auto');

  const entries = history.data?.pages.flatMap((page) => page.entries) ?? [];
  const opened = parameters.get('run') ?? (show === 'auto' ? entries[0]?.id : null);
  const isOpen = (id: string) => toggled.get(id) ?? id === opened;

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="History"
        extra={
          <Segmented
            aria-label="Show"
            value={show}
            options={HISTORY_SHOWS.map((value) => ({ value, label: valueFor(LABELS, value) }))}
            onChange={(value) => {
              setParameters(value === 'all' ? {} : { show: value }, { replace: true });
            }}
          />
        }
      />
      {show === 'auto' && (
        <Typography.Paragraph style={{ margin: 0 }}>
          Auto budget runs when you press it on the budget, and, if that’s switched on in the <Link to="/settings/pots">pot settings</Link>,
          when income comes in or a synced transaction leaves a category overfunded. It first takes back what overfunded categories can
          spare, then covers overspending. Then, one pay period at a time, it funds each scheduled payment before it’s due, and then that
          month’s targets and any due before the next pay day, until the money runs out.
        </Typography.Paragraph>
      )}
      {history.isPending && <Spin />}
      {history.error && <Alert type="error" title={history.error.message} />}
      {history.data && entries.length === 0 && <Muted>{valueFor(NOTHING, show)}</Muted>}
      {byDay(entries).map(({ day, entries: happened }) => (
        <div key={day}>
          <Typography.Title level={3} style={{ fontSize: 15, marginBottom: 8 }}>
            {day}
          </Typography.Title>
          <Card styles={{ body: { padding: 0 } }}>
            <ul className="history-list" aria-label={day}>
              {happened.map((entry) => (
                <Entry
                  key={entry.id}
                  entry={entry}
                  open={isOpen(entry.id)}
                  onToggle={() => {
                    setToggled(new Map(toggled).set(entry.id, !isOpen(entry.id)));
                  }}
                />
              ))}
            </ul>
          </Card>
        </div>
      ))}
      {history.hasNextPage && (
        <Button style={{ alignSelf: 'center' }} loading={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>
          Show earlier
        </Button>
      )}
    </Flex>
  );
}
