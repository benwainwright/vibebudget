import { requirePresent } from '@budget/core';
import type { ForecastEvent } from '@budget/core';
import { Tag } from 'antd';
import { formatDate, formatMoneyAmount } from '#src/lib/format.ts';

interface FundingTagProperties {
  readonly event: ForecastEvent;
}

export function FundingTag({ event: { target, funded, madeUp } }: FundingTagProperties) {
  if (target === null) {
    return null;
  }
  const asked = -target;
  const fundedInAll = requirePresent(funded) + (madeUp?.amount ?? 0);
  const byWhen = madeUp ? ` by ${formatDate(madeUp.by)}` : '';
  if (fundedInAll < asked) {
    return (
      <Tag color="orange">
        {formatMoneyAmount(fundedInAll)} of {formatMoneyAmount(asked)} funded{byWhen}
      </Tag>
    );
  }
  return madeUp && <Tag>Funded{byWhen}</Tag>;
}
