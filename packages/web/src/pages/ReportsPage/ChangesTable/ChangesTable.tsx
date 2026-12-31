import { Flex } from 'antd';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { Outdated } from '#src/components/core/Outdated/Outdated.tsx';
import { ActivityPanel } from '#src/components/features/reports/ActivityPanel/ActivityPanel.tsx';
import { NoSpending } from '#src/components/features/reports/NoSpending.tsx';
import { ReportHeading } from '#src/components/features/reports/ReportTable/ReportHeading/ReportHeading.tsx';
import { ChangeDetails } from './ChangeDetails.tsx';
import { useChangesTable } from './useChangesTable.ts';

export function ChangesTable() {
  const { error, isLoading, isOutdated, showing, dates, opened, close, comparison, open } = useChangesTable();
  return (
    <Flex vertical gap={16}>
      <ReportHeading>
        What you spent in each category, against as long again just before. If the dates aren’t over yet, they’re compared with the same
        part of the dates before, so that a month half gone isn’t set against a whole one. Press an amount to see what it’s made of.
      </ReportHeading>
      <Muted>
        {dates.chosen}, compared with {dates.before}.
      </Muted>
      {error && <LoadFailed what="your spending" error={error} />}
      {isLoading && !error && <Loading />}
      {showing === 'nothing' && <NoSpending />}
      {showing === 'nothing-before' && (
        <EmptyPage>Nothing was spent or paid in from {dates.before}, so there’s nothing to compare with. Try shorter dates.</EmptyPage>
      )}
      {showing === 'changes' && (
        <Outdated isOutdated={isOutdated}>
          <ChangeDetails comparison={comparison} open={open} />
        </Outdated>
      )}
      <ActivityPanel of={opened} onClose={close} />
    </Flex>
  );
}
