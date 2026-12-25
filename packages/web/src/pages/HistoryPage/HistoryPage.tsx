import { DayEntries } from './DayEntries/DayEntries.tsx';
import { type HistoryShow, HISTORY_SHOWS, valueFor } from '@budget/core';
import { Link } from 'react-router';

import { Flex, Segmented, Typography, Spin, Alert, Button } from 'antd';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { Muted } from '../../components/Muted/Muted.tsx';
import { byDay } from './describe-entry.tsx';

import { useHistoryPage } from './useHistoryPage.ts';

const LABELS: Record<HistoryShow, string> = { all: 'All', auto: 'Auto budget', budget: 'Budget', pots: 'Pots' };

const NOTHING: Record<HistoryShow, string> = {
  all: 'Nothing has happened yet.',
  auto: 'Auto budget hasn’t run yet.',
  budget: 'No changes yet. Amounts you assign, move or reset on the budget are listed here from now on.',
  pots: 'The app hasn’t moved money between pots yet.',
};

export function HistoryPage() {
  const { setParameters, show, history, toggled, setToggled, entries, isOpen } = useHistoryPage();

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
        <DayEntries key={day} isOpen={isOpen} setToggled={setToggled} toggled={toggled} day={day} happened={happened} />
      ))}
      {history.hasNextPage && (
        <Button style={{ alignSelf: 'center' }} loading={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>
          Show earlier
        </Button>
      )}
    </Flex>
  );
}
