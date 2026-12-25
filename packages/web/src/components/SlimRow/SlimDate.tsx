import styles from './SlimRow.module.css';
import { formatDate } from '#src/lib/format.ts';

interface SlimDateProperties {
  readonly date: string;
}

export function SlimDate({ date }: SlimDateProperties) {
  const full = formatDate(date);
  const year = full.lastIndexOf(' ');
  return (
    <span className={styles['date']} title={full}>
      {full.slice(0, year)}
      <span className={styles['year']}>{full.slice(year)}</span>
    </span>
  );
}
