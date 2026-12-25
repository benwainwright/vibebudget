import type { ReactNode } from 'react';
import { Typography } from 'antd';
import { definedOnly } from '@budget/core';

export function Muted({ children, small }: { children: ReactNode; small?: boolean }) {
  return (
    <Typography.Text type="secondary" {...definedOnly({ style: small ? { fontSize: 12 } : undefined })}>
      {children}
    </Typography.Text>
  );
}
