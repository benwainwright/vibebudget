import type { ReactNode } from 'react';
import { hasContent } from '#src/lib/has-content.ts';
import { PageTitle } from './PageTitle.tsx';
import styles from './PageHeader.module.css';

interface PageHeaderProperties {
  readonly title: ReactNode;
  readonly extra?: ReactNode;
  readonly beside?: ReactNode;
}

export function PageHeader({ title, extra, beside }: PageHeaderProperties) {
  return (
    <div className={styles['pageHeader']}>
      <PageTitle beside={beside}>{title}</PageTitle>
      {hasContent(extra) && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{extra}</div>
      )}
    </div>
  );
}
