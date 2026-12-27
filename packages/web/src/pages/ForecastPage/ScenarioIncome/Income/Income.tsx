import { clsx } from 'clsx';
import styles from './Income.module.css';
import { IncomeButtons } from './IncomeButtons.tsx';
import { Flex, Typography } from 'antd';
import { money } from '#src/lib/format.ts';
import { Muted } from '#src/components/core/Muted.tsx';

export interface IncomeProperties {
  readonly name: string;
  readonly amount: number | null;
  readonly detail: string;
  readonly changed?: boolean;
  readonly gone?: boolean;
  readonly onEdit?: (() => void) | undefined;
  readonly onRemove?: (() => void) | undefined;
  readonly onPutBack?: (() => void) | undefined;
}

export function Income({
  name,
  amount,
  detail,
  changed = false,
  gone = false,
  onEdit,
  onRemove,
  onPutBack,
}: IncomeProperties) {
  return (
    <div
      className={
        changed || gone
          ? clsx(styles['scenarioIncome'], styles['scenarioChanged'])
          : styles['scenarioIncome']
      }
      data-testid={`income-${name}`}
    >
      <Flex vertical style={{ minWidth: 0, flex: 1 }}>
        <Typography.Text delete={gone}>
          {name} <strong>{amount === null ? 'any amount' : money(amount)}</strong>
        </Typography.Text>
        <Muted small>{detail}</Muted>
      </Flex>
      <IncomeButtons onPutBack={onPutBack} name={name} onEdit={onEdit} onRemove={onRemove} />
    </div>
  );
}
