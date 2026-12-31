import { requirePresent } from '@budget/core';
import type { ForecastEvent } from '@budget/core';
import { Typography } from 'antd';
import { formatMoneyAmount } from '#src/lib/format.ts';

interface SpentReasonProperties {
  readonly event: ForecastEvent;
}

export function SpentReason({ event }: SpentReasonProperties) {
  if (event.alreadySpent <= 0) {
    return null;
  }
  const missing = -requirePresent(event.target) - requirePresent(event.funded);
  return (
    <div>
      <Typography.Text style={{ fontSize: '0.75rem' }}>
        {event.alreadySpent === missing
          ? `Short because of spending: ${formatMoneyAmount(missing)} of it is already spent`
          : `Partly short because of spending: ${formatMoneyAmount(event.alreadySpent)} of the ${formatMoneyAmount(missing)} missing is already spent`}
      </Typography.Text>
    </div>
  );
}
