import type { ReactNode } from 'react';
import styles from './SpokenOnly.module.css';

interface SpokenOnlyProperties {
  readonly children: ReactNode;
}

export function SpokenOnly({ children }: SpokenOnlyProperties) {
  return <span className={styles['spokenOnly']}>{children}</span>;
}
