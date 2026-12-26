import { clsx } from 'clsx';
import { Muted } from '#src/components/Muted.tsx';
import styles from './CategorySummary.module.css';

export function NothingTicked() {
  return (
    <div className={clsx(styles['categorySummary'], styles['beside'])}>
      <Muted>Tick categories to add them up here.</Muted>
    </div>
  );
}
