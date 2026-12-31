import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Flex } from 'antd';
import { ActivityPanel } from '#src/components/features/reports/ActivityPanel/ActivityPanel.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { NoSpending } from '#src/components/features/reports/NoSpending.tsx';
import { Outdated } from '#src/components/core/Outdated/Outdated.tsx';
import { ReportHeading } from '#src/components/features/reports/ReportTable/ReportHeading/ReportHeading.tsx';
import { SpendingRows } from './SpendingRows.tsx';
import { useSpendingTable } from './useSpendingTable.ts';

export function SpendingTable() {
  const { report, isLoading, opened, close, isAny, ...rows } = useSpendingTable();
  return (
    <Flex vertical gap={16}>
      <ReportHeading>
        What came in, and what went out of each category after refunds. Transfers between accounts and accounts’ starting balances aren’t
        counted. Averages leave this month out until it ends. Press an amount to see what it’s made of.
      </ReportHeading>
      {report.isLoadingError && <LoadFailed what="your spending" error={report.error} />}
      {isLoading && <Loading />}
      {report.data && !isLoading && !isAny && <NoSpending />}
      {isAny && (
        <Outdated isOutdated={report.isPlaceholderData}>
          <SpendingRows {...rows} />
        </Outdated>
      )}
      <ActivityPanel of={opened} onClose={close} />
    </Flex>
  );
}
