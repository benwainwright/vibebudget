import { TRANSFER_CATEGORY_ID, type Account } from '@budget/core';
import { useState } from 'react';
import { matching } from '#src/components/CategoryPicker/matching.ts';
import { useCategoryChoices, type Choice } from '#src/components/CategoryPicker/useCategoryChoices.ts';
import { followChoice, NONE_OPTION, SPLIT_OPTION, toChoice } from '#src/components/CategorySelect/category-options.tsx';

export interface CategorySheetProperties {
  readonly value: string | null;
  readonly transferAccounts: Account[] | undefined;
  readonly onChange: (categoryId: string | null) => void;
  readonly onSplit: (() => void) | undefined;
}

const NONE: Choice = { id: NONE_OPTION, name: 'Uncategorised', group: 'None', available: null };
const SPLIT: Choice = { id: SPLIT_OPTION, name: 'Split across categories…', group: 'More', available: null };

const transferChoice = ({ id, name }: Account): Choice => ({
  id: String(toChoice(TRANSFER_CATEGORY_ID, id)),
  name: `Transfer: ${name}`,
  group: 'Transfer to or from',
  available: null,
});

export function useCategorySheet({ value, transferAccounts = [], onChange, onSplit }: CategorySheetProperties) {
  const [search, setSearch] = useState('');
  const choices = [
    ...(value === null ? [] : [NONE]),
    ...useCategoryChoices(true),
    ...transferAccounts.map((account) => transferChoice(account)),
    ...(onSplit ? [SPLIT] : []),
  ];
  return {
    search,
    setSearch,
    shown: matching(choices, search),
    pick: ({ id }: Choice) => {
      followChoice(id, { onChange, onSplit });
    },
  };
}
