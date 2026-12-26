import type { Account } from '@budget/core';
import { useState } from 'react';
import { isTransferChoice } from '#src/components/CategorySelect/category-options.tsx';
import { categoryName } from '#src/lib/labels.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import type { CategorySelectProperties } from '#src/components/CategorySelect/types.ts';

export interface LazyCategorySelectProperties extends CategorySelectProperties {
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
