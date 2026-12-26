import { TRANSFER_PAYEE, type PayeeSummary } from '@budget/core';
import { Table } from 'antd';
import { pressableRow } from '#src/lib/pressable-row.ts';
import { rowTestId } from '#src/lib/row-test-id.ts';
import { payeeColumns } from './payee-columns.tsx';
import type { PayeeList } from './usePayeeList.ts';

const payeeTestId = rowTestId<PayeeSummary>(({ name }) => `payee-${name}`);

const emptyText = (payees: readonly PayeeSummary[] | undefined) => {
  if (!payees) {
    return ' ';
  }
  return payees.length === 0 ? 'No payees yet.' : 'No payees match.';
};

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
      onRow={(payee) => ({
        ...payeeTestId(payee),
        ...(payee.name !== TRANSFER_PAYEE &&
          pressableRow((isRange) => {
            toggle(payee.name, isRange);
          })),
      })}
      locale={{ emptyText: emptyText(payees.data) }}
      columns={payeeColumns(list)}
    />
  );
}
