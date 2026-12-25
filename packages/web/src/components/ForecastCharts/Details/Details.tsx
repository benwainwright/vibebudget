import type { ReactNode } from 'react';
import { Typography, Flex } from 'antd';

export function Details({ title, rows, children }: { title: string; rows: { name: ReactNode; value: string }[]; children?: ReactNode }) {
  return (
    <div className="chart-details">
      <Typography.Text strong>{title}</Typography.Text>
      {rows.map((row, index) => (
        <Flex key={index} justify="space-between" gap={16}>
          {row.name}
          <span className="num">{row.value}</span>
        </Flex>
      ))}
      {children}
    </div>
  );
}
