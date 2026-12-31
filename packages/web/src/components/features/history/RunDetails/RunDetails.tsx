import { HowItDecided } from './HowItDecided.tsx';
import { PotMoves } from './PotMoves.tsx';
import { RunFigures } from './RunFigures.tsx';
import { StepSection } from './StepSection.tsx';

import type { AutoBudgetRunRecord } from '#src/auto-budget/useAutoBudgetRuns.ts';
import { Muted } from '#src/components/core/Muted.tsx';
import { Flex, Typography } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { describeWhyNothing } from '#src/auto-budget/run-text.ts';
import { listSections } from '#src/auto-budget/sections.ts';

interface RunDetailsProperties {
  readonly run: AutoBudgetRunRecord;
}

export function RunDetails({ run }: RunDetailsProperties) {
  const { outcome } = run;
  if (run.status === 'running') {
    return <Muted>It’s sharing out your money now. This will fill in when it’s done.</Muted>;
  }
  if (!outcome) {
    return <Notice type="warning" title={`It stopped part of the way through: ${String(run.error)}`} />;
  }
  const steps = listSections(outcome.steps);
  return (
    <Flex vertical gap={16}>
      {outcome.assigned > 0 ? <RunFigures outcome={outcome} /> : <Typography.Text>{describeWhyNothing(outcome)}</Typography.Text>}
      {steps.map((section) => (
        <StepSection key={section.key} section={section} />
      ))}
      {outcome.pots && <PotMoves pots={outcome.pots} />}
      <HowItDecided periods={outcome.periods} sections={steps} />
    </Flex>
  );
}
