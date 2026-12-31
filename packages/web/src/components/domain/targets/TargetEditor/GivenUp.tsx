import styles from './TargetEditor.module.css';
import { formatMonth, type Minor, type Month } from '@budget/core';
import { Flex, Button } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';

interface GivenUpProperties {
  readonly month: Month;
  readonly amount: Minor;
  readonly onAskAgain: () => void;
}

export function GivenUp({ month, amount, onAskAgain }: GivenUpProperties) {
  return (
    amount > 0 && (
      <Flex vertical gap={8} align="flex-start" className={styles['targetAction']}>
        <Button onClick={onAskAgain}>Ask for {formatMoneyAmount(amount)} again</Button>
        <Muted small>
          You moved this money out, so the target asks for {formatMoneyAmount(amount)} less in {formatMonth(month)} and auto budget won’t
          put it back. Scheduled payments are still funded.
        </Muted>
      </Flex>
    )
  );
}
