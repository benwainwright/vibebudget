import { clsx } from 'clsx';
import styles from './ScenarioGrid.module.css';
import { formatMonth, type Minor, type Month, hasText } from '@budget/core';
import { PlainButton } from '#src/components/core/PlainButton.tsx';
import { formatMoneyAmount, formatWhole } from '#src/lib/format.ts';

interface GridCellProperties {
  readonly name: string;
  readonly month: Month;
  readonly need: Minor;
  readonly was: Minor;
  readonly asked: boolean;
  readonly onOpen: () => void;
}

export function GridCell({ name, month, need, was, asked, onOpen }: GridCellProperties) {
  const usual = need === was ? undefined : `${formatMoneyAmount(was)} in your budget`;
  const label = `${name}, ${formatMonth(month)}: ${formatMoneyAmount(need)}`;
  return (
    <td className={hasText(usual) ? clsx('num', styles['scenarioChanged']) : 'num'}>
      <PlainButton
        aria-label={hasText(usual) ? `${label}, ${usual}` : label}
        {...(hasText(usual) && { 'data-tip': usual })}
        onClick={onOpen}
      >
        {need !== 0 || asked ? formatWhole(need) : '–'}
      </PlainButton>
    </td>
  );
}
