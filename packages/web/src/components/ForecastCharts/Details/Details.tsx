import styles from './Details.module.css';
import type { ReactNode } from 'react';
import { Typography, Flex } from 'antd';

interface DetailsProperties {
  readonly title: string;
  readonly rows: { readonly name: ReactNode; readonly value: string }[];
  readonly children?: ReactNode;
}

export function Details({ title, rows, children }: DetailsProperties) {
  return (
    <div className={styles['chartDetails']}>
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
