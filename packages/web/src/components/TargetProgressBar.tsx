import { isShortTarget, type TargetProgress, type TargetRule } from '@budget/core';
import { money } from '../format.ts';

/**
 * A bar for how far through funding a target is, marked where each even
 * step falls: a month for a yearly or one-off target, which shows the whole
 * amount, or each time a weekly one falls due in the month. For a longer
 * target, a darker mark shows where it should be by the end of this month,
 * and the bar turns amber when it's behind.
 */
export function TargetProgressBar({ name, rule, progress }: { name: string; rule: TargetRule; progress: TargetProgress }) {
  const { saved, total, steps, step, due } = progress;
  if (total <= 0) return null;
  const share = Math.min(Math.max(saved / total, 0), 1);
  const whole = !isShortTarget(rule);
  // Only a longer target can fall behind: a shorter one is simply funded or not yet.
  const behind = whole && saved < due;
  const summary = whole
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
        className={`target-progress-fill${share >= 1 ? ' done' : behind ? ' behind' : ''}`}
        style={{ width: `${String(share * 100)}%` }}
      />
      {Array.from({ length: steps - 1 }, (_, index) => (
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
