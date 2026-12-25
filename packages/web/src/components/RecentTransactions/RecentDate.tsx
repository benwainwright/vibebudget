import styles from './RecentTransactions.module.css';
import { formatDate } from '../../lib/format.ts';

interface RecentDateProperties {
  readonly date: string;
}

export function RecentDate({ date }: RecentDateProperties) {
  const full = formatDate(date);
  const year = full.lastIndexOf(' ');
  return (
    <span className={styles['recentDate']} title={full}>
      {full.slice(0, year)}
      <span className={styles['recentYear']}>{full.slice(year)}</span>
    </span>
  );
}
