import { Card } from 'antd';
import type { ReactNode } from 'react';
import { CardTitle } from '../../../components/CardTitle/CardTitle.tsx';

interface DashboardCardProperties {
  readonly title: string;
  readonly extra?: ReactNode;
  readonly children: ReactNode;
}

export function DashboardCard({ title, extra, children }: DashboardCardProperties) {
  return (
    <Card title={<CardTitle>{title}</CardTitle>} extra={extra}>
      {children}
    </Card>
  );
}
