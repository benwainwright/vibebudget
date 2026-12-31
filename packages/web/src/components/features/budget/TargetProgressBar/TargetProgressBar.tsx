import styles from './TargetProgressBar.module.css';
import type { TargetProgress, TargetRule } from '@budget/core';
import { toPercent } from './as-percent.ts';
import { describeProgress } from './describe-progress.ts';
import { TargetSteps } from './TargetSteps.tsx';

interface TargetProgressBarProperties {
  readonly name: string;
  readonly rule: TargetRule;
  readonly progress: TargetProgress;
}

export function TargetProgressBar({ name, rule, progress }: TargetProgressBarProperties) {
  const { total } = progress;
  if (total <= 0) {
    return null;
  }
  const { share, shown, className, summary } = describeProgress(rule, progress);
  return (
    <div
      className={styles['targetProgress']}
      role="progressbar"
      aria-label={`Target progress for ${name}`}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={shown}
      aria-valuetext={summary}
      data-tip={summary}
    >
      <div className={className} style={{ width: toPercent(share) }} />
      <TargetSteps {...progress} />
    </div>
  );
}
