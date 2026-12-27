import type { Account, Category } from '@budget/core';
import { useState } from 'react';
import { isTransferChoice } from '#src/components/CategorySelect/category-choice.ts';
import { categoryName } from '#src/lib/labels.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import type { CategorySelectProperties } from '#src/components/CategorySelect/types.ts';

export interface LazyCategorySelectProperties extends Pick<CategorySelectProperties, 'label' | 'value' | 'onChange' | 'transferAccounts'> {
  readonly categories: readonly Category[];
  readonly accounts: Account[] | undefined;
  readonly onSplit?: () => void;
}

export function useLazyCategorySelect({ value, categories, accounts, onChange, onSplit }: LazyCategorySelectProperties) {
  const [active, setActive] = useState(false);
  const isPhone = !useIsAtLeast('sm');
  const close = () => {
    setActive(false);
  };
  return {
    isSheetOpen: active && isPhone,
    isListOpen: active && !isPhone,
    isTransfer: isTransferChoice(value),
    name: value === null ? '' : categoryName({ categoryId: value, categories, accounts }),
    open: () => {
      setActive(true);
    },
    close,
    change: (categoryId: string | null) => {
      close();
      onChange(categoryId);
    },
    split:
      onSplit &&
      (() => {
        close();
        onSplit();
      }),
  };
}
