import type { usePayeeList } from '../usePayeeList.ts';
import { Table, Checkbox } from 'antd';
import { type PayeeSummary, TRANSFER_PAYEE } from '@budget/core';
import { rowTestId } from '../../../../lib/row-test-id.ts';
import { pressableRow } from '../../../../lib/pressable-row.ts';
import { PayeeNameCell } from '../PayeeNameCell/PayeeNameCell.tsx';
import { PayeeTags } from '../../PayeeTags/PayeeTags.tsx';
import { formatDate } from '../../../../lib/format.ts';

interface PayeeTableProperties {
  readonly shown: ReturnType<typeof usePayeeList>['shown'];
  readonly drawn: ReturnType<typeof usePayeeList>['drawn'];
  readonly payees: ReturnType<typeof usePayeeList>['payees'];
  readonly toggle: ReturnType<typeof usePayeeList>['toggle'];
  readonly selected: ReturnType<typeof usePayeeList>['selected'];
  readonly all: ReturnType<typeof usePayeeList>['all'];
  readonly knownTags: ReturnType<typeof usePayeeList>['knownTags'];
  readonly isLinked: ReturnType<typeof usePayeeList>['isLinked'];
  readonly searched: ReturnType<typeof usePayeeList>['searched'];
}

export function PayeeTable({ shown, drawn, payees, toggle, selected, all, knownTags, isLinked, searched }: PayeeTableProperties) {
  return (
    <Table<PayeeSummary>
      scroll={{ x: 'max-content' }}
      rowKey="name"
      dataSource={shown.slice(0, drawn)}
      loading={payees.isPending}
      pagination={false}
      onRow={(payee) => ({
        ...rowTestId<PayeeSummary>(({ name }) => `payee-${name}`)(payee),
        ...(payee.name !== TRANSFER_PAYEE &&
          pressableRow(() => {
            toggle(payee.name, !selected.includes(payee.name));
          })),
      })}
      locale={{ emptyText: payees.data ? (all.length === 0 ? 'No payees yet.' : 'No payees match.') : ' ' }}
      columns={[
        {
          key: 'choose',
          width: 48,
          render: (_item, payee) =>
            payee.name !== TRANSFER_PAYEE && (
              <Checkbox
                aria-label={`Choose ${payee.name}`}
                checked={selected.includes(payee.name)}
                onChange={(event) => {
                  toggle(payee.name, event.target.checked);
                }}
              />
            ),
        },
        {
          title: 'Payee',
          key: 'name',
          render: (_item, payee) => <PayeeNameCell payee={payee} />,
        },
        {
          title: 'Tags',
          key: 'tags',
          render: (_item, payee) => <PayeeTags payee={payee} known={knownTags} autoFocus={isLinked(payee) && !searched} />,
        },
        { title: 'Transactions', dataIndex: 'count', key: 'count', align: 'right' },
        { title: 'Last seen', key: 'lastDate', responsive: ['sm'], render: (_item, payee) => formatDate(payee.lastDate) },
      ]}
    />
  );
}
