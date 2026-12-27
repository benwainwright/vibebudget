import { Card } from 'antd';
import type { ReactNode } from 'react';
import styles from './DashboardCard.module.css';
import { CardTitle } from '#src/components/core/CardTitle.tsx';

interface DashboardCardProperties {
  readonly title: string;
  readonly extra?: ReactNode;
  readonly children: ReactNode;
}

export function DashboardCard({ title, extra, children }: DashboardCardProperties) {
  return (
    <Card
      className={String(styles['dashboardCard'])}
      title={<CardTitle>{title}</CardTitle>}
      extra={extra}
    >
      {children}
    </Card>
  );
}
