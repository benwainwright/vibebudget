import { Muted } from '#src/components/core/Muted.tsx';
import styles from './SlimRow.module.css';

export function PendingMark() {
  return (
    <span className={styles['pendingWord']}>
      <Muted small>Pending</Muted>
    </span>
  );
}
