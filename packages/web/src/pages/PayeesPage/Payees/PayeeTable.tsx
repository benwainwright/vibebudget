import { DataTable } from '#src/components/core/DataTable/DataTable.tsx';
import type { PayeeSummary } from '@budget/core';
import { buildPressableRow } from '#src/lib/pressable-row.ts';
import { createRowTestId } from '#src/lib/row-test-id.ts';
import { NoPayees } from './NoPayees.tsx';
import { listPayeeColumns } from './payee-columns.tsx';
import type { PayeeList } from './usePayeeList.ts';

const buildPayeeTestId = createRowTestId<PayeeSummary>(({ name }) => `payee-${name}`);

interface PayeeTableProperties {
  readonly list: PayeeList;
}

export function PayeeTable({ list }: PayeeTableProperties) {
  const { isNarrow, payees, shown, toggle } = list;
  return (
    <DataTable<PayeeSummary>
      className="page-table"
      label="Payees"
      size={isNarrow ? 'small' : undefined}
      tableLayout="fixed"
      rowKey="name"
      dataSource={shown}
      isLoading={payees.isPending}
      onChange={list.onChange}
      onRow={(payee) => ({
        ...buildPayeeTestId(payee),
        ...buildPressableRow((isRange) => {
          toggle(payee.name, isRange);
        }),
      })}
      empty={<NoPayees isAny={payees.data?.length !== 0} search={list.search} onSearch={list.searchFor} />}
      columns={listPayeeColumns(list)}
    />
  );
}
