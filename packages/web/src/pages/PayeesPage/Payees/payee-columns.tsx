import { TRANSFER_PAYEE, type PayeeSummary } from '@budget/core';
import { Checkbox, type TableProps } from 'antd';
import { formatDate } from '#src/lib/format.ts';
import { PayeeTags } from '#src/pages/PayeesPage/PayeeTags/PayeeTags.tsx';
import { PayeeNameCell } from './PayeeNameCell.tsx';
import type { PayeeList } from './usePayeeList.ts';

type ColumnsInput = Pick<PayeeList, 'toggle' | 'selected' | 'knownTags' | 'linked' | 'isSearched'>;

type Columns = NonNullable<TableProps<PayeeSummary>['columns']>;

const WIDTHS = { choice: 48, tags: 200, count: 130, last: 140 };

const USE_COLUMNS: Columns = [
  { title: 'Transactions', dataIndex: 'count', key: 'count', width: WIDTHS.count, align: 'right' },
  { title: 'Last seen', key: 'lastDate', width: WIDTHS.last, responsive: ['sm'], render: (_item, payee) => formatDate(payee.lastDate) },
];

export const payeeColumns = ({ toggle, selected, knownTags, linked, isSearched }: ColumnsInput): Columns => [
  {
    key: 'choose',
    width: WIDTHS.choice,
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
    width: WIDTHS.tags,
    render: (_item, payee) => <PayeeTags payee={payee} known={knownTags} autoFocus={payee.name === linked && !isSearched} />,
  },
  ...USE_COLUMNS,
];
