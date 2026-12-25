import type { ReactNode } from 'react';
import styles from './Outdated.module.css';

interface OutdatedProperties {
  readonly isOutdated: boolean;
  readonly children: ReactNode;
}

export function Outdated({ isOutdated, children }: OutdatedProperties) {
  return (
    <div aria-busy={isOutdated} className={isOutdated ? styles['outdated'] : undefined}>
      {children}
    </div>
  );
}
