import { useId } from 'react';
import { categoryOptions, NONE_OPTION, SPLIT_OPTION } from './category-options.tsx';
import type { CategorySelectProperties } from './types.ts';

export interface FullCategorySelectProperties extends CategorySelectProperties {
  readonly hideLabel?: boolean;
  readonly opened?: boolean;
  readonly onClose?: () => void;
  readonly onSplit?: (() => void) | undefined;
  readonly offerNone?: boolean;
}

const NONE_GROUP = { label: 'None', title: 'None', options: [{ value: NONE_OPTION, label: 'Uncategorised' }] };
const SPLIT_GROUP = { label: 'More', title: 'More', options: [{ value: SPLIT_OPTION, label: 'Split across categories…' }] };

export function useCategorySelect(properties: FullCategorySelectProperties) {
  const { value, groups, categories, transferAccounts, onChange, onClose, onSplit, offerNone } = properties;
  return {
    id: useId(),
    options: [
      ...(offerNone === true && value !== null ? [NONE_GROUP] : []),
      ...categoryOptions({ groups, categories, transferAccounts }),
      ...(onSplit ? [SPLIT_GROUP] : []),
    ],
    onOpenChange: (isOpen: boolean) => {
      if (!isOpen) {
        onClose?.();
      }
    },
    choose: (next: string | undefined) => {
      if (next === SPLIT_OPTION) {
        onSplit?.();
      } else {
        onChange(next === undefined || next === NONE_OPTION ? null : next);
      }
    },
  };
}
