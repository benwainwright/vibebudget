import { CutShort } from '#src/components/core/CutShort.tsx';
import { pickDefined } from '@budget/core';
import { Tag } from 'antd';
import styles from './SlimRow.module.css';

interface SlimPillProperties {
  readonly color?: 'blue' | 'orange' | 'red';
  readonly children: string;
}

export function SlimPill({ color, children }: SlimPillProperties) {
  return (
    <Tag className={String(styles['pill'])} {...pickDefined({ color })}>
      <CutShort text={children} />
    </Tag>
  );
}
