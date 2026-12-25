import { clsx } from 'clsx';
import styles from './LazyCategorySelect.module.css';
import { CategorySelect } from '#src/components/CategorySelect/CategorySelect.tsx';
import { useLazyCategorySelect, type LazyCategorySelectProperties } from './useLazyCategorySelect.ts';

export function LazyCategorySelect(properties: LazyCategorySelectProperties) {
  const { active, name, open, close, change, split } = useLazyCategorySelect(properties);
  const { label, value, groups, categories, transferAccounts } = properties;
  if (active) {
    return (
      <CategorySelect
        label={label}
        value={value}
        groups={groups}
        categories={categories}
        transferAccounts={transferAccounts}
        onSplit={split}
        opened
        offerNone
        onClose={close}
        onChange={change}
      />
    );
  }
  return (
    <input
      aria-label={label}
      placeholder="Uncategorised"
      value={name}
      readOnly
      className={value === null ? clsx(styles['cellField'], styles['cellFieldError']) : styles['cellField']}
      onFocus={open}
    />
  );
}
