import styles from './TargetEditor.module.css';
import {
  type TargetRule,
  type Month,
  isShortTarget,
  formatMonth,
  addMonths,
  targetDates,
  addDays,
} from '@budget/core';
import { Flex, Button } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';

function snoozeEffect(rule: TargetRule, month: Month): string {
  if (isShortTarget(rule)) {
    return `It’s back as normal in ${formatMonth(addMonths(month, 1))}.`;
  }
  const isDueNow =
    targetDates({ rule, start: `${month}-01`, to: addDays(`${addMonths(month, 1)}-01`, -1) })
      .length > 0;
  return isDueNow
    ? 'It’s due this month, so there are no later months to make up the difference before then.'
    : 'The other months up to when it’s due make up the difference.';
}

interface SnoozeProperties {
  readonly month: Month;
  readonly rule: TargetRule;
  readonly snoozed: boolean;
  readonly onChange: (isSnoozed: boolean) => void;
}

export function Snooze({ month, rule, snoozed, onChange }: SnoozeProperties) {
  return (
    <Flex vertical gap={8} align="flex-start" className={styles['targetAction']}>
      <Button
        onClick={() => {
          onChange(!snoozed);
        }}
      >
        {snoozed ? `Stop snoozing in ${formatMonth(month)}` : `Snooze in ${formatMonth(month)}`}
      </Button>
      <Muted small>
        {snoozed
          ? 'Snoozed, so it asks for no money this month.'
          : 'It’ll ask for no money this month.'}{' '}
        Scheduled payments are still funded. {snoozeEffect(rule, month)}
      </Muted>
    </Flex>
  );
}
