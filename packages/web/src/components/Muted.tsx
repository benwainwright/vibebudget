import type { ReactNode } from 'react';
import { Typography } from 'antd';
import { definedOnly } from '@budget/core';

interface MutedProperties {
  readonly children: ReactNode;
  readonly small?: boolean;
}

export function Muted({ children, small }: MutedProperties) {
  return (
    <Typography.Text type="secondary" {...definedOnly({ style: small === true ? { fontSize: 12 } : undefined })}>
      {children}
    </Typography.Text>
  );
}
