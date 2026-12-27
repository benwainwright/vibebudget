import styles from './SlimRow.module.css';
import { hasText } from '@budget/core';
import { formatDate } from '#src/lib/format.ts';

const DATE_PARTS = 3;

interface SlimDateProperties {
  readonly date: string;
}

export function SlimDate({ date }: SlimDateProperties) {
  const full = formatDate(date);
  const [day, month, year] = full.split(' ', DATE_PARTS);
  return (
    <span className={styles['date']} title={full}>
      {day} {month}
      {hasText(year) && <span className={styles['year']}> {year}</span>}
    </span>
  );
}
