import styles from './LazyCategorySelect.module.css';
import { CategoryField } from '#src/components/CategoryField/CategoryField.tsx';
import { CategorySelect } from '#src/components/CategorySelect/CategorySelect.tsx';
import { CategorySheet } from '#src/components/CategorySheet/CategorySheet.tsx';
import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';
import { useLazyCategorySelect, type LazyCategorySelectProperties } from './useLazyCategorySelect.ts';

export function LazyCategorySelect(properties: LazyCategorySelectProperties) {
  const { isSheetOpen, isListOpen, name, isTransfer, open, close, change, split } = useLazyCategorySelect(properties);
  const { label, value, groups, categories, transferAccounts } = properties;
  const choosing = { value, transferAccounts, onSplit: split, onChange: change };
  if (isListOpen) {
    return (
      <div className={styles['open']}>
        <CategorySelect {...choosing} label={label} groups={groups} categories={categories} opened offerNone onClose={close} />
      </div>
    );
  }
  return (
    <>
      <CategoryField label={label} name={name} quiet={isTransfer} onOpen={open} />
      <SlideIn open={isSheetOpen} onClose={close} title={label} bodyStyle={{ padding: 0, display: 'flex', flexDirection: 'column' }}>
        <CategorySheet {...choosing} />
      </SlideIn>
    </>
  );
}
