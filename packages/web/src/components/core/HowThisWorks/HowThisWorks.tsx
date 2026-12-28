import type { ReactNode } from 'react';
import { Muted } from '#src/components/core/Muted.tsx';
import styles from './HowThisWorks.module.css';

interface HowThisWorksProperties {
  readonly title?: string;
  readonly children: ReactNode;
}

export function HowThisWorks({ title = 'How this works', children }: HowThisWorksProperties) {
  return (
    <details className={styles['howThisWorks']}>
      <summary>{title}</summary>
      <Muted>{children}</Muted>
    </details>
  );
}
