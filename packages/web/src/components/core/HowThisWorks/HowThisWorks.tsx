import type { ReactNode } from 'react';
import { Muted } from '#src/components/core/Muted.tsx';
import styles from './HowThisWorks.module.css';

interface HowThisWorksProperties {
  readonly children: ReactNode;
}

export function HowThisWorks({ children }: HowThisWorksProperties) {
  return (
    <details className={styles['howThisWorks']}>
      <summary>How this works</summary>
      <Muted>{children}</Muted>
    </details>
  );
}
