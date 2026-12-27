import type { Saving } from './saving.ts';
import styles from './SavedNote.module.css';

interface SavedNoteProperties {
  readonly saving: Saving;
}

export function SavedNote({ saving }: SavedNoteProperties) {
  return (
    <span role="status" aria-label="Saving" className={styles['savedNote']}>
      {saving.isSuccess && (
        <span key={saving.submittedAt} className={styles['shown']}>
          Saved
        </span>
      )}
    </span>
  );
}
