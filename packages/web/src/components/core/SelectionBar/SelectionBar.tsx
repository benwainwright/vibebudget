import { Flex, Typography } from 'antd';
import type { ReactNode } from 'react';
import { Announced } from '#src/components/core/Announced/Announced.tsx';
import { ClearSelection } from '#src/components/core/ClearSelection.tsx';
import styles from './SelectionBar.module.css';

interface SelectionBarProperties {
  readonly label: string;
  readonly count: number;
  readonly pickAll?: ReactNode;
  readonly onClear: () => void;
  readonly children: ReactNode;
}

export function SelectionBar({ label, count, pickAll, onClear, children }: SelectionBarProperties) {
  return (
    <>
      <Announced text={count === 0 ? 'None chosen' : `${String(count)} chosen`} />
      {count > 0 && (
        <div className={styles['selectionBar']} data-hides-add role="toolbar" aria-label={label}>
          <Flex gap={8} align="center" wrap flex={1}>
            {pickAll}
            <Typography.Text strong>{count} chosen</Typography.Text>
            {children}
          </Flex>
          <div className={styles['clear']}>
            <ClearSelection onClear={onClear} />
          </div>
        </div>
      )}
    </>
  );
}
