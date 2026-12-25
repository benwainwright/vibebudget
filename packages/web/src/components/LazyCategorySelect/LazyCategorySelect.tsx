import { type Properties, CategorySelect } from '../CategorySelect/CategorySelect.tsx';
import type { Account } from '@budget/core';
import { useState } from 'react';
import { categoryName } from '../../lib/labels.ts';

export function LazyCategorySelect({
  accounts,
  ...properties
}: Properties & {
  accounts: Account[] | undefined;
  onSplit?: () => void;
}) {
  const [active, setActive] = useState(false);
  if (active) {
    return (
      <CategorySelect
        {...properties}
        onSplit={
          properties.onSplit &&
          (() => {
            setActive(false);
            properties.onSplit?.();
          })
        }
        opened
        offerNone
        onClose={() => {
          setActive(false);
        }}
        onChange={(categoryId) => {
          setActive(false);
          properties.onChange(categoryId);
        }}
      />
    );
  }
  const name = properties.value === null ? '' : categoryName({ categoryId: properties.value, categories: properties.categories, accounts });
  return (
    <input
      aria-label={properties.label}
      placeholder="Uncategorised"
      value={name}
      readOnly
      className={properties.value === null ? 'cell-field cell-field-error' : 'cell-field'}
      onFocus={() => {
        setActive(true);
      }}
    />
  );
}
