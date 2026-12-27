import type { ReactNode } from 'react';
import { Typography } from 'antd';
import { hasText } from '@budget/core';
import { Muted } from './Muted.tsx';

interface CardTitleProperties {
  readonly children: ReactNode;
  readonly note?: string;
}

const NOTE_GAP = 12;

export function CardTitle({ children, note }: CardTitleProperties) {
  return (
    <>
      <Typography.Title
        level={2}
        style={{ margin: 0, paddingBlockStart: hasText(note) ? NOTE_GAP : 0, fontSize: '1rem' }}
      >
        {children}
      </Typography.Title>
      {hasText(note) && (
        <div style={{ whiteSpace: 'normal', fontWeight: 'normal', paddingBlockEnd: NOTE_GAP }}>
          <Muted small>{note}</Muted>
        </div>
      )}
    </>
  );
}
