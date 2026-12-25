import type { TargetProgress } from '@budget/core';
import { asPercent } from './as-percent.ts';

type TargetStepsProperties = Readonly<Pick<TargetProgress, 'steps' | 'step' | 'due' | 'total'>>;

export function TargetSteps({ steps, step, due, total }: TargetStepsProperties) {
  return Array.from({ length: steps - 1 }, (_item, index) => {
    const isNow = index + 1 === step;
    return (
      <div
        key={index}
        data-testid="target-step"
        className={isNow ? 'target-progress-step now' : 'target-progress-step'}
        style={{ left: asPercent(isNow ? due / total : (index + 1) / steps) }}
      />
    );
  });
}
