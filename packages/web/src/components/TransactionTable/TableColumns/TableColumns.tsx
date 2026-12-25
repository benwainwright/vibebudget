import { COLUMN_WIDTHS } from '../table-width.ts';

interface TableColumnsProperties {
  readonly showAccount: boolean;
  readonly showBalance: boolean;
}

export function TableColumns({ showAccount, showBalance }: TableColumnsProperties) {
  return (
    <colgroup>
      <col style={{ width: COLUMN_WIDTHS.pick }} />
      <col style={{ width: COLUMN_WIDTHS.date }} />
      {showAccount && <col style={{ width: COLUMN_WIDTHS.account }} />}
      <col />
      <col style={{ width: COLUMN_WIDTHS.category }} />
      <col style={{ width: COLUMN_WIDTHS.amount }} />
      {showBalance && <col style={{ width: COLUMN_WIDTHS.balance }} />}
      <col style={{ width: COLUMN_WIDTHS.actions }} />
    </colgroup>
  );
}
