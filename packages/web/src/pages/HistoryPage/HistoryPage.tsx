import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { valueFor, type HistoryShow } from '@budget/core';
import { Flex } from 'antd';
import { MoreRows } from '#src/components/core/MoreRows/MoreRows.tsx';
import { Outdated } from '#src/components/core/Outdated/Outdated.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { AutoBudgetNote } from './AutoBudgetNote.tsx';
import { DayEntries } from './DayEntries/DayEntries.tsx';
import { HistoryHeader } from './HistoryHeader.tsx';
import { useHistoryPage } from './useHistoryPage.ts';

const NOTHING: Record<HistoryShow, string> = {
  all: 'Nothing has happened yet.',
  auto: 'Auto budget hasn’t run yet.',
  budget:
    'No changes yet. Amounts you assign, move or reset on the budget are listed here from now on.',
  pots: 'The app hasn’t moved money between pots yet.',
};

export function HistoryPage() {
  const { choose, show, listed, history, days, ...opening } = useHistoryPage();
  return (
    <Flex vertical gap={16}>
      <HistoryHeader show={show} choose={choose} />
      {listed === 'auto' && <AutoBudgetNote />}
      {history.isPending && <Loading />}
      {history.error && <LoadFailed what="your history" />}
      {history.data && days.length === 0 && <Muted>{valueFor(NOTHING, listed)}</Muted>}
      <Outdated isOutdated={history.isPlaceholderData}>
        <Flex vertical gap={16}>
          {days.map(({ day, entries }) => (
            <DayEntries key={day} day={day} happened={entries} {...opening} />
          ))}
        </Flex>
      </Outdated>
      <MoreRows
        more={history.hasNextPage}
        loading={history.isFetchingNextPage}
        onMore={() => void history.fetchNextPage()}
      />
    </Flex>
  );
}
