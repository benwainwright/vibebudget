import { nameTip } from '#src/lib/tip.ts';
import styles from './BudgetTable/BudgetTable.module.css';
import type { ReactNode } from 'react';
import { Button } from 'antd';

interface RowToolProperties {
  readonly label: string;
  readonly icon: ReactNode;
  readonly disabled: boolean;
  readonly onClick: () => void;
}

export function RowTool({ label, icon, disabled, onClick }: RowToolProperties) {
  return (
    <span className={styles['rowTool']}>
      <Button
        type="text"
        size="small"
        icon={icon}
        {...nameTip(label)}
        disabled={disabled}
        onClick={onClick}
      />
    </span>
  );
}
