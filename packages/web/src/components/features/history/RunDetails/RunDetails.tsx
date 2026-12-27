import { PotMoves } from './PotMoves.tsx';
import { StepSection } from './StepSection.tsx';

import type { AutoBudgetRunRecord } from '#src/auto-budget/useAutoBudgetRuns.ts';
import { Muted } from '#src/components/core/Muted.tsx';
import { Flex, Typography } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { summary, periodsText } from '#src/auto-budget/run-text.ts';
import { sections } from '#src/auto-budget/sections.ts';

interface RunDetailsProperties {
  readonly run: AutoBudgetRunRecord;
}

export function RunDetails({ run }: RunDetailsProperties) {
  const { outcome } = run;
  if (run.status === 'running') {
    return <Muted>It’s sharing out your money now. This will fill in when it’s done.</Muted>;
  }
  if (!outcome) {
    return (
      <Notice type="warning" title={`It stopped part of the way through: ${String(run.error)}`} />
    );
  }
  return (
    <Flex vertical gap={16}>
      <Typography.Text>{summary(outcome)}</Typography.Text>
      {outcome.periods.length > 0 && (
        <Muted small>
          It planned one pay period at a time: {periodsText(outcome.periods)}. Each period’s
          scheduled payments come before its month’s targets, then any weekly or monthly ones due
          early the next month, before the next pay day.
        </Muted>
      )}
      {sections(outcome.steps).map((section) => (
        <StepSection key={section.key} section={section} />
      ))}
      {outcome.pots && <PotMoves pots={outcome.pots} />}
    </Flex>
  );
}
