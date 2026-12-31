import { describePeriodsText } from '#src/auto-budget/run-text.ts';
import type { Section } from '#src/auto-budget/sections.ts';
import type { Outcome } from '#src/auto-budget/types.ts';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import styles from './RunDetails.module.css';

interface HowItDecidedProperties {
  readonly periods: Outcome['periods'];
  readonly sections: readonly Section[];
}

export function HowItDecided({ periods, sections }: HowItDecidedProperties) {
  const reasons = [...new Set(sections.map(({ why }) => why))];
  if (periods.length === 0 && reasons.length === 0) {
    return null;
  }
  return (
    <HowThisWorks title="How it decided">
      <ul className={styles['reasons']}>
        {periods.length > 0 && (
          <li>
            It planned one pay period at a time: {describePeriodsText(periods)}. Each period’s scheduled payments come before its month’s
            targets, then any weekly or monthly ones due early the next month, before your next pay day.
          </li>
        )}
        {reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </HowThisWorks>
  );
}
