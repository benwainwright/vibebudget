import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import styles from './SlimRow.module.css';

interface SlimListProperties {
  readonly testId: string;
  readonly children: ReactNode;
}

export function SlimList({ testId, children }: SlimListProperties) {
  return (
    <ul className={clsx('plain-list', styles['list'])} data-testid={testId}>
      {children}
    </ul>
  );
}
