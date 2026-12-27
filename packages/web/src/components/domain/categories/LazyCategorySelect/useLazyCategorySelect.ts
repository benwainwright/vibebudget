import type { Account, Category } from '@budget/core';
import { useLayoutEffect, useRef, useState } from 'react';
import { isTransferChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { categoryName } from '#src/lib/labels.ts';
import { useIsAtLeast } from '#src/lib/useIsAtLeast.ts';
import { isFocusLost } from '#src/lib/focusable.ts';
import type { CategorySelectProperties } from '#src/components/domain/categories/CategorySelect/types.ts';

export interface LazyCategorySelectProperties extends Pick<
  CategorySelectProperties,
  'label' | 'value' | 'onChange' | 'transferAccounts'
> {
  readonly categories: readonly Category[];
  readonly accounts: Account[] | undefined;
  readonly onSplit?: () => void;
}

function useReturnedFocus(isListOpen: boolean) {
  const field = useRef<HTMLButtonElement>(null);
  const last = useRef(isListOpen);
  useLayoutEffect(() => {
    if (!isListOpen && last.current && isFocusLost()) {
      field.current?.focus({ preventScroll: true });
    }
    last.current = isListOpen;
  }, [isListOpen]);
  return field;
}

export function useLazyCategorySelect({
  value,
  categories,
  accounts,
  onChange,
  onSplit,
}: LazyCategorySelectProperties) {
  const [active, setActive] = useState(false);
  const isPhone = !useIsAtLeast('sm');
  const isListOpen = active && !isPhone;
  const field = useReturnedFocus(isListOpen);
  const close = () => {
    setActive(false);
  };
  return {
    isSheetOpen: active && isPhone,
    isListOpen,
    field,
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
