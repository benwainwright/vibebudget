import type { ReactNode } from 'react';
import { Typography } from 'antd';
import { pickDefined } from '@budget/core';

interface MutedProperties {
  readonly children: ReactNode;
  readonly small?: boolean;
}

export function Muted({ children, small }: MutedProperties) {
  return (
    <Typography.Text type="secondary" {...pickDefined({ style: small === true ? { fontSize: '0.75rem' } : undefined })}>
      {children}
    </Typography.Text>
  );
}
