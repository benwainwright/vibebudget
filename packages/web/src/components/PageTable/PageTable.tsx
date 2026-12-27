import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import styles from './PageTable.module.css';
import { usePageTable } from './usePageTable.ts';

interface PageTableProperties {
  readonly label: string;
  readonly children: ReactNode;
}

export function PageTable({ label, children }: PageTableProperties) {
  const { wrap, isFitting } = usePageTable();
  return (
    <div
      ref={wrap}
      role="region"
      aria-label={label}
      tabIndex={isFitting ? undefined : 0}
      className={clsx('app-table-wrap', isFitting ? 'app-table-page' : styles['tooWide'])}
    >
      {children}
    </div>
  );
}
