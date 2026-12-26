import { clsx } from 'clsx';
import { DownOutlined } from '@ant-design/icons';
import { CategoryInput } from './CategoryInput.tsx';
import styles from './CategoryField.module.css';
import { useCategoryField } from './useCategoryField.ts';

const PLACEHOLDER = 'Choose category';

interface CategoryFieldProperties {
  readonly label: string;
  readonly name: string;
  readonly quiet: boolean;
  readonly opensPanel?: boolean;
  readonly onOpen: () => void;
}

export function CategoryField({ label, name, quiet, opensPanel = false, onOpen }: CategoryFieldProperties) {
  const { isPhone } = useCategoryField();
  const look = clsx(styles['text'], quiet && styles['quiet'], !name && styles['missing']);
  if (isPhone || opensPanel) {
    return (
      <button
        type="button"
        aria-label={`${label}: ${name || PLACEHOLDER}`}
        aria-haspopup="dialog"
        className={styles['tap']}
        onClick={onOpen}
      >
        <span className={look}>{name || PLACEHOLDER}</span>
        {!isPhone && <DownOutlined aria-hidden className={styles['arrow']} />}
      </button>
    );
  }
  return (
    <span className={styles['field']}>
      <CategoryInput aria-label={label} placeholder={PLACEHOLDER} value={name} className={look} onFocus={onOpen} />
      <DownOutlined aria-hidden className={styles['arrow']} />
    </span>
  );
}
