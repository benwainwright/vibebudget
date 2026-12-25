import type { ReactNode } from 'react';
import { Typography } from 'antd';

export function CardTitle({ children }: { children: ReactNode }) {
  return (
    <Typography.Title level={3} style={{ margin: 0, fontSize: 16 }}>
      {children}
    </Typography.Title>
  );
}
