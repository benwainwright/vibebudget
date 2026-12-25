import { isShortTarget, type TargetProgress, type TargetRule } from '@budget/core';
import { money } from '../../lib/format.ts';

const within = (value: number, most: number) => Math.min(Math.max(value, 0), most);

function fillClass(share: number, isBehind: boolean) {
  if (share >= 1) return 'target-progress-fill done';
  return isBehind ? 'target-progress-fill behind' : 'target-progress-fill';
}

export function describeProgress(rule: TargetRule, { saved, total, due }: TargetProgress) {
  const share = within(saved / total, 1);
  const found = `${money(saved)} of ${money(total)}`;
  const isShort = isShortTarget(rule);
  return {
    share,
    shown: within(saved, total),
    className: fillClass(share, !isShort && saved < due),
    summary: isShort ? `${found} this month.` : `${found} found. ${money(due)} by the end of this month.`,
  };
}
