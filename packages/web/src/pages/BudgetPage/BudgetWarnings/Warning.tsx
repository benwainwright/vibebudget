import { Tag } from 'antd';
import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import { ButtonWithPopover } from '#src/components/core/ButtonWithPopover/ButtonWithPopover.tsx';
import styles from './BudgetWarnings.module.css';

interface WarningProperties {
  readonly text: string;
  readonly explanation: ReactNode;
  readonly color?: 'red' | 'blue';
}

export function Warning({ text, explanation, color = 'red' }: WarningProperties) {
  return (
    <ButtonWithPopover opens={{ label: text, content: <div style={{ maxWidth: 320 }}>{explanation}</div> }}>
      <Tag color={color} className={clsx(styles['warning'])}>
        {text}
      </Tag>
    </ButtonWithPopover>
  );
}
