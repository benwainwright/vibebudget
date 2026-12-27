import { clsx } from 'clsx';
import { DownOutlined } from '@ant-design/icons';
import type { RefObject } from 'react';
import styles from './CategoryField.module.css';
import { useCategoryField } from './useCategoryField.ts';

const PLACEHOLDER = 'Choose category';

export interface CategoryFieldProperties {
  readonly label: string;
  readonly name: string;
  readonly quiet: boolean;
  readonly opensPanel?: boolean;
  readonly onOpen: () => void;
  readonly field?: RefObject<HTMLButtonElement | null> | undefined;
}

export function CategoryField({
  label,
  name,
  quiet,
  opensPanel = false,
  onOpen,
  field,
}: CategoryFieldProperties) {
  const { isPhone, isPanel, openByKey } = useCategoryField({ opensPanel, onOpen });
  const shown = name || PLACEHOLDER;
  return (
    <button
      type="button"
      ref={field}
      aria-label={`${label}: ${shown}`}
      aria-haspopup={isPanel ? 'dialog' : 'listbox'}
      className={styles['field']}
      onClick={onOpen}
      onKeyDown={openByKey}
    >
      <span className={clsx(styles['text'], quiet && styles['quiet'], !name && styles['missing'])}>
        {shown}
      </span>
      {!isPhone && <DownOutlined aria-hidden className={styles['arrow']} />}
    </button>
  );
}
