import { hasContent } from '#src/lib/has-content.ts';
import type { ReactNode } from 'react';
import { Typography } from 'antd';

interface PageHeaderProperties {
  readonly title: ReactNode;
  readonly extra?: ReactNode;
  readonly hasExtraBelow?: boolean;
}

export function PageHeader({ title, extra, hasExtraBelow = false }: PageHeaderProperties) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <Typography.Title level={2} style={{ margin: 0 }}>
        {title}
      </Typography.Title>
      {hasContent(extra) && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', ...(hasExtraBelow && { width: '100%' }) }}>{extra}</div>
      )}
    </div>
  );
}
