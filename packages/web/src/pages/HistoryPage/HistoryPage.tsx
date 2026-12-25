import { valueFor, type HistoryShow } from '@budget/core';
import { Alert, Button, Flex, Spin } from 'antd';
import { Muted } from '../../components/Muted.tsx';
import { AutoBudgetNote } from './AutoBudgetNote.tsx';
import { DayEntries } from './DayEntries/DayEntries.tsx';
import { HistoryHeader } from './HistoryHeader.tsx';
import { useHistoryPage } from './useHistoryPage.ts';

const NOTHING: Record<HistoryShow, string> = {
  all: 'Nothing has happened yet.',
  auto: 'Auto budget hasn’t run yet.',
  budget: 'No changes yet. Amounts you assign, move or reset on the budget are listed here from now on.',
  pots: 'The app hasn’t moved money between pots yet.',
};

export function HistoryPage() {
  const { choose, show, history, days, ...opening } = useHistoryPage();
  return (
    <Flex vertical gap={16}>
      <HistoryHeader show={show} choose={choose} />
      {show === 'auto' && <AutoBudgetNote />}
      {history.isPending && <Spin />}
      {history.error && <Alert type="error" title={history.error.message} />}
      {history.data && days.length === 0 && <Muted>{valueFor(NOTHING, show)}</Muted>}
      {days.map(({ day, entries }) => (
        <DayEntries key={day} day={day} happened={entries} {...opening} />
      ))}
      {history.hasNextPage && (
        <Button style={{ alignSelf: 'center' }} loading={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>
          Show earlier
        </Button>
      )}
    </Flex>
  );
}
