import { INCOME_CATEGORY_ID, SPLIT_CATEGORY_ID, type Transaction } from '@budget/core';
import { useState } from 'react';
import { useAccounts, useAwaiting, useCategories } from '#src/queries/use-queries.ts';

const NAMES = new Map([
  [SPLIT_CATEGORY_ID, 'Split'],
  [INCOME_CATEGORY_ID, 'Ready to Assign'],
]);

export function useWaitingForBank() {
  const { data: list = [] } = useAwaiting();
  const categories = useCategories().data?.categories;
  const accounts = useAccounts().data;
  const [openId, setOpenId] = useState<string | null>(null);

  const categoryName = (id: string | null) =>
    NAMES.get(String(id)) ??
    categories?.find((category) => category.id === id)?.name ??
    'Uncategorised';
  const describe = ({ categoryId, accountId }: Transaction) => ({
    category: categoryName(categoryId),
    account: accounts?.find((account) => account.id === accountId)?.name ?? '',
  });
  return {
    list,
    opened: list.find((transaction) => transaction.id === openId),
    describe,
    open: setOpenId,
    close: () => {
      setOpenId(null);
    },
  };
}
