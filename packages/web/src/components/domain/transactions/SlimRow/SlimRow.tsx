import { CutShort } from '#src/components/core/CutShort.tsx';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { SlimDate } from './SlimDate.tsx';
import styles from './SlimRow.module.css';

interface SlimRowProperties {
  readonly testId: string;
  readonly date: string;
  readonly name: string;
  readonly to: string;
  readonly category: ReactNode;
  readonly edit: ReactNode;
  readonly amount: ReactNode;
}

export function SlimRow({ testId, date, name, to, category, edit, amount }: SlimRowProperties) {
  return (
    <div className={styles['row']} data-testid={testId}>
      <SlimDate date={date} />
      <Link className={styles['name']} to={to}>
        <CutShort text={name} />
      </Link>
      <span className={styles['category']}>{category}</span>
      <span className={styles['edit']}>{edit}</span>
      <span className={styles['amount']}>{amount}</span>
    </div>
  );
}
