import type { ReactNode } from 'react';
import { SavedNote } from './SavedNote.tsx';
import type { Saving } from './saving.ts';
import styles from './SavedNote.module.css';

interface SavedUnderProperties {
  readonly saving: Saving;
  readonly children: ReactNode;
}

export function SavedUnder({ saving, children }: SavedUnderProperties) {
  return (
    <div className={styles['beside']}>
      {children}
      <div className={styles['under']}>
        <SavedNote saving={saving} />
      </div>
    </div>
  );
}
