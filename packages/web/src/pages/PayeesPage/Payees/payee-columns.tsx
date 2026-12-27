import { TRANSFER_PAYEE, type PayeeSummary } from '@budget/core';
import { Checkbox, type TableProps } from 'antd';
import { formatDate } from '#src/lib/format.ts';
import { PayeeTags } from '#src/pages/PayeesPage/PayeeTags/PayeeTags.tsx';
import { PickAll } from '#src/components/core/PickAll.tsx';
import { PayeeNameCell } from './PayeeNameCell.tsx';
import type { PayeeList } from './usePayeeList.ts';

type ColumnsInput = Pick<
  PayeeList,
  | 'toggle'
  | 'names'
  | 'pick'
  | 'sortable'
  | 'selected'
  | 'knownTags'
  | 'linked'
  | 'isSearched'
  | 'isNarrow'
>;

type Columns = NonNullable<TableProps<PayeeSummary>['columns']>;

const TAGS_INSET = 12;

const WIDTHS = {
  choice: '3rem',
  tags: '12.5rem',
  count: '9.375rem',
  narrowCount: '5rem',
  last: '8.75rem',
};

const countColumn = ({ isNarrow, sortable }: ColumnsInput): Columns[number] => ({
  title: isNarrow ? 'Used' : 'Transactions',
  dataIndex: 'count',
  key: 'count',
  ...sortable('count'),
  width: isNarrow ? WIDTHS.narrowCount : WIDTHS.count,
  align: 'right',
});

const lastColumn = ({ sortable }: ColumnsInput): Columns[number] => ({
  title: 'Last seen',
  key: 'lastDate',
  ...sortable('lastDate'),
  width: WIDTHS.last,
  render: (_item, payee) => formatDate(payee.lastDate),
});

const nameColumns = ({
  knownTags,
  linked,
  isSearched,
  isNarrow,
  sortable,
}: ColumnsInput): Columns => {
  const tags = (payee: PayeeSummary) => (
    <PayeeTags payee={payee} known={knownTags} autoFocus={payee.name === linked && !isSearched} />
  );
  if (isNarrow) {
    return [
      {
        title: 'Payee and tags',
        key: 'name',
        rowScope: 'row',
        ...sortable('name'),
        render: (_item, payee) => (
          <>
            <PayeeNameCell payee={payee} />
            <div style={{ marginInlineStart: -TAGS_INSET }}>{tags(payee)}</div>
          </>
        ),
      },
    ];
  }
  return [
    {
      title: 'Payee',
      key: 'name',
      rowScope: 'row',
      ...sortable('name'),
      render: (_item, payee) => <PayeeNameCell payee={payee} />,
    },
    { title: 'Tags', key: 'tags', width: WIDTHS.tags, render: (_item, payee) => tags(payee) },
  ];
};

export const payeeColumns = (input: ColumnsInput): Columns => [
  {
    key: 'choose',
    title: <PickAll shown={input.names} picked={input.selected} pick={input.pick} />,
    width: WIDTHS.choice,
    render: (_item, { name }) =>
      name !== TRANSFER_PAYEE && (
        <Checkbox
          aria-label={`Choose ${name}`}
          checked={input.selected.includes(name)}
          onChange={(event) => {
            input.toggle(name, event.nativeEvent.shiftKey);
          }}
        />
      ),
  },
  ...nameColumns(input),
  countColumn(input),
  ...(input.isNarrow ? [] : [lastColumn(input)]),
];
