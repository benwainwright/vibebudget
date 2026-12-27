import { required } from '@budget/core';
import type { ForecastEvent } from '@budget/core';
import { Typography } from 'antd';
import { money } from '#src/lib/format.ts';

interface SpentReasonProperties {
  readonly event: ForecastEvent;
}

export function SpentReason({ event }: SpentReasonProperties) {
  if (event.alreadySpent <= 0) {
    return null;
  }
  const missing = -required(event.target) - required(event.funded);
  return (
    <div>
      <Typography.Text style={{ fontSize: '0.75rem' }}>
        {event.alreadySpent === missing
          ? `Short because of spending: ${money(missing)} of it is already spent`
          : `Partly short because of spending: ${money(event.alreadySpent)} of the ${money(missing)} missing is already spent`}
      </Typography.Text>
    </div>
  );
}
