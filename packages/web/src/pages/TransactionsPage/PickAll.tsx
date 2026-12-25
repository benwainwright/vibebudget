import type { Transaction } from '@budget/core';
import { Checkbox } from 'antd';
import type { useTransactionsPage } from './useTransactionsPage.ts';

interface PickAllProperties extends Pick<ReturnType<typeof useTransactionsPage>, 'selected' | 'pick'> {
  readonly shownRows: Transaction[];
}

export function PickAll({ selected, shownRows, pick }: Readonly<PickAllProperties>) {
  const isAllPicked = shownRows.length > 0 && shownRows.every((transaction) => selected.includes(transaction));
  return (
    <Checkbox
      aria-label="Choose all shown"
      checked={isAllPicked}
      indeterminate={selected.length > 0 && !isAllPicked}
      disabled={shownRows.length === 0}
      onChange={(event) => {
        pick(
          shownRows.map((transaction) => transaction.id),
          event.target.checked,
        );
      }}
    />
  );
}
