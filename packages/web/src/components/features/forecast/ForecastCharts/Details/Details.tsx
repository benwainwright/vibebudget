import { Key } from '#src/components/features/forecast/ForecastCharts/Key.tsx';
import { hasText } from '@budget/core';
import { Announced } from '#src/components/core/Announced/Announced.tsx';
import styles from './Details.module.css';
import type { ReactNode } from 'react';
import { Typography, Flex } from 'antd';

interface DetailsProperties {
  readonly title: string;
  readonly rows: readonly {
    readonly name: string;
    readonly value: string;
    readonly colour?: string;
  }[];
  readonly children?: ReactNode;
}

export function Details({ title, rows, children }: DetailsProperties) {
  return (
    <div className={styles['chartDetails']}>
      <Announced
        atOnce
        text={[title, ...rows.map(({ name, value }) => `${name}: ${value}`)].join(', ')}
      />
      <Typography.Text strong>{title}</Typography.Text>
      {rows.map((row, index) => (
        <Flex key={index} justify="space-between" gap={16}>
          {hasText(row.colour) ? <Key colour={row.colour}>{row.name}</Key> : row.name}
          <span className="num">{row.value}</span>
        </Flex>
      ))}
      {children}
    </div>
  );
}
