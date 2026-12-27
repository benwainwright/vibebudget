import { TRANSFER_PAYEE, type PayeeSummary } from '@budget/core';
import { Table } from 'antd';
import { pressableRow } from '#src/lib/pressable-row.ts';
import { rowTestId } from '#src/lib/row-test-id.ts';
import { NoPayees } from './NoPayees.tsx';
import { payeeColumns } from './payee-columns.tsx';
import type { PayeeList } from './usePayeeList.ts';

const payeeTestId = rowTestId<PayeeSummary>(({ name }) => `payee-${name}`);

interface PayeeTableProperties {
  readonly list: PayeeList;
}

export function PayeeTable({ list }: PayeeTableProperties) {
  const { isNarrow, payees, shown, toggle } = list;
  return (
    <Table<PayeeSummary>
      className="page-table"
      size={isNarrow ? 'small' : undefined}
      tableLayout="fixed"
      rowKey="name"
      dataSource={shown}
      loading={payees.isPending}
      pagination={false}
      onChange={list.onChange}
      showSorterTooltip={false}
      onRow={(payee) => ({
        ...payeeTestId(payee),
        ...(payee.name !== TRANSFER_PAYEE &&
          pressableRow((isRange) => {
            toggle(payee.name, isRange);
          })),
      })}
      locale={{ emptyText: payees.data ? <NoPayees isAny={payees.data.length > 0} search={list.search} /> : ' ' }}
      columns={payeeColumns(list)}
    />
  );
}
