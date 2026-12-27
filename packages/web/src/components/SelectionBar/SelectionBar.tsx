import { Button, Flex, Typography } from 'antd';
import type { ReactNode } from 'react';
import styles from './SelectionBar.module.css';

interface SelectionBarProperties {
  readonly label: string;
  readonly count: number;
  readonly pickAll?: ReactNode;
  readonly onClear: () => void;
  readonly children: ReactNode;
}

export function SelectionBar({ label, count, pickAll, onClear, children }: SelectionBarProperties) {
  if (count === 0) {
    return null;
  }
  return (
    <Flex gap={8} align="center" wrap className={styles['selectionBar']} data-hides-add role="toolbar" aria-label={label}>
      {pickAll}
      <Typography.Text strong>{count} chosen</Typography.Text>
      {children}
      <Button type="text" onClick={onClear}>
        Clear
      </Button>
    </Flex>
  );
}
