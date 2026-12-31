import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Flex } from 'antd';
import { MoreRows } from '#src/components/core/MoreRows/MoreRows.tsx';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { ChosenPayees } from './ChosenPayees.tsx';
import { Duplicates } from './Duplicates.tsx';
import { MergePanel } from './MergePanel.tsx';
import { PayeeButtons } from './PayeeButtons.tsx';
import { PayeeSearch } from './PayeeSearch.tsx';
import { PayeesNote } from './PayeesNote.tsx';
import { PayeeTable } from './PayeeTable.tsx';
import { usePayeeList } from './usePayeeList.ts';

export interface PayeesProperties {
  readonly linked: string;
}

export function Payees({ linked }: PayeesProperties) {
  const list = usePayeeList({ linked });
  const { payees, hasMore, showMore } = list;
  return (
    <Flex vertical gap={16}>
      <PageHeader title="Payees" extra={<PayeeButtons {...list} />} />
      <PayeesNote />
      {payees.isLoadingError && <LoadFailed what="your payees" />}
      <Duplicates {...list} />
      <PayeeSearch {...list} />
      {!payees.isLoadingError && <PayeeTable list={list} />}
      <ChosenPayees {...list} />
      <MoreRows more={hasMore} onMore={showMore} />
      <MergePanel {...list} />
    </Flex>
  );
}
