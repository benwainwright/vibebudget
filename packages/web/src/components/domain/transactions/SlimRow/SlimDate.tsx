import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { CutShort } from '#src/components/core/CutShort.tsx';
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
    <CutShort className={styles['date']} data-slim="date" text={full}>
      {day} {month}
      {hasText(year) && (
        <>
          <span aria-hidden className={styles['year']}>
            {' '}
            {year}
          </span>
          <SpokenOnly> {year}</SpokenOnly>
        </>
      )}
    </CutShort>
  );
}
