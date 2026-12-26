import { LoadFailed } from '#src/components/LoadFailed/LoadFailed.tsx';
import { Flex } from 'antd';
import { ActivityPanel } from '#src/components/ActivityPanel/ActivityPanel.tsx';
import { Loading } from '#src/components/Loading.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { Outdated } from '#src/components/Outdated/Outdated.tsx';
import { ReportHeading } from '#src/components/ReportTable/ReportHeading/ReportHeading.tsx';
import { SpendingRows } from './SpendingRows.tsx';
import { useSpendingTable } from './useSpendingTable.ts';

export function SpendingTable() {
  const { report, isLoading, opened, close, isAny, ...rows } = useSpendingTable();
  return (
    <Flex vertical gap={16}>
      <ReportHeading>
        What came in, and what went out of each category after refunds. Transfers between accounts and accounts’ starting balances aren’t
        counted. Press an amount to see what it’s made of.
      </ReportHeading>
      {report.error && <LoadFailed what="your spending" error={report.error} />}
      {isLoading && <Loading />}
      {report.data && !isLoading && !isAny && <Muted>No spending or income between these dates.</Muted>}
      {isAny && (
        <Outdated isOutdated={report.isPlaceholderData}>
          <SpendingRows {...rows} />
        </Outdated>
      )}
      <ActivityPanel of={opened} onClose={close} />
    </Flex>
  );
}
