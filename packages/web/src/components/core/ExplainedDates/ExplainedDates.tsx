import type { ReactNode } from 'react';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import styles from './ExplainedDates.module.css';

interface ExplainedDatesProperties {
  readonly dates: ReactNode;
  readonly children: ReactNode;
}

export function ExplainedDates({ dates, children }: ExplainedDatesProperties) {
  return (
    <div className={styles['explainedDates']}>
      {dates}
      <HowThisWorks>{children}</HowThisWorks>
    </div>
  );
}
