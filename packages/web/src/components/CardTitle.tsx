import type { ReactNode } from 'react';
import { Typography } from 'antd';
import { hasText } from '@budget/core';
import { Muted } from './Muted.tsx';

interface CardTitleProperties {
  readonly children: ReactNode;
  readonly note?: string;
}

export function CardTitle({ children, note }: CardTitleProperties) {
  return (
    <>
      <Typography.Title level={3} style={{ margin: 0, fontSize: 16 }}>
        {children}
      </Typography.Title>
      {hasText(note) && (
        <div style={{ whiteSpace: 'normal' }}>
          <Muted small>{note}</Muted>
        </div>
      )}
    </>
  );
}
