import styles from './LazyCategorySelect.module.css';
import { CategoryField } from '#src/components/domain/categories/CategoryField/CategoryField.tsx';
import { CategoryPanel } from '#src/components/domain/categories/CategorySheet/CategoryPanel.tsx';
import { CategoryList } from '#src/components/domain/categories/CategorySelect/CategoryList.tsx';
import {
  useLazyCategorySelect,
  type LazyCategorySelectProperties,
} from './useLazyCategorySelect.ts';

export function LazyCategorySelect(properties: LazyCategorySelectProperties) {
  const { isSheetOpen, isListOpen, field, name, isTransfer, open, close, change, split } =
    useLazyCategorySelect(properties);
  const { label, value, transferAccounts } = properties;
  const choosing = { label, value, transferAccounts, onSplit: split, onChange: change };
  if (isListOpen) {
    return (
      <div className={styles['open']}>
        <CategoryList {...choosing} onClose={close} />
      </div>
    );
  }
  return (
    <>
      <CategoryField field={field} label={label} name={name} quiet={isTransfer} onOpen={open} />
      <CategoryPanel {...choosing} open={isSheetOpen} onClose={close} />
    </>
  );
}
