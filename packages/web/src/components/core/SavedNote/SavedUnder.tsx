import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import { SavedNote } from './SavedNote.tsx';
import type { Saving } from './saving.ts';
import styles from './SavedNote.module.css';

interface SavedUnderProperties {
  readonly saving: Saving;
  readonly isWide?: boolean;
  readonly children: ReactNode;
}

export function SavedUnder({ saving, isWide = false, children }: SavedUnderProperties) {
  return (
    <div className={clsx(styles['beside'], isWide && styles['wide'])}>
      {children}
      <div className={styles['under']}>
        <SavedNote saving={saving} />
      </div>
    </div>
  );
}
