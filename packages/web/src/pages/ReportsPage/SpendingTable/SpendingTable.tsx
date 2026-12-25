import { Alert, Flex } from 'antd';
import { ActivityPanel } from '../../../components/ActivityPanel/ActivityPanel.tsx';
import { Loading } from '../../../components/Loading.tsx';
import { Muted } from '../../../components/Muted.tsx';
import { ReportHeading } from '../../../components/ReportTable/ReportHeading/ReportHeading.tsx';
import { SpendingRows } from './SpendingRows.tsx';
import { useSpendingTable } from './useSpendingTable.ts';

export function SpendingTable() {
  const { report, opened, close, isAny, ...rows } = useSpendingTable();
  return (
    <Flex vertical gap={16}>
      <ReportHeading>
        What came in, and what went out of each category after refunds. Transfers between accounts and accounts’ starting balances aren’t
        counted. Press an amount to see what it’s made of.
      </ReportHeading>
      {report.error && <Alert type="error" title={report.error.message} />}
      {report.isPending && <Loading />}
      {report.data && !isAny && <Muted>No spending or income between these dates.</Muted>}
      {isAny && <SpendingRows {...rows} />}
      <ActivityPanel of={opened} onClose={close} />
    </Flex>
  );
}
