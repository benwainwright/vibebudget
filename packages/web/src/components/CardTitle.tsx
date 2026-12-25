import type { ReactNode } from 'react';
import { Typography } from 'antd';

interface CardTitleProperties {
  readonly children: ReactNode;
}

export function CardTitle({ children }: CardTitleProperties) {
  return (
    <Typography.Title level={3} style={{ margin: 0, fontSize: 16 }}>
      {children}
    </Typography.Title>
  );
}
