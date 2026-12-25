import { type HistoryShow, HISTORY_SHOWS, valueFor } from '@budget/core';
import { useSearchParams, Link } from 'react-router';
import { useHistory } from '../../queries/useHistory.ts';
import { useState } from 'react';
import { useSeen } from './useSeen.ts';
import { Flex, Segmented, Typography, Spin, Alert, Card, Button } from 'antd';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { Muted } from '../../components/Muted/Muted.tsx';
import { byDay } from './describe-entry.tsx';
import { Entry } from './Entry/Entry.tsx';

const LABELS: Record<HistoryShow, string> = { all: 'All', auto: 'Auto budget', budget: 'Budget', pots: 'Pots' };

const NOTHING: Record<HistoryShow, string> = {
  all: 'Nothing has happened yet.',
  auto: 'Auto budget hasn’t run yet.',
  budget: 'No changes yet. Amounts you assign, move or reset on the budget are listed here from now on.',
  pots: 'The app hasn’t moved money between pots yet.',
};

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
