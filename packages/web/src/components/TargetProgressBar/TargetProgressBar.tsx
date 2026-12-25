import { type TargetRule, type TargetProgress, isShortTarget } from '@budget/core';
import { money } from '../../lib/format.ts';

interface TargetProgressBarProperties {
  readonly name: string;
  readonly rule: TargetRule;
  readonly progress: TargetProgress;
}

export function TargetProgressBar({ name, rule, progress }: TargetProgressBarProperties) {
  const { saved, total, steps, step, due } = progress;
  if (total <= 0) return null;
  const share = Math.min(Math.max(saved / total, 0), 1);
  const isWhole = !isShortTarget(rule);
  const isBehind = isWhole && saved < due;
  const summary = isWhole
    ? `${money(saved)} of ${money(total)} found. ${money(due)} by the end of this month.`
    : `${money(saved)} of ${money(total)} this month.`;
  return (
    <div
      className="target-progress"
      role="progressbar"
      aria-label={`Target progress for ${name}`}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={Math.min(Math.max(saved, 0), total)}
      aria-valuetext={summary}
      title={summary}
    >
      <div
        className={`target-progress-fill${share >= 1 ? ' done' : isBehind ? ' behind' : ''}`}
        style={{ width: `${String(share * 100)}%` }}
      />
      {Array.from({ length: steps - 1 }, (_item, index) => (
        <div
          key={index}
          data-testid="target-step"
          className={`target-progress-step${index + 1 === step ? ' now' : ''}`}
          style={{ left: `${String((index + 1 === step ? due / total : (index + 1) / steps) * 100)}%` }}
        />
      ))}
    </div>
  );
}
