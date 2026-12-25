import { TRANSFER_PAYEE, type PayeeSummary } from '@budget/core';
import { Checkbox, type TableProps } from 'antd';
import { formatDate } from '#src/lib/format.ts';
import { PayeeTags } from '#src/pages/PayeesPage/PayeeTags/PayeeTags.tsx';
import { PayeeNameCell } from './PayeeNameCell.tsx';
import type { PayeeList } from './usePayeeList.ts';

type ColumnsInput = Pick<PayeeList, 'toggle' | 'selected' | 'knownTags' | 'linked' | 'isSearched'>;

const CHOICE_WIDTH = 48;

export const payeeColumns = ({
  toggle,
  selected,
  knownTags,
  linked,
  isSearched,
}: ColumnsInput): NonNullable<TableProps<PayeeSummary>['columns']> => [
  {
    key: 'choose',
    width: CHOICE_WIDTH,
    render: (_item, { name }) =>
      name !== TRANSFER_PAYEE && (
        <Checkbox
          aria-label={`Choose ${name}`}
          checked={selected.includes(name)}
          onChange={() => {
            toggle(name);
          }}
        />
      ),
  },
  { title: 'Payee', key: 'name', render: (_item, payee) => <PayeeNameCell payee={payee} /> },
  {
    title: 'Tags',
    key: 'tags',
    render: (_item, payee) => <PayeeTags payee={payee} known={knownTags} autoFocus={payee.name === linked && !isSearched} />,
  },
  { title: 'Transactions', dataIndex: 'count', key: 'count', align: 'right' },
  { title: 'Last seen', key: 'lastDate', responsive: ['sm'], render: (_item, payee) => formatDate(payee.lastDate) },
];
