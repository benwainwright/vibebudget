import { hasContent } from '#src/lib/has-content.ts';
import type { ReactNode } from 'react';
import { Typography } from 'antd';

interface PageHeaderProperties {
  readonly title: ReactNode;
  readonly extra?: ReactNode;
}

export function PageHeader({ title, extra }: PageHeaderProperties) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <Typography.Title level={2} style={{ margin: 0 }}>
        {title}
      </Typography.Title>
      {hasContent(extra) && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{extra}</div>}
    </div>
  );
}
