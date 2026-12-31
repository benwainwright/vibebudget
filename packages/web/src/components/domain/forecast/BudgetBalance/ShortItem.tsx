import type { FundingGap } from '@budget/core';
import { formatMoneyAmount, formatDate } from '#src/lib/format.ts';

interface ShortItemProperties {
  readonly kind: 'scheduled' | 'target' | 'saving';
  readonly name: string;
  readonly missing: number;
  readonly date: string;
  readonly gaps: FundingGap[];
}

export function ShortItem({ kind, name, missing, date, gaps }: ShortItemProperties) {
  return (
    <li>
      {name}
      {kind === 'saving' && ' (saving)'}: {formatMoneyAmount(missing)} short on {formatDate(date)}
      {gaps.length > 1 && `, and ${String(gaps.length - 1)} more ${gaps.length === 2 ? 'time' : 'times'}`}
    </li>
  );
}
