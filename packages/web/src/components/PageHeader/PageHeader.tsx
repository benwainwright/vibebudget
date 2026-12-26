import type { ReactNode } from 'react';
import { hasContent } from '#src/lib/has-content.ts';
import { PageTitle } from './PageTitle.tsx';
import styles from './PageHeader.module.css';

interface PageHeaderProperties {
  readonly title: ReactNode;
  readonly extra?: ReactNode;
  readonly hasExtraBelow?: boolean;
}

export function PageHeader({ title, extra, hasExtraBelow = false }: PageHeaderProperties) {
  return (
    <div className={styles['pageHeader']}>
      <PageTitle>{title}</PageTitle>
      {hasContent(extra) && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', ...(hasExtraBelow && { width: '100%' }) }}>{extra}</div>
      )}
    </div>
  );
}
