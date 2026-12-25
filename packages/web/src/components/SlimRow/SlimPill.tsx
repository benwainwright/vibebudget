import { definedOnly } from '@budget/core';
import { Tag } from 'antd';
import type { ReactNode } from 'react';
import styles from './SlimRow.module.css';

interface SlimPillProperties {
  readonly color?: 'blue' | 'orange' | 'red';
  readonly title?: string | undefined;
  readonly children: ReactNode;
}

export function SlimPill({ color, title, children }: SlimPillProperties) {
  return (
    <Tag className={String(styles['pill'])} {...definedOnly({ color, title })}>
      {children}
    </Tag>
  );
}
