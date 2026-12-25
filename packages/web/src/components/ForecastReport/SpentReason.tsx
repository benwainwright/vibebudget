import type { ForecastEvent } from '@budget/core';
import { Typography } from 'antd';
import { money } from '../../lib/format.ts';

interface SpentReasonProperties {
  readonly event: ForecastEvent;
}

export function SpentReason({ event }: SpentReasonProperties) {
  if (event.alreadySpent <= 0) {
    return null;
  }
  const missing = -(event.target as number) - (event.funded as number);
  return (
    <div>
      <Typography.Text style={{ fontSize: 12 }}>
        {event.alreadySpent === missing
          ? `Short because of spending: ${money(missing)} of it is already spent`
          : `Partly short because of spending: ${money(event.alreadySpent)} of the ${money(missing)} missing is already spent`}
      </Typography.Text>
    </div>
  );
}
