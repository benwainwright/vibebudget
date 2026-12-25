import type { ReactNode } from 'react';
import styles from './SlimRow.module.css';

interface SlimListProperties {
  readonly testId: string;
  readonly children: ReactNode;
}

export function SlimList({ testId, children }: SlimListProperties) {
  return (
    <div className={styles['list']} data-testid={testId}>
      {children}
    </div>
  );
}
