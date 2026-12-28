import { INCOME_CATEGORY_ID } from '@budget/core';
import { CategorySelect } from '#src/components/domain/categories/CategorySelect/CategorySelect.tsx';

export interface WithdrawalsChoice {
  readonly isShown: boolean;
  readonly withdrawalsFrom: string | null;
  readonly setWithdrawalsFrom: (categoryId: string | null) => void;
}

export function WithdrawalsFrom({ isShown, withdrawalsFrom, setWithdrawalsFrom }: WithdrawalsChoice) {
  return (
    isShown && (
      <CategorySelect
        label="Take withdrawals from"
        description="Money you move into this account comes out of this category, starting with this month’s."
        isRequired
        value={withdrawalsFrom ?? INCOME_CATEGORY_ID}
        onChange={(categoryId) => {
          setWithdrawalsFrom(categoryId === INCOME_CATEGORY_ID ? null : categoryId);
        }}
      />
    )
  );
}
