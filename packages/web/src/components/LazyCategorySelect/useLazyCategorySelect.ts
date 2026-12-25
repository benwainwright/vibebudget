import type { Account } from '@budget/core';
import { useState } from 'react';
import { categoryName } from '#src/lib/labels.ts';
import type { CategorySelectProperties } from '#src/components/CategorySelect/types.ts';

export interface LazyCategorySelectProperties extends CategorySelectProperties {
  readonly accounts: Account[] | undefined;
  readonly onSplit?: () => void;
}

export function useLazyCategorySelect({ value, categories, accounts, onChange, onSplit }: LazyCategorySelectProperties) {
  const [active, setActive] = useState(false);
  const close = () => {
    setActive(false);
  };
  return {
    active,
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
