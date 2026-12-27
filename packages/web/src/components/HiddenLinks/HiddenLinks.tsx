import type { ReactNode } from 'react';
import styles from './HiddenLinks.module.css';

interface HiddenLinksProperties {
  readonly what: string;
  readonly count: number;
  readonly children: ReactNode;
}

export function HiddenLinks({ what, count, children }: HiddenLinksProperties) {
  return (
    count > 0 && (
      <details className={styles['hiddenLinks']}>
        <summary>
          Hidden {what} ({count})
        </summary>
        <ul className="plain-list">{children}</ul>
      </details>
    )
  );
}
