import { Checkbox } from 'antd';
import type { useTransactionsPage } from '../useTransactionsPage.ts';

type PickAllProperties = Readonly<Pick<ReturnType<typeof useTransactionsPage>, 'isAllShownPicked' | 'selected' | 'shownRows' | 'pick'>>;

export function PickAll({ isAllShownPicked, selected, shownRows, pick }: PickAllProperties) {
  return (
    <Checkbox
      aria-label="Choose all shown"
      checked={isAllShownPicked}
      indeterminate={selected.length > 0 && !isAllShownPicked}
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
